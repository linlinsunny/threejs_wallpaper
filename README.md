# threejs_wallpaper

Six WebGL / three.js **desktop wallpapers** packaged as [Wallpaper Engine](https://www.wallpaperengine.io/) *web* projects — each folder is a self-contained wallpaper you can import, or open in a browser to preview.

Everything is plain HTML + JavaScript + glTF. No build step, no server required (a couple of scenes prefer a local HTTP server; see below).

> 中文说明见 [README.zh-CN.md](README.zh-CN.md)

---

## Collection

| Folder | Wallpaper | Technique | Size |
|---|---|---|---|
| [`blue-silk/`](blue-silk/) | **Blue Silk Flow** — a blue silk wall, breathing slowly, satin highlights running along the folds | three.js, custom silk shader | 2.0 MB |
| [`nasa-moon/`](nasa-moon/) | **NASA Moon · Mission Camera** — orbital camera moves over the real lunar surface | three.js + GLTFLoader, NASA LRO 8K terrain model | 296 MB model, fetched by script |
| [`aquarium/`](aquarium/) | **Amano Nature Aquarium** — a sunlit planted tank in the spirit of Takashi Amano | three.js, single-file bundle | 1.6 MB |
| [`snakes/`](snakes/) | **24 · Nest** — eight snakes of eight species knotted together, crawling | three.js, glTF models embedded as base64 | 8.6 MB |
| [`particle-swarm/`](particle-swarm/) | **Samsy Lab — Particle Swarm** — thousands of GPGPU particles breathing in the dark | WebGL2 GPGPU, custom post pipeline | 1.2 MB |
| [`hummingbird/`](hummingbird/) | **12 · Feather** — a rigged hummingbird on a branch, iridescent feathers | three.js, glTF + embedded model | 16 MB |

Each folder contains `index.html` (entry point), `project.json` (Wallpaper Engine manifest), `preview.jpg` / `preview-16x9.jpg` (thumbnails) and the assets it needs.

## Using in Wallpaper Engine

1. Copy a project folder into your Wallpaper Engine `projects` directory, **or** drag the folder (or a packed `.zip` / `.pkg`) straight onto the Wallpaper Engine window.
2. Pick it in the editor, hit **OK** to apply.
3. `project.json` already declares `"type": "web"` and the preview image, so the thumbnail and title show up correctly in the library.

Inside Wallpaper Engine the scenes run with the bundled `we-bridge.js` adapter, which:

- gates `requestAnimationFrame` to honour Wallpaper Engine's global FPS limit,
- locks orbit / pointer controls so dragging the desktop never moves the camera,
- and applies the per-wallpaper options exposed in `project.json`.

## Previewing in a browser

Just open `index.html`. Two notes:

- `nasa-moon/` fetches `assets/moon.glb` over XHR, so it needs HTTP (`python3 -m http.server` in that folder) — `file://` is blocked by the browser.
- `aquarium/`, `particle-swarm/` render best in Chrome / Edge with hardware WebGL2.

`nasa-moon/` loads a 296 MB terrain model (run `fetch-model.sh` first) — the first paint can take a while, the loading bar shows real progress.

## The Moon model (downloaded, not committed)

`nasa-moon/assets/moon.glb` is **296 MB** — above GitHub's 100 MB per-file limit, so it is not stored in this repository. Fetch it once:

```bash
bash nasa-moon/fetch-model.sh
```

The script downloads the model, verifies its MD5 (`0ea280c5ffee39d05b2151563d1c46fa`) and drops it in the right place. Nothing else in the project is affected.

## Credits & sources

These are web wallpapers assembled on top of open / public artwork and models:

- **24 · Nest** and **12 · Feather** — original scenes by **Theo Tillberg** ([@theo_t](https://x.com/theo_t)), *Codevember 2026* ([ttillberg.github.io/codevember-2026](https://ttillberg.github.io/codevember-2026/)). Repackaged as offline Wallpaper Engine web projects.
- **Particle Swarm** — **Samuel Honigstein** ([Samsy Lab](http://lab.samsy.ninja/)).
- **NASA Moon** — model *Moon_NASA_LRO_8k_Topo.glb* from **NASA Scientific Visualization Studio**, ["Moon 3D Models for Web, AR, and Animation" (ID 14959)](https://svs.gsfc.nasa.gov/14959/), built from LRO imagery and topography. NASA media is generally free to use; the model attribution is kept on the page.
- **Amano Nature Aquarium** — scene in the spirit of **Takashi Amano**'s nature aquarium style.
- **Blue Silk Flow** — original shader work; the silk texture is derived from a blue-silk desktop background.

Per-project `README.md` / `使用说明.md` files inside each folder carry the details for that wallpaper.

## Notes

- Wallpaper Engine's `file://` environment is why several scenes inline their glTF models as base64 (`glbdata.js`) and use classic `<script>` tags instead of ES modules — that keeps them working without a local server and without `--allow-file-access-from-files`.
- Everything here is static: no analytics, no network calls at runtime.

## License

Code in this repository is provided as-is for personal desktop use. Third-party scenes and models remain the property of their respective authors — see **Credits** above and the README inside each folder.
