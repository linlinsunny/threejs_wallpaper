「12 · Feather」蜂鸟 3D 动态壁纸 —— Wallpaper Engine 使用说明

一、这是什么

原作者 Theo Tillberg 的 Codevember 2026 作品「12 羽根」（https://ttillberg.github.io/codevember-2026/12/）完整离线打包成的 Wallpaper Engine 网页壁纸。整个场景（蜂鸟骨架、虹彩羽毛、树枝、环境粒子、后期特效）全部来自本地文件，运行时不访问任何网络。

原网页是 ES module，必须靠 http 才能跑；这里改成了普通 <script>，并把 6.2 MB 的模型（branch.glb）以 base64 内嵌进 glbdata.js，所以 Wallpaper Engine 的 file:// 环境可以直接加载，不需要本机起服务器，也不需要加 --allow-file-access-from-files 这个 CEF 参数。

二、目录结构

  wallpaper-engine/
    index.html              入口页（Wallpaper Engine 打开的就是它）
    project.json            壁纸配置 + 用户可调选项（已写好，导入后直接生效）
    preview.jpg             壁纸缩略图（1200×1200，取自原作品截图）
    preview-16x9.jpg        另一张 16:9 缩略图备用（想让预览是宽屏就把它改名成 preview.jpg）
    we-bridge.js            适配层：模型注入 / 鼠标锁定 / 镜头漂移 / 帧率限制 / 选项接口
    glbdata.js              内嵌的 branch.glb（8.3 MB base64）
    branch.glb              模型原文件（保留备用，见下面的"减小体积"）
    assets/                 three.js 场景包、样式、字体（13 个 woff2）
    fonts.css               本地字体表

体积约 15 MB。

三、导入 Windows（Wallpaper Engine 只在 Windows 上运行）

1. 把整个 wallpaper-engine 文件夹拷到 Windows 机器上（U 盘、网盘、SMB 都行）。
2. 打开 Wallpaper Engine → 主界面点「创建壁纸」（Create Wallpaper）→ 把 index.html 拖进去。
   Wallpaper Engine 会把 index.html 同目录的所有文件一起收进 projects\myprojects\ 下，并自动登记这个壁纸。
3. 选它，应用即可。桌面上就是一只会眨眼、甩尾、抖羽毛的蜂鸟。

注意：一定要整个文件夹一起拷，不要只拷 index.html。

四、可调选项（壁纸选中后右侧面板）

  交互方式        壁纸模式（默认）：桌面不接受鼠标，不会被误拖、误缩放
                  交互模式：可以拖动旋转、滚轮缩放（适合投屏演示）
  镜头缓慢移动    开 / 关，默认开。在原作者限定的视角范围内来回漂移，不会转到画面外
  镜头移动速度    0.01 – 1（弧度/秒），默认 0.25
  鸟类活动        开 / 关，默认开。关掉后不眨眼、不甩尾、不抖羽、不舔嘴，画面更安静
  鸟的状态        0（安静）– 1（警觉），默认 0.32，就是原网页设置面板里的 "Calm · alert"
  后期特效        开 / 关。改这个选项壁纸会自动重启一次（该开关只在启动时读取）

面板里的文字已经内置中文（zh-chs）和英文（en-us），跟随 Wallpaper Engine 界面语言。

五、省电 / 降帧

Wallpaper Engine → 设置 → 性能 → 帧率上限。这个壁纸会读取全局帧率上限并真的照做（用 rAF 门控实现，不是靠内部定时器）。
例如设成 30，场景就按 30 fps 渲染；设成 15 就按 15 fps。想更省资源还可以把「后期特效」关掉（省掉景深/辉光/调色那几趟 pass）。

六、Mac / Linux 上想先看效果

macOS 和 Linux 没有 Wallpaper Engine。本机预览用任意静态服务器：

  cd wallpaper-engine
  python3 -m http.server 8000
  浏览器打开 http://127.0.0.1:8000

七、减小体积（可选）

模型已经内嵌在 glbdata.js 里，运行时不再读 branch.glb。确认能正常运行后，可以删掉 branch.glb（省 6.2 MB）。
如果要彻底删掉内嵌数据、改回读文件，需要在 Wallpaper Engine 设置 → 高级 → 「CEF 命令行」里填入：

  --allow-file-access-from-files

并把 glbdata.js 从 index.html 的 <script> 列表里去掉。默认方案不依赖这个参数，更稳。

八、调试

Wallpaper Engine → 设置 → 常规 → 「CEF 开发工具端口」填 8080，壁纸运行时用 Chrome 打开 http://127.0.0.1:8080 就能看到它的 DevTools。
场景自己暴露了 window.__scene / __camera / __renderer / __controls / __post / __bird（鸟的骨骼与行为大脑），方便在控制台里调。

九、壁纸一直停在“铅笔线稿”（只显示线，不渲染）

那是原作加载时的临时画面：毫米纸的格线加白色线框的蜂鸟，本来会在约 1.6 秒里淡出成彩色画面。
它停住，是因为原作把“加载收尾”挂在 requestAnimationFrame 上：等一帧 → 编译着色器 → 再等一帧。
桌面壁纸宿主（macOS 上的 WebKit WebView，比如 WallpaperMachine）在窗口被别的窗口挡住时会把
requestAnimationFrame 停掉，计时器也会被限速，这一步就永远等不到帧，画面于是冻在线稿上。

we-bridge.js 里为此加了两道保险：
  · 加载期间，如果引擎 250 ms 没有送帧，就用定时器替它送一帧，让加载能继续走完；
  · 从第一帧算起 12 秒还没收尾（或已经收尾但淡入没动），就按真实时间接管淡入，
    并停掉只为线稿服务的额外整场渲染，直接把画面显示出来。
正常加载时这两道保险都不会介入，视觉与原作一致。

导入后请检查这份 README 与项目在一起的 we-bridge.js 是最新的（约 14.5 KB）。

十、版权

场景、模型、代码版权归 Theo Tillberg（https://x.com/theo_t）。此打包仅用于个人桌面壁纸，请勿二次发布到创意工坊或商用。
