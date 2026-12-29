# Samsy Lab — 粒子群动态壁纸

Samuel Honigstein（Samsy，前 Google Creative Lab 创意技术师）的实验室主页 [lab.samsy.ninja](http://lab.samsy.ninja/) 完整离线打包的 **Wallpaper Engine** 网页壁纸。

上万颗由 GPGPU（GPU 通用计算）实时模拟的粒子在黑色空间里呼吸、聚散，一束平行光投下淡淡的影子，镜头缓缓推拉。按你的要求，**原网页上的所有文字层（标题、副标题、日文标语、轮播项目、社交按钮）和画布四周的白色边框都已移除**，只留场景本体；运行时**不访问任何网络**。

- 原作者：Samuel Honigstein（[Samsy](https://twitter.com/Samsyyyy)）
- 打包形态：普通 `<script>` 引入，无需本机起服务器，`file://` 直接可跑
- 渲染：three.js（WebGL）+ GPGPU 粒子模拟 + 后期特效 + 阴影

## 使用（Wallpaper Engine）

1. 打包 zip 解压后，把 `samsy-lab` 整个文件夹放进 Wallpaper Engine 的 `projects` 目录（或直接把 zip 拖进 Wallpaper Engine 窗口）；
2. 在壁纸列表选中它应用即可。

## 与原站的差异

- 原站的标题 / 副标题 / 日文标语 / 轮播 / 社交按钮等文字层全部移除（对应 DOM 节点不创建，轮播模块不执行，约 20 个项目介绍视频也不加载）
- 原站渲染器尺寸是「窗口各边减 50px」——四周露出的白底即白色边框；这里改为全尺寸铺满
- 原站用谷歌统计；此处移除。项目元数据 `data.json` 本就内嵌在 bundle 里，无外部请求
- 字体文件（仅用于文字层）不再加载
- 相机的闲置漂移（原版自带）开放为面板参数：幅度、速度
- 保留作者全部场景代码与美术：GPGPU 模拟、雾、灯光、阴影、后期管线一行未改

## 面板参数（中英双语）

| 参数 | 说明 |
| --- | --- |
| 交互方式 | 壁纸模式：桌面不接受鼠标；交互模式：拖动旋转、滚轮缩放（原站相机控制器） |
| 镜头漂移幅度 | 0 = 固定镜头；1 = 原版呼吸式推拉；2 = 加倍 |
| 镜头漂移速度 | 0 = 定格；1 = 原版速度；2 = 加倍 |

另支持 Wallpaper Engine 全局 FPS 限制（we-bridge 按 rAF 门控）。

## 文件结构

- `index.html` — 入口（无文字层）
- `js/bundle.js` — 原站 Browserify 产物 + 4 处最小补丁（见上）
- `css/main.css` — 极简样式（全屏黑底画布）
- `we-bridge.js` — Wallpaper Engine 适配层
- `preview.jpg` — 预览图取自作者官方宣传图，已抹去文字并调至当前版本的紫粉色调
- `project.json` — 壁纸元数据与面板
- `_source/` — 原站抓取材料（留档）

## 版权

场景代码与美术版权归 Samuel Honigstein（Samsy Lab）。此打包仅用于个人桌面壁纸，请勿二次发布到创意工坊或商用。
