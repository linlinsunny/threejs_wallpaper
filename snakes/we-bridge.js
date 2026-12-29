/* ============================================================================
   Wallpaper Engine bridge — "24 · Nest" (Codevember 2026, Theo Tillberg)
   ----------------------------------------------------------------------------
   Loaded BEFORE the scene bundle (see index.html, classic <script defer>).
   It adapts the scene to Wallpaper Engine's CEF host (file:// origin, no
   local web server) and exposes user properties.

   1. ASSET BRIDGE   GLTFLoader.fetch("python.glb"/"corn.glb") is answered
                     from the embedded copies in glbdata.js. Chrome blocks
                     fetch/XHR of local files on a file:// page (only
                     --allow-file-access-from-files lifts that), so this
                     removes the need for that setting entirely. The artwork
                     gates its whole boot on these models (await Yx), so the
                     bridge is what lets a file:// page finish loading at all.
   2. INPUT MODE     wallpaper mode sets controls.enabled = false: every
                     OrbitControls handler returns early on that flag, so the
                     desktop is never dragged/zoomed by accident. It also adds
                     the ?clean flag the artwork itself understands, hiding
                     the title plate.
   2. CAMERA DRIFT   a slow ping-pong drift around the camera's own starting
                     azimuth. The artwork leaves the azimuth unclamped, so the
                     drift enforces its own bounds to preserve the framing.
   3. LOOK           the artwork's post "look" object (window.__snakes.LOOK)
                     is read every frame by the grade pass, so depth of field,
                     grain and vignette can be user properties, live.
   4. FPS GOVERNOR   honours Wallpaper Engine's global FPS limit
                     (applyGeneralProperties -> properties.fps), which is the
                     documented way: three.js drives its loop with rAF.
   5. USER PROPS     mapped onto the objects the scene publishes itself:
                     Object.assign(window,{__snakes:{SCARE,LOOK,PERIOD,skins,
                     world,snakes,tracks,camera,controls,bodies,renderer,
                     scene,contact}})
   ========================================================================== */
