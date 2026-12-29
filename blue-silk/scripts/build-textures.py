# -*- coding: utf-8 -*-
"""
从当前桌面壁纸（Windows Bloom 蓝色丝绸）离线生成动态壁纸所需纹理：
  assets/textures.js  ->  window.SILK_TEXTURES = { map: dataURI, flow: dataURI }
    map  : 3840x2400 原始壁纸（JPEG，直接沿用原图字节）
    flow : 1280x800  RG = 沿褶皱方向的单位切向（带置信度权重，0.5 为中心），B = 平滑高度场
用法：python scripts/build-textures.py
"""
import base64, io, json, os
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'assets', 'wallpaper-bloom-4k.jpg')
OUT = os.path.join(ROOT, 'assets', 'textures.js')
FW, FH = 1280, 800


def gauss(arr, sigma):
    arr = arr.astype(np.float32)
    h, w = arr.shape[:2]
    fy = np.fft.fftfreq(h)[:, None]
    fx = np.fft.rfftfreq(w)[None, :]
    k = np.exp(-2.0 * (np.pi ** 2) * (sigma ** 2) * (fx * fx + fy * fy))
    out = np.empty_like(arr)
    for c in (range(arr.shape[2]) if arr.ndim == 3 else [None]):
        ch = arr if c is None else arr[..., c]
        r = np.fft.irfft2(np.fft.rfft2(ch) * k, s=(h, w)).astype(np.float32)
        if c is None:
            return r
        out[..., c] = r
    return out


def main():
    im = Image.open(SRC).convert('RGB')
    assert im.size == (3840, 2400), im.size

    small = im.resize((FW, FH), Image.LANCZOS)
    a = np.asarray(small).astype(np.float32) / 255.0
    lum_s = (0.2126 * a[..., 0] ** 2.2 + 0.7152 * a[..., 1] ** 2.2 + 0.0722 * a[..., 2] ** 2.2) ** (1 / 2.2)

    # ---- 高度场：感知亮度平滑后的结果 ----
    h_small = gauss(gauss(lum_s, 1.4), 5.5)
    lo, hi = np.percentile(h_small, [0.5, 99.7])
    height = np.clip((h_small - lo) / (hi - lo), 0, 1)
    # 量化前抖动，避免高度场出现 8bit 阶梯（否则法线会被放大成颗粒）
    rng = np.random.default_rng(7)
    height = np.clip(height + (rng.random(height.shape, dtype=np.float32) - 0.5) / 255.0, 0, 1)

    # ---- 结构张量 → 沿褶皱切向场 ----
    smooth = gauss(lum_s, 2.0)
    gy, gx = np.gradient(smooth)
    s = 5.0
    Jxx, Jyy, Jxy = gauss(gx * gx, s), gauss(gy * gy, s), gauss(gx * gy, s)
    theta = 0.5 * np.arctan2(2 * Jxy, Jxx - Jyy)
    tx, ty = -np.sin(theta), np.cos(theta)
    l1 = np.maximum(0.5 * (Jxx + Jyy) + np.sqrt(np.maximum(0.25 * (Jxx - Jyy) ** 2 + Jxy ** 2, 0)), 0)
    l2 = np.maximum(0.5 * (Jxx + Jyy) - np.sqrt(np.maximum(0.25 * (Jxx - Jyy) ** 2 + Jxy ** 2, 0)), 0)
    coh = (l1 - l2) / (l1 + l2 + 1e-6)
    mag = np.sqrt(l1)
    w = np.clip(coh * np.clip(mag / np.percentile(mag, 95) * 2.2, 0, 1), 0, 1)
    w = gauss(w, 1.0)
    # 统一切向半球，减少符号噪声
    flip = (tx < 0) | ((np.abs(tx) < 0.15) & (ty < 0))
    tx[flip] *= -1
    ty[flip] *= -1
    wb_s = np.maximum(gauss(w, 4.0), 1e-4)
    txb = gauss(tx * w, 4.0) / wb_s
    tyb = gauss(ty * w, 4.0) / wb_s
    n = np.sqrt(txb * txb + tyb * tyb) + 1e-6
    txb /= n
    tyb /= n
    wb = np.clip(gauss(w, 4.0) * 1.15, 0, 1)

    flow = np.zeros((FH, FW, 3), np.float32)
    flow[..., 0] = np.clip(txb * wb * 0.5 + 0.5, 0, 1)
    flow[..., 1] = np.clip(tyb * wb * 0.5 + 0.5, 0, 1)
    flow[..., 2] = height
    flow8 = (flow * 255 + 0.5).astype(np.uint8)

    buf = io.BytesIO()
    Image.fromarray(flow8, 'RGB').save(buf, format='JPEG', quality=94, subsampling=0)
    flow_jpg = buf.getvalue()

    map_bytes = open(SRC, 'rb').read()
    out = {
        'map': 'data:image/jpeg;base64,' + base64.b64encode(map_bytes).decode(),
        'flow': 'data:image/jpeg;base64,' + base64.b64encode(flow_jpg).decode(),
    }
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write('// 由当前桌面壁纸（Windows Bloom 蓝色丝绸）离线生成的纹理数据（data URI，file:// 与 http 均可加载）\n')
        f.write('// map: 3840x2400 原始壁纸；flow: 1280x800 折叠切向流场(RG) + 平滑高度场(B)\n')
        f.write('window.SILK_TEXTURES = ' + json.dumps(out) + ';\n')
    print('map jpg:', len(map_bytes), 'flow jpg:', len(flow_jpg), 'textures.js:', os.path.getsize(OUT))


if __name__ == '__main__':
    main()
