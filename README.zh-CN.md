# threejs_wallpaper

六个用 WebGL / three.js 写的**桌面动态壁纸**，都打包成 [Wallpaper Engine](https://www.wallpaperengine.io/) 的 **web** 工程：每个目录既可以直接导入 Wallpaper Engine，也可以直接用浏览器打开预览。

全部是纯 HTML + JavaScript + glTF，不需要构建、不需要服务器（个别场景推荐本地起个 http 服务，见下）。

> English docs: [README.md](README.md)

---

## 作品一览

| 目录 | 壁纸 | 技术 | 体积 |
|---|---|---|---|
| [`blue-silk/`](blue-silk/) | **蓝丝流光** —— 蓝色丝绸随微风缓慢起伏，缎面高光沿褶皱流动 | three.js，自研丝绸着色器 | 2.0 MB |
| [`nasa-moon/`](nasa-moon/) | **NASA 月球 · 任务运镜** —— 掠过真实月表的轨道运镜 | three.js + GLTFLoader，NASA LRO 8K 地形模型 | 296 MB 模型，脚本下载 |
| [`aquarium/`](aquarium/) | **天野自然水族箱** —— 天野尚风格的光照水草缸 | three.js，单文件打包 | 1.6 MB |
| [`snakes/`](snakes/) | **24 · Nest 盘蛇** —— 八种蛇缠成一个结，缓缓爬行 | three.js，glTF 模型 base64 内嵌 | 8.6 MB |
| [`particle-swarm/`](particle-swarm/) | **粒子星云** —— 成千上万 GPGPU 粒子在暗处呼吸 | WebGL2 GPGPU + 自定义后期 | 1.2 MB |
| [`hummingbird/`](hummingbird/) | **12 · Feather 蜂鸟** —— 栖在枝头的骨骼蜂鸟，虹彩羽毛 | three.js，glTF 内嵌 | 16 MB |

每个目录都包含：`index.html`（入口）、`project.json`（Wallpaper Engine 清单）、`preview.jpg` / `preview-16x9.jpg`（缩略图）以及所需资源。

## 在 Wallpaper Engine 里使用

1. 把整个项目目录放进 Wallpaper Engine 的 `projects` 目录，**或者**直接把目录（或打包好的 `.zip` / `.pkg`）拖进 Wallpaper Engine 窗口。
2. 在编辑器里选中它，点 **OK** 应用。
3. `project.json` 里已经写好 `"type": "web"` 和预览图，库里能正确显示缩略图和标题。

进入 Wallpaper Engine 后，场景会通过内置的 `we-bridge.js` 适配层运行，它负责：

- 把 `requestAnimationFrame` 纳入 Wallpaper Engine 的全局帧率上限；
- 锁住轨道/指针交互，避免拖动桌面时把镜头带跑；
- 读取 `project.json` 里暴露给用户的每项壁纸参数。

## 浏览器里预览

直接打开 `index.html` 即可。两点注意：

- `nasa-moon/` 通过 XHR 拉取 `assets/moon.glb`，必须走 HTTP（在该目录执行 `python3 -m http.server`），`file://` 会被浏览器拦截。
- `aquarium/`、`particle-swarm/` 建议用 Chrome / Edge 且开启硬件 WebGL2。

`nasa-moon/` 载入的是 296 MB 地形模型（先跑一次 `fetch-model.sh`），首屏需要等一会儿，加载条显示的是真实进度。

## 月球模型（不入库，用脚本下载）

`nasa-moon/assets/moon.glb` 有 **296 MB**，超过 GitHub 单文件 100 MB 的上限，所以没有放进仓库。需要时跑一次：

```bash
bash nasa-moon/fetch-model.sh
```

脚本会把模型下载下来、校验 MD5（`0ea280c5ffee39d05b2151563d1c46fa`）再放到 `assets/moon.glb`，其它文件不受影响。

## 素材来源与致谢

这些壁纸是在开源 / 公开的模型与美术素材上二次打包的：

- **24 · Nest 盘蛇**、**12 · Feather 蜂鸟** —— 原场景作者 **Theo Tillberg**（[@theo_t](https://x.com/theo_t)），*Codevember 2026*（[ttillberg.github.io/codevember-2026](https://ttillberg.github.io/codevember-2026/)），这里重打包成可离线运行的 Wallpaper Engine web 工程。
- **粒子星云** —— **Samuel Honigstein**（[Samsy Lab](http://lab.samsy.ninja/)）。
- **NASA 月球** —— 模型 *Moon_NASA_LRO_8k_Topo.glb* 来自 **NASA 科学可视化工作室（SVS）**《[Moon 3D Models for Web, AR, and Animation（ID 14959）](https://svs.gsfc.nasa.gov/14959/)》，基于 LRO 影像与地形数据制作；NASA 内容通常可自由使用，页面上保留了模型出处署名。
- **天野自然水族箱** —— 场景致敬 **天野尚（Takashi Amano）** 的自然水族风格。
- **蓝丝流光** —— 自研着色器；丝绸贴图取自一张蓝色丝绸桌面壁纸。

各目录内还有该项目自己的 `README.md` / `使用说明.md`，写有更多细节。

## 实现备注

- Wallpaper Engine 的 `file://` 环境是几个场景把 glTF 以 base64 内嵌成 `glbdata.js`、并用普通 `<script>` 而不是 ES module 的原因——这样既不用起本地服务器，也不用加 `--allow-file-access-from-files`。
- 全部是静态页面：没有埋点，运行时不发任何网络请求。

## 许可

本仓库代码按现状提供，供个人桌面使用。第三方场景与模型版权归各自作者所有，详见上面的**素材来源与致谢**以及各目录内的说明文件。
