/* ============================================================================
   Wallpaper Engine bridge — "12 · Feather" (Codevember 2026, Theo Tillberg)
   ----------------------------------------------------------------------------
   Loaded BEFORE the scene bundle (see index.html, three <script defer>).
   It makes the scene self-contained inside Wallpaper Engine's CEF host
   (file:// origin, no local web server) and exposes user properties.

   1. ASSET BRIDGE   fetch("./branch.glb") is answered from the embedded copy
                     in glbdata.js. Chrome blocks fetch/XHR of local files on a
                     file:// page (only --allow-file-access-from-files lifts
                     that), so this removes the need for that setting entirely.
   2. INPUT MODE     wallpaper mode sets controls.enabled = false: every
                     OrbitControls handler returns early on that flag, so the
                     desktop is never dragged/zoomed by accident.
   3. CAMERA SWAY    a slow ping-pong drift inside the existing azimuth limits
                     (the built-in autoRotate would simply park on the limit).
   4. FPS GOVERNOR   honours Wallpaper Engine's global FPS limit
                     (applyGeneralProperties -> properties.fps), which is the
                     documented way: three.js drives its loop with rAF.
   5. USER PROPS     mapped to the objects the scene publishes itself:
                     Object.assign(window,{__scene,__camera,__renderer,
                       __controls,__post,__frame,__seeds,__insects,__ambient,__sway})
                     plus window.__bird (the bird rig, .mind = behaviour brain).
   ========================================================================== */