(function () {
  'use strict';

  /* ---------------- settings (defaults mirror project.json) --------------- */
  var settings = {
    mode: 'wallpaper',   // wallpaper | interactive
    drift: true,         // slow camera drift
    driftSpeed: 0.25,    // rad / s
    dof: true,           // depth of field (LOOK.view: 0 = on, 1 = flat)
    aperture: 0.011,     // DoF strength
    maxblur: 13,         // DoF max blur
    grain: 0.022,        // film grain
    vignette: 0.38       // vignette
  };

  /* ------------------------------------------------------------------ 1 ---- */
  var ASSETS = window.__WE_ASSETS || {};
  var decoded = {};
  var MIME = { '.glb': 'model/gltf-binary', '.jpg': 'image/jpeg' };

  function keyFor(url) {
    if (typeof url !== 'string') return null;
    var clean = String(url).split('#')[0].split('?')[0];
    var name = clean.substring(clean.lastIndexOf('/') + 1);
    return ASSETS[name] ? name : null;
  }

  function bytesFor(name) {
    if (decoded[name]) return decoded[name];
    var uri = ASSETS[name];
    var bin = atob(uri.substring(uri.indexOf(',') + 1));
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    decoded[name] = bytes;
    return bytes;
  }

  var realFetch = window.fetch ? window.fetch.bind(window) : null;

  window.fetch = function (input, init) {
    var url = (typeof input === 'string') ? input
            : (input instanceof Request) ? input.url
            : (input && (input.href || input.url)) ? (input.href || input.url)
            : String(input);
    var name = keyFor(url);
    if (name) {
      try {
        var bytes = bytesFor(name);
        var type = MIME[name.substring(name.lastIndexOf('.'))] || 'application/octet-stream';
        return Promise.resolve(new Response(new Blob([bytes], { type: type }), {
          status: 200, statusText: 'OK',
          headers: { 'Content-Type': type, 'Content-Length': String(bytes.length) }
        }));
      } catch (e) { /* fall through to the real fetch (needs the CEF flag) */ }
    }
    if (!realFetch) return Promise.reject(new Error('fetch unavailable'));
    return realFetch(input, init);
  };

  /* TextureLoader loads through <img>.src, which bypasses fetch entirely.
     Wrap the src setter so matching files resolve to their embedded data URI
     (data URIs ignore crossOrigin and work on file:// pages). */
  try {
    var srcDesc = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
    if (srcDesc && srcDesc.set && srcDesc.get) {
      Object.defineProperty(HTMLImageElement.prototype, 'src', {
        configurable: true,
        enumerable: true,
        get: function () { return srcDesc.get.call(this); },
        set: function (v) {
          var name = (typeof v === 'string') ? keyFor(v) : null;
          srcDesc.set.call(this, name ? ASSETS[name] : v);
        }
      });
    }
  } catch (e) { /* old engine; the heads fail gracefully in the artwork */ }

  /* ------------------------------------------------------------------ 2/5 -- */
  /* The bundle reads its boot options once (new URLSearchParams(location.search)),
     so the clean flag has to be written into the query string before the
     bundle runs; the body class below keeps it in sync afterwards. */
  function queryFor(s) {
    var q = [];
    if (s.mode === 'wallpaper') q.push('clean=1');
    return location.pathname + (q.length ? '?' + q.join('&') : '');
  }

  function applyFlags() {
    try {
      var target = queryFor(settings);
      if (location.pathname + (location.search || '') !== target) history.replaceState(null, '', target);
    } catch (e) { /* some hosts refuse it; the DOM fallback in applyScene still applies */ }
  }
  applyFlags();

  var controls = null;
  var swayDir = 1, lastT = 0;
  var swayHome = null;
  var SWAY_SPAN = 0.5;    // rad around the starting azimuth
  var SWAY_MARGIN = 0.1;  // turn-back band

  /* A slow ping-pong drift. OrbitControls integrates _sphericalDelta with
     damping, so feeding it a per-frame increment gives a steady angular
     velocity of exactly driftSpeed rad/s. The artwork does not clamp the
     azimuth, so the drift keeps its own bounds around wherever the camera
     starts. */
  function sway(c, dt) {
    var a = c.getAzimuthalAngle();
    if (swayHome === null) swayHome = a;
    var lo = swayHome - SWAY_SPAN, hi = swayHome + SWAY_SPAN;
    if (a > hi - SWAY_MARGIN) swayDir = -1;
    else if (a < lo + SWAY_MARGIN) swayDir = 1;
    if (c._sphericalDelta) c._sphericalDelta.theta += swayDir * settings.driftSpeed * dt;
  }

  function clamp(v, lo, hi) { return Math.min(Math.max(v, lo), hi); }

  function applyScene() {
    var S = window.__snakes;
    var c = S && S.controls;
    if (c && !c.__weHooked) {
      c.__weHooked = true;
      controls = c;
      var original = c.update.bind(c);
      c.update = function (dt) {
        var now = (window.performance && performance.now) ? performance.now() : Date.now();
        var step = lastT ? Math.min(Math.max((now - lastT) / 1000, 0), 0.05) : 1 / 60;
        lastT = now;
        // drift is independent of controls.enabled: that flag only blocks input
        try { if (settings.drift) sway(c, step); } catch (e) {}
        return original(dt);
      };
    }
    if (!controls) return;

    try {
      controls.enabled = (settings.mode === 'interactive');
      controls.autoRotate = false;
    } catch (e) {}
    try {
      var look = S && S.LOOK;
      if (look) {
        look.view = settings.dof ? 0 : 1;
        look.aperture = settings.aperture;
        look.maxBlur = settings.maxblur;
        look.grain = settings.grain;
        look.vignette = settings.vignette;
      }
    } catch (e) {}
    try {
      document.body.classList.toggle('clean', settings.mode === 'wallpaper');
      var cv = controls.domElement;
      if (cv) cv.style.cursor = settings.mode === 'interactive' ? 'grab' : 'default';
    } catch (e) {}
  }

  function num(v) { var n = Number(v); return isFinite(n) ? n : null; }

  /* ------------------------------------------------------------------ 4 ---- */
  /* three.js drives its loop with requestAnimationFrame, so gating that gates
     the whole scene (Wallpaper Engine's documented limiter). A request is
     re-queued through the NATIVE rAF while the limit has not been reached, so
     the loop keeps its own timing state while the scene hands us a fresh
     callback every frame.

     A desktop host that keeps the wallpaper window behind the icons can also
     stop calling requestAnimationFrame: macOS does exactly that for an
     occluded WKWebView, and the stall can begin after the first frame. The
     boot itself runs in rAF steps (await a frame, compile, await a frame, …)
     and the picture is revealed in a 1.6 s ramp inside the loop, so a stalled
     rAF strands the artwork on the ink wireframe it draws while loading.
     While the page is still booting (and for a grace period after), a request
     the engine has not served within STALL_MS is served from a timer instead,
     which lets the artwork reach its picture. Once the grace period is over
     the watchdog goes quiet, so an idle page idles exactly as the host
     intends. */
  var realRaf = window.requestAnimationFrame.bind(window);
  var realCancel = window.cancelAnimationFrame ? window.cancelAnimationFrame.bind(window) : null;
  var fpsLimit = 0;
  var lastDelivered = 0;
  var STALL_MS = 250;
  var WATCH_AFTER_LOADING_MS = 12000;
  var watchUntil = 0;

  window.__weSetFps = function (v) {
    v = Number(v) || 0;
    fpsLimit = (v > 0 && v < 1000) ? Math.round(v) : 0;
    lastDelivered = 0;
  };

  function nowMs() {
    return (window.performance && performance.now) ? performance.now() : Date.now();
  }

  /* True while the wallpaper is starting up, and for a while after the scene
     stops showing its loading state, so the reveal ramp can finish. */
  function watching() {
    var loading = !!(document.body && document.body.classList.contains('loading'));
    var now = Date.now();
    if (loading) watchUntil = Math.max(watchUntil, now + WATCH_AFTER_LOADING_MS);
    return loading || now < watchUntil;
  }

  function queue(cb) {
    var served = false;
    var handle = 0;
    var timer = 0;

    function serve(t) {
      if (served) return;
      served = true;
      if (timer) { clearTimeout(timer); timer = 0; }
      lastDelivered = t;
      cb(t);
    }

    function armWatch() {
      if (timer) clearTimeout(timer);
      timer = setTimeout(function () {
        timer = 0;
        if (served || !watching()) return;
        serve(nowMs());
      }, STALL_MS);
    }

    function gate(t) {
      if (fpsLimit > 0) {
        var min = 1000 / fpsLimit;
        if (lastDelivered && t - lastDelivered < min - 1) { handle = realRaf(gate); armWatch(); return; }
      }
      serve(t);
    }

    handle = realRaf(gate);
    armWatch();
    return handle;
  }

  window.requestAnimationFrame = function (cb) { return queue(cb); };

  if (realCancel) {
    window.cancelAnimationFrame = function (id) { try { realCancel(id); } catch (e) {} };
  }

  /* ------------------------------------------------------------------ 5 ---- */
  window.wallpaperPropertyListener = {
    applyGeneralProperties: function (properties) {
      if (properties && properties.fps) window.__weSetFps(properties.fps);
    },
    applyUserProperties: function (properties) {
      if (!properties) return;
      if (properties.mode) settings.mode = (properties.mode.value === 'interactive') ? 'interactive' : 'wallpaper';
      if (properties.drift !== undefined) settings.drift = !!properties.drift.value;
      if (properties.driftspeed) { var s = num(properties.driftspeed.value); if (s !== null) settings.driftSpeed = clamp(s, 0.01, 2); }
      if (properties.dof !== undefined) settings.dof = !!properties.dof.value;
      if (properties.aperture) { var a = num(properties.aperture.value); if (a !== null) settings.aperture = clamp(a, 0, 0.03); }
      if (properties.maxblur) { var m = num(properties.maxblur.value); if (m !== null) settings.maxblur = clamp(m, 0, 30); }
      if (properties.grain) { var g = num(properties.grain.value); if (g !== null) settings.grain = clamp(g, 0, 0.08); }
      if (properties.vignette) { var v = num(properties.vignette.value); if (v !== null) settings.vignette = clamp(v, 0, 1); }

      applyFlags();
      applyScene();
    }
  };

  /* Insurance for a boot that never clears its loading state: the artwork
     hides itself behind the "Loading …" label until its shaders are compiled
     and the ink drawing is ready to fade into the picture. The watchdog above
     keeps frames flowing during that window, which is what the boot and the
     ramp need; if frames have been flowing for a long while and the label is
     still up anyway, drop it so the wallpaper never sits behind the text. */
  (function watchBoot() {
    var firstFrameAt = 0;
    var timer = setInterval(function () {
      try {
        var r = window.__snakes && window.__snakes.renderer;
        var frames = r && r.info && r.info.render && r.info.render.frame;
        if (frames > 0 && !firstFrameAt) firstFrameAt = Date.now();
        if (!firstFrameAt) return;
        if (!document.body.classList.contains('loading')) { clearInterval(timer); return; }
        if (Date.now() - firstFrameAt > 30000) {
          document.body.classList.remove('loading');
          clearInterval(timer);
        }
      } catch (e) {}
    }, 500);
  })();

  /* The bundle publishes __snakes while it boots; poll so the hooks land as
     early as possible and stay applied. */
  var tries = 0;
  (function wait() {
    if (window.__snakes && window.__snakes.controls) { applyScene(); return; }
    if (tries++ < 800) setTimeout(wait, 20);
  })();
  window.addEventListener('DOMContentLoaded', applyScene);
  window.addEventListener('load', applyScene);
})();
