/* ============================================================================
   Wallpaper Engine bridge — "Samsy Lab" GPGPU particles (lab.samsy.ninja)
   ----------------------------------------------------------------------------
   Loaded BEFORE the scene bundle (see index.html, classic <script defer>).
   The artwork needs no asset bridge — everything (project metadata included)
   ships inside the bundle — so this bridge adapts the scene to the
   wallpaper host:

   1. FPS GOVERNOR   honours Wallpaper Engine's global FPS limit
                     (applyGeneralProperties -> properties.fps). The scene's
                     whole animation clock is GSAP's TweenMax ticker, which
                     drives itself with requestAnimationFrame, so gating rAF
                     gates the entire loop.
   2. INPUT MODE     the camera ships with OrbitControls attached but disabled;
                     wallpaper mode keeps it that way so the desktop is never
                     dragged by accident, interactive mode enables it.
   3. CAMERA DRIFT   the artwork's own idle motion — the camera position
                     oscillates home*(1.1 - 0.17*sin(t)) — with its amplitude
                     (cam.scal) and speed (cam.spd) exposed as user properties.
                     The patched bundle multiplies the built-in values by them.
   ========================================================================== */
(function () {
  'use strict';

  /* ---------------- settings (defaults mirror project.json) --------------- */
  var settings = {
    mode: 'wallpaper',   // wallpaper | interactive
    drift: 1,            // 0 = static camera, 1 = original amplitude, 2 = double
    driftspeed: 1        // 0 = frozen phase, 1 = original speed, 2 = double
  };

  function num(v) { var n = Number(v); return isFinite(n) ? n : null; }

  /* ------------------------------------------------------------------ 1 ---- */
  /* three.js drives its loop with requestAnimationFrame, so gating that gates
     the whole scene (Wallpaper Engine's documented limiter). A request is
     re-queued through the NATIVE rAF while the limit has not been reached, so
     the loop keeps its own timing state while the scene hands us a fresh
     callback every frame. */
  var realRaf = window.requestAnimationFrame.bind(window);
  var realCancel = window.cancelAnimationFrame ? window.cancelAnimationFrame.bind(window) : null;
  var fpsLimit = 0;
  var lastDelivered = 0;

  window.__weSetFps = function (v) {
    v = Number(v) || 0;
    fpsLimit = (v > 0 && v < 1000) ? Math.round(v) : 0;
    lastDelivered = 0;
  };

  window.requestAnimationFrame = function (cb) {
    function gate(t) {
      if (fpsLimit > 0) {
        var min = 1000 / fpsLimit;
        if (lastDelivered && t - lastDelivered < min - 1) { realRaf(gate); return; }
      }
      lastDelivered = t;
      cb(t);
    }
    return realRaf(gate);
  };

  if (realCancel) {
    window.cancelAnimationFrame = function (id) { try { realCancel(id); } catch (e) {} };
  }

  /* ------------------------------------------------------------------ 2/3 -- */
  function applyScene() {
    var cam = window.cam;
    if (!cam) return;
    try {
      if (cam.controls) {
        cam.controls.enabled = (settings.mode === 'interactive');
        cam.controls.autoRotate = false;
      }
      cam.scal = Math.min(Math.max(settings.drift, 0), 2);
      cam.spd = Math.min(Math.max(settings.driftspeed, 0), 2);
      var cv = document.querySelector('.wrapper canvas');
      if (cv) cv.style.cursor = settings.mode === 'interactive' ? 'move' : 'default';
    } catch (e) { /* the scene is not up yet; the poll below retries */ }
  }

  window.wallpaperPropertyListener = {
    applyGeneralProperties: function (properties) {
      if (properties && properties.fps) window.__weSetFps(properties.fps);
    },
    applyUserProperties: function (properties) {
      if (!properties) return;
      if (properties.mode) settings.mode = (properties.mode.value === 'interactive') ? 'interactive' : 'wallpaper';
      if (properties.drift !== undefined) { var d = num(properties.drift.value); if (d !== null) settings.drift = d; }
      if (properties.driftspeed !== undefined) { var s = num(properties.driftspeed.value); if (s !== null) settings.driftspeed = s; }
      applyScene();
    }
  };

  /* The bundle publishes window.cam (camera rig) while it boots; poll so the
     hooks land as early as possible and stay applied. */
  var tries = 0;
  (function wait() {
    if (window.cam) { applyScene(); return; }
    if (tries++ < 600) setTimeout(wait, 25);
  })();
  window.addEventListener('DOMContentLoaded', function () { applyScene(); });
  window.addEventListener('load', function () { applyScene(); });
})();