(function () {
  'use strict';

  /* ---------------- settings (defaults mirror project.json) --------------- */
  var settings = {
    mode: 'wallpaper',   // wallpaper | interactive
    orbit: true,         // slow camera sway
    orbitSpeed: 0.25,    // rad / s  (full allowed span is 1.3 rad)
    life: true,          // bird idle motion: blink, tail, wing, ruffle, gaze
    calm: 0.32,          // 0 = sedated, 1 = agitated (the scene's own "mood")
    fx: true             // post-processing; changing this needs a page reload
  };

  /* ------------------------------------------------------------------ 1 ---- */
  var ASSETS = window.__WE_ASSETS || {};
  var decoded = {};
  var MIME = { '.glb': 'model/gltf-binary', '.json': 'application/json' };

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

  /* ------------------------------------------------------------------ 2/5 -- */
  /* The bundle reads its boot options once (new URLSearchParams(location.search)),
     so the only flag that cannot be applied live — nopost — has to be written
     into the query string before the bundle runs. */
  var search = location.search || '';
  settings.fx = !/[?&]nopost=/.test(search);

  function queryFor(s) {
    var q = [];
    if (!s.fx) q.push('nopost=1');
    if (s.mode === 'wallpaper') q.push('clean=1');
    return location.pathname + (q.length ? '?' + q.join('&') : '');
  }

  function applyFlags() {
    try {
      var target = queryFor(settings);
      if (location.pathname + (location.search || '') !== target) history.replaceState(null, '', target);
    } catch (e) { /* some hosts refuse it; the DOM fallbacks below still apply */ }
  }
  applyFlags();

  var controls = null;
  var swayDir = 1, lastT = 0;

  /* A slow ping-pong drift. OrbitControls integrates _sphericalDelta with
     damping, so feeding it a per-frame increment gives a steady angular
     velocity of exactly orbitSpeed rad/s; the scene's own azimuth clamp
     (-0.45 … 0.85) is applied inside update(), so the drift can never
     leave the framing the artwork was built for. */
  function sway(c, dt) {
    var lo = c.minAzimuthAngle, hi = c.maxAzimuthAngle;
    var span = hi - lo;
    if (!isFinite(span) || span <= 0.05 || !c._sphericalDelta) return;
    var a = c.getAzimuthalAngle();
    var margin = span * 0.04;
    if (a > hi - margin) swayDir = -1;
    else if (a < lo + margin) swayDir = 1;
    c._sphericalDelta.theta += swayDir * settings.orbitSpeed * dt;
  }

  function applyScene() {
    var c = window.__controls;
    if (c && !c.__weHooked) {
      c.__weHooked = true;
      controls = c;
      var original = c.update.bind(c);
      c.update = function (dt) {
        var now = (window.performance && performance.now) ? performance.now() : Date.now();
        var step = lastT ? Math.min(Math.max((now - lastT) / 1000, 0), 0.05) : 1 / 60;
        lastT = now;
        // sway is independent of controls.enabled: that flag only blocks input
        try { if (settings.orbit) sway(c, step); } catch (e) {}
        return original(dt);
      };
    }
    if (!controls) return;

    try {
      controls.enabled = (settings.mode === 'interactive');
      controls.autoRotate = false;
    } catch (e) {}
    try {
      var b = window.__bird && window.__bird.mind;
      if (b) {
        b.quiet = !settings.life;
        b.baseline = settings.calm;
        if (!settings.life) b.arousal = 0;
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
     scene finishes its start-up in rAF steps (await a frame, compile, await a
     frame, …) and then draws its picture in a 1.6 s ramp inside the loop, so a
     stalled rAF strands it on the pencil sketch it paints while loading — the
     millimetre paper with the white wireframe bird, which is what a wallpaper
     looks like when it never finishes loading. While the page is still booting
     (and for a grace period after), a request the engine has not served within
     STALL_MS is served from a timer instead, which lets the artwork reach its
     picture. Once the grace period is over the watchdog goes quiet, so an idle
     page idles exactly as the host intends. */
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
     stops hiding behind its loading state, so the reveal ramp can finish. */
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
      if (properties.fx) {
        var wantFx = !!properties.fx.value;
        if (wantFx !== settings.fx) {
          settings.fx = wantFx;
          // nopost is only read while booting: restart with the matching query
          try { location.replace(queryFor(settings)); } catch (e) {}
          return;
        }
      }
      if (properties.mode) settings.mode = (properties.mode.value === 'interactive') ? 'interactive' : 'wallpaper';
      if (properties.orbit !== undefined) settings.orbit = !!properties.orbit.value;
      if (properties.orbitspeed) { var s = num(properties.orbitspeed.value); if (s !== null) settings.orbitSpeed = Math.min(Math.abs(s), 2); }
      if (properties.life !== undefined) settings.life = !!properties.life.value;
      if (properties.calm) { var c = num(properties.calm.value); if (c !== null) settings.calm = Math.min(Math.max(c, 0), 1); }

      applyFlags();
      applyScene();
    }
  };

  /* Insurance for a launch that never finishes (a stalled compile, a texture
     the driver will not upload, a frame the host never delivers): the scene
     hides itself behind the loading / pending state until its shaders and
     textures are ready, then fades the pencil drawing into the picture. If that
     fade has not begun some seconds after the first frame, take it over: hold
     uReveal at a wall-clock ramp (the grade pass writes its own value every
     frame, so the property answers for itself and keeps the scene's writes in a
     backing field), and stop asking the post pass for the wire drawing, which
     otherwise costs a second full scene render every frame for a picture it no
     longer shows. */
  var revealed = false;

  function forceReveal(dropDrawing) {
    var post = window.__post;
    var u = post && post.grade && post.grade.uReveal;
    if (!u || u.__weHeld) return;
    var start = nowMs();
    var held = { value: u.value };
    Object.defineProperty(u, 'value', {
      configurable: true,
      enumerable: true,
      get: function () {
        var t = Math.min((nowMs() - start) / 1600, 1);
        return t * t * (3 - 2 * t);
      },
      set: function (v) { held.value = v; }
    });
    u.__weHeld = true;

    if (dropDrawing && post.render && !post.__weRender) {
      var original = post.render;
      post.render = function (scene, camera, time, drawing) {
        return original.call(this, scene, camera, time, null);
      };
      post.__weRender = true;
    }

    try {
      document.body.classList.remove('loading');
      var cv = document.getElementById('c');
      if (cv) { cv.classList.remove('pending'); cv.classList.remove('drawing'); }
    } catch (e) {}
  }

  /* Watches the boot from the outside: one frame is all it takes to know the
     scene is running, so nothing here depends on frames arriving at any rate. */
  var firstFrameAt = 0;
  (function watchBoot() {
    var timer = setInterval(function () {
      try {
        var r = window.__renderer;
        var post = window.__post;
        if (!r || !r.info || !r.info.render || !post || !post.grade) return;
        if (r.info.render.frame > 0 && !firstFrameAt) firstFrameAt = Date.now();
        if (!firstFrameAt) return;
        var loading = document.body.classList.contains('loading');
        var reveal = post.grade.uReveal.value;
        var waited = Date.now() - firstFrameAt;
        if (loading && waited > 12000) { forceReveal(true); revealed = true; }
        else if (!loading && reveal <= 0 && waited > 6000) { forceReveal(true); revealed = true; }
        else if (!loading && reveal >= 1) revealed = true;
        if (revealed) clearInterval(timer);
      } catch (e) {}
    }, 500);
  })();

  /* The bundle publishes __controls while it boots; poll so the hooks land
     as early as possible and stay applied. */
  var tries = 0;
  (function wait() {
    if (window.__controls) { applyScene(); return; }
    if (tries++ < 800) setTimeout(wait, 20);
  })();
  window.addEventListener('DOMContentLoaded', applyScene);
  window.addEventListener('load', applyScene);
})();
