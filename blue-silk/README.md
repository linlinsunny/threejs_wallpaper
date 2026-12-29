# 蓝丝流光 · Blue Silk Flow

以当前桌面壁纸（Windows 11 Bloom 蓝色丝绸，3840×2400）为基础的 **Three.js / Wallpaper Engine 网页动态壁纸**。
在原壁纸构图与配色保持不变的前提下，让整匹蓝色丝绸像被微风托住一样缓慢流动。

## 效果

- **持续飘动**：噪声位移场随风连续滚动，整匹丝绸不断起伏、轮廓缓缓摆动（幅度约为画高的 2%）。
- **褶皱波浪**：一道波沿对角线持续滚过布面，褶皱随之明显地鼓动、滑移，全程平滑无撕裂。
- **缎面流光**：由平滑高度场求法线，主光约 63 秒绕行一周，缎面高光、细亮丝光（Kajiya-Kay 各向异性）和轮廓光随之在褶皱间游走。
- **柔光扫掠**：一条很淡的柔光带约 35 秒扫过整匹丝绸一次。
- **背景微光**：深蓝底色里有几乎察觉不到的呼吸光晕；最后叠加 1/255 抖动消除暗部色带。
- **纯自动、无交互**：没有鼠标视差或点击响应。
- **动感可调**：网址加 `?motion=1.5` 整体加速（0.6 则更舒缓），或控制台 `__silk.setMotion(1.5)` 实时调整；改默认值可编辑 `assets/silk.js` 里的位移幅度常数。

## 在 Wallpaper Engine 中使用

1. 复制整个 `丝绸动态壁纸` 文件夹到任意位置。
2. 打开 Wallpaper Engine → **创建壁纸** → 选择 **网页**（Web），或直接在「已安装壁纸」中通过「打开壁纸编辑器 / 从文件导入」指向本目录。
3. 目录内已包含标准 `project.json`（`type: web`、`file: index.html`）与 `preview.jpg`，WE 会以本地 http 服务运行 `index.html`。

本地直接预览（可选）：

- 直接双击 `index.html`（全部资源内嵌为 data URI，`file://` 下也能正常显示）；
- 或在本目录执行 `node scripts/serve.js`，访问 `http://127.0.0.1:8124/`。

## 目录结构

```
index.html               页面骨架 + 加载层
preview.jpg              1920×1080 预览图
project.json             Wallpaper Engine 项目描述
assets/
  three.min.js           Three.js r147（UMD 经典脚本，兼容 file:// 与 http）
  textures.js            离线生成的纹理数据（data URI）：原始壁纸 + 流场/高度场
  silk.js                Three.js 场景与丝绸着色器
  wallpaper-bloom-4k.jpg 原始桌面壁纸（3840×2400，纹理来源）
scripts/
  build-textures.py      由原始壁纸重新生成 assets/textures.js
  serve.js               本地静态服务器
```

## 水面/丝绸原理简述

- **流场纹理** `assets/textures.js → flow`（1280×800 JPEG）：RG 通道存每像素的褶皱切向（结构张量主方向旋转 90°，带置信度权重，0.5 为无方向），B 通道存感知亮度平滑后的高度场。
- **片元着色器** 每帧采样：大尺度噪声位移（billow）+ 高度梯度位移（褶皱推拉）→ 位移后采样原壁纸作为底色；再用高度场 + 三层动态噪声波纹的法线做缎光 / 各向异性高光；最后在片元管线内做 gamma 与 1/255 抖动。
- 画面比例采用与原壁纸一致的 **居中填充裁切**（同 Windows「填充」模式），任何屏幕比例都不会出现黑边。

## 调试

- `index.html?t=37`：冻结到第 37 秒的画面（便于比对截图）。
- `index.html?motion=1.5`：整体动感 ×1.5（时间倍速）。
- 控制台执行 `__silk.setTime(20)` / `__silk.resume()` 可冻结 / 恢复时间，`__silk.setMotion(1.5)` 实时调动感。

## 重新生成纹理

原始壁纸换成其他图时，替换 `assets/wallpaper-bloom-4k.jpg`（建议 3840×2400）后运行：

```
python scripts/build-textures.py
```

需要 Python 3 + Pillow + numpy。

内容由AI生成

---
AIGC:
  Label: "1"
  ContentProducer: 001191340100MA8QP9WJ5400000
  ProduceID: fd91dc6d-6620-4e68-a8d5-c0ff4d1e807a:038d4666-e330-4073-9c57-76f922c61e32
  ReservedCode1: ""
  ContentPropagator: 001191340100MA8QP9WJ5400000
  PropagateID: fd91dc6d-6620-4e68-a8d5-c0ff4d1e807a:038d4666-e330-4073-9c57-76f922c61e32
  ReservedCode2: ""
---
