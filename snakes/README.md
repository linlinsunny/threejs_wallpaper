# 24 · Nest — 八蛇之结动态壁纸

Theo Tillberg 的 Codevember 2026 作品 [24 · Nest（巣）](https://ttillberg.github.io/codevember-2026/24/) 完整离线打包的 **Wallpaper Engine** 网页壁纸。

八条不同种类的蛇缠成一个解不开的结，在结中缓缓穿行；蛇身、鳞片、光影和暗色摄影棚全部由程序实时生成，运行时**不访问任何网络**。

- 原作者：Theo Tillberg（[@theo_t](https://x.com/theo_t)，Codevember 2026 第 24 天）
- 打包形态：普通 `<script>` 引入，无需本机起服务器、无需 `--allow-file-access-from-files`，`file://` 直接可跑
- 渲染：three.js WebGL2（本作不依赖 WebGPU），后期带景深、胶片颗粒、暗角与调色

## 使用（Wallpaper Engine）

1. 打包 zip 解压后，把整个 `nest` 文件夹放进 Wallpaper Engine 的 `projects` 目录（或直接把本目录里的 `index.html` 拖进 Wallpaper Engine 窗口）；
2. 在壁纸列表里选中 **24 Nest — Snakes** 双击应用；
3. 想调参数点「打开编辑器」之外的面板齿轮即可。

> macOS WallpaperMachine 用户：本包已同步到 WallpaperMachine 的 Library（`nest/`），在应用里选中即可。

## 壁纸面板参数

| 参数 | 默认 | 说明 |
| --- | --- | --- |
| 交互方式 | 壁纸模式 | 壁纸模式下桌面不接受鼠标、自动隐藏标题牌；交互模式可拖动旋转、滚轮缩放 |
| 镜头缓慢移动 | 开 | 围绕初始方位角 ±0.5 rad 缓慢往复漂移，不会离开原作构图 |
| 镜头移动速度 | 0.25 | 漂移角速度（rad/s） |
| 景深虚化 | 开 | 原作后期 `LOOK.view` 开关 |
| 镜头光圈 | 0.011 | 景深强度（原作 `LOOK.aperture`） |
| 最大虚化程度 | 13 | 景深最大模糊（原作 `LOOK.maxBlur`） |
| 胶片颗粒 | 0.022 | 颗粒强度（原作 `LOOK.grain`） |
| 暗角 | 0.38 | 暗角强度（原作 `LOOK.vignette`） |

另外遵循 Wallpaper Engine 的**全局 FPS 限制**设置（设置 → 性能 → FPS）。

## 离线化处理

- 原网页用 `<script type="module">` 加载 Vite 打包产物并引用谷歌字体、谷歌统计；
  这里改为普通脚本引用——产物本身已是自包含 IIFE，无需改写代码，仅去掉统计与在线字体
- 两个蛇头模型 `python.glb` / `corn.glb`（原站根路径加载，`file://` 下无法 fetch）以 base64
  内嵌为 `glbdata.js`，由 we-bridge 拦截 `window.fetch` 应答——模型加载是原作启动的前置条件，
  资产桥是 `file://` 页面能完成加载的关键
- 字体（IBM Plex Sans 700 / Inter 400–600）取自蜂鸟壁纸同款本地 `fonts.css` + woff2
- 隐藏标题牌使用原作自带的 `?clean` 参数（壁纸模式自动加上）

## 稳定性（we-bridge.js）

沿用蜂鸟壁纸验证过的方案：

- **FPS 门控**：包装 `requestAnimationFrame`，落实 Wallpaper Engine 的全局 FPS 限制
- **遮挡看门狗**：macOS 的 WallpaperMachine 在壁纸被遮挡时会停掉 rAF，而本作启动（编译着色器）与揭幕（线稿 → 成品的 1.6 秒渐变）都靠 rAF 步进；看门狗在加载期及之后 12 秒内用定时器补帧，保证画面能走到成品
- **加载保险**：帧已在流动但 30 秒后仍停在 Loading 标签时自动摘掉标签

### v1.1 修复：macOS WallpaperMachine 上只显示墨线框

原作把「线稿 → 成品」的揭幕建立在两个 WebKit 不可靠的假设上，在 macOS WallpaperMachine
（WKWebView）里会导致贴图加载完成却永远停在墨线框。v1.1 对 `assets/index-HL7yFVPF.js`
做了 **3 处最小修补**（其余代码逐字节未动），在真正的 WebKit 与 Chrome 双内核下均已验证：

1. 着色器预热循环里的 `await ls()`（每张纹理/每组各等一帧 rAF）在 WebKit 遮挡时会永久挂起，
   使启动流程卡死、揭幕标志 `ju` 永远置不上 → 去掉这几处逐帧等待。`initTexture` 与
   `drawScene` 本身保留，纹理会在首帧自动上传，功能不受影响；
2. 揭幕进度 `li += t/iv` 依赖帧间隔 `t`，而看门狗补帧时代价时间 `t` 为 0，`li` 永远到不了 1，
   `endWire()`（收起线框层）永不触发 → 改用墙钟时间推进，保留原作 1.6 秒渐变；
3. 贴图资产本身完好（GLB 内嵌贴图 + 6 张蛇头共 25 张全部解码成功），问题只在揭幕流程，
   无需改动资产桥。

修复后在 WallpaperMachine 同内核的 WKWebView 里实测：约 3 秒完成揭幕，蛇皮/头部/光影全部正常，
与官方预览图一致；Chrome `file://` 下回归无退化。

## 文件结构

```
nest/
├── index.html            入口（普通 script 引入）
├── project.json          Wallpaper Engine 工程描述（含中英双语面板）
├── we-bridge.js          壁纸适配层（资产桥 / FPS 门控 / 看门狗 / 参数桥）
├── glbdata.js            python.glb + corn.glb 的 base64 内嵌
├── fonts.css             本地化字体（IBM Plex Sans / Inter）
├── preview.jpg           预览图（原作官方截图）
├── preview-16x9.jpg      16:9 预览图
└── assets/
    ├── index-HL7yFVPF.js 原作打包产物（v1.1 含 3 处 WebKit 揭幕兼容修补）
    ├── index-DKNWltZ7.css
    └── fonts/            woff2 字体文件
```

## 版权

场景、代码版权归 Theo Tillberg（https://x.com/theo_t ）。此打包仅用于个人桌面壁纸，请勿二次发布到创意工坊或商用。
