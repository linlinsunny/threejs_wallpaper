/* ============================================================================
   Wallpaper Engine bridge — "Amano Nature Aquarium"
   ----------------------------------------------------------------------------
   Loaded BEFORE the artwork's inline ES-module bundle (classic <script> in
   <head>, so it runs first; the module is deferred). The artwork exposes its
   runtime on window:

     window.__AQ      = { ctx, renderer, scene, camera, setView, ... }
     window.__AQ_CTX  = { scene, camera, controls, params, time, ... }
     window.__AQ_READY = boolean once the tank has finished growing

   This bridge adapts the scene to the wallpaper host:

   1. FPS GOVERNOR   honours Wallpaper Engine's global FPS limit by gating
                     requestAnimationFrame. The artwork drives its whole
                     loop through rAF (see function Nb), so gating rAF gates
                     the entire simulation.
   2. INPUT MODE     the artwork ships OrbitControls; wallpaper mode keeps
                     them disabled so the desktop is never dragged by accident.
   3. LIGHTING       the tank is lit by one HemisphereLight (ambient sky) and
                     two SpotLights (the overhead lamp). Three panel sliders
                     scale these groups on top of the artwork's own values,
                     plus a master tone-mapping exposure. Original intensities
                     are captured once and never lost, so the sliders are
                     non-destructive.
   4. WATER RIPPLES  the surface waves are 32 sine waves stored in shared
                     uniforms (uWvK: wave vector + angular speed per wave,
                     uWvA: amplitude). Panel sliders rescale the wave vectors
                     (density) and the angular speed (speed) on top of the
                     captured base values; amplitude is compensated so the
                     wave slope stays natural at any density.
   5. FISH SCHOOL    the school lives under the fauna group as InstancedMesh
                     named "rummy-nose-*". The artwork rebuilds every fish
                     matrix each frame, so a per-frame hook (registered after
                     the fauna module) can enforce a show/hide toggle and
                     post-scale the matrices for a global fish size without
                     ever drifting from the simulation.
   ========================================================================== */
(function () {
  'use strict';

  /* ---------------- settings (defaults mirror project.json) --------------- */
  var settings = {
    mode: 'wallpaper',   // wallpaper | interactive
    lightbrightness: 1,  // master multiplier on every light's intensity
    ambientlight: 1,     // extra multiplier for the HemisphereLight
    keylight: 1,         // extra multiplier for the SpotLights (overhead lamp)
    exposure: 1,         // renderer.toneMappingExposure
    ripplespeed: 1,      // multiplier on the waves' angular speed
    rippledensity: 1,    // multiplier on the waves' spatial frequency
    fish: 'show',        // show | hide
    fishsize: 1          // global fish scale
  };

  function num(v) { var n = Number(v); return isFinite(n) ? n : null; }
  function clamp(v, lo, hi) { return Math.min(Math.max(v, lo), hi); }

  /* ------------------------------------------------------------------ 1 ---- */
  /* Gate requestAnimationFrame so the scene honours Wallpaper Engine's FPS
     limit. Each request is re-queued through the native rAF until the limit
     allows delivery, keeping the artwork's own timing state intact. */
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

  /* ------------------------------------------------------------------ 3 ---- */
  /* Capture each light's original intensity and kind exactly once, so the
     sliders stay relative and reversible. */
  var lights = null;

  function collectLights() {
    var ctx = window.__AQ_CTX;
    if (!ctx || !ctx.scene) return false;
    if (lights) return true;
    var found = [];
    try {
      ctx.scene.traverse(function (o) {
        if (o && o.isLight) {
          var kind = o.isHemisphereLight ? 'hemi'
                   : o.isSpotLight ? 'spot'
                   : o.isDirectionalLight ? 'dir'
                   : 'other';
          found.push({ obj: o, base: o.intensity, kind: kind });
        }
      });
    } catch (e) { return false; }
    if (!found.length) return false;
    lights = found;
    return true;
  }

  function applyLighting() {
    if (!collectLights()) return;
    var master = clamp(settings.lightbrightness, 0, 3);
    var amb = clamp(settings.ambientlight, 0, 3);
    var key = clamp(settings.keylight, 0, 3);
    for (var i = 0; i < lights.length; i++) {
      var L = lights[i];
      var k = master;
      if (L.kind === 'hemi') k *= amb;
      else if (L.kind === 'spot') k *= key;
      L.obj.intensity = L.base * k;
    }
    var r = window.__AQ && window.__AQ.renderer;
    if (r && typeof r.toneMappingExposure === 'number') {
      r.toneMappingExposure = clamp(settings.exposure, 0.1, 3);
    }
  }

  /* ------------------------------------------------------------------ 4 ---- */
  /* Water ripples. The artwork synthesises 32 sine waves into two uniforms
     shared by every water shader (surface mesh, caustics, refraction):
       uWvK[i] = (kx, kz, omega, phase)      uWvA[i] = amplitude
     Density rescales the wave vectors (shorter wavelength -> more ripples)
     and divides the amplitude so the wave slope stays natural; speed
     rescales omega. Base values are captured once -> non-destructive. */
  var waves = null;

  function collectWaves() {
    if (waves) return true;
    var ctx = window.__AQ_CTX;
    var w = ctx && ctx.registry && ctx.registry.water;
    var u = w && w.waves && w.waves.uniforms;
    if (!u || !u.uWvK || !u.uWvA || !u.uWvK.value || !u.uWvA.value) return false;
    var k = u.uWvK.value, a = u.uWvA.value, base = [];
    for (var i = 0; i < k.length; i++) {
      base.push({ kx: k[i].x, kz: k[i].y, w: k[i].z, amp: a[i] });
    }
    waves = { k: k, a: a, base: base };
    return true;
  }

  function applyRipples() {
    if (!collectWaves()) return;
    var dens = clamp(settings.rippledensity, 0.25, 3);
    var spd = clamp(settings.ripplespeed, 0.1, 4);
    var k = waves.k, a = waves.a, base = waves.base;
    for (var i = 0; i < k.length; i++) {
      var b = base[i];
      k[i].x = b.kx * dens;
      k[i].y = b.kz * dens;
      k[i].z = b.w * spd;
      a[i] = b.amp / dens;
    }
  }

  /* ------------------------------------------------------------------ 5 ---- */
  /* Fish school. All fish meshes live under the fauna group as InstancedMesh
     named "rummy-nose-*" (bodies + fins share one instanceMatrix per LOD
     bucket; the two shadow proxies share another). The artwork rewrites
     every instance matrix each frame, so a hook registered AFTER the fauna
     module's own update can safely:
       - enforce the show/hide toggle (otherwise the artwork resets it),
       - post-scale the rotation block of each matrix for a global size
         change; fresh matrices every frame prevent any drift. */
  var fishMeshes = null, fishHooked = false;

  function collectFish() {
    if (fishMeshes) return true;
    var ctx = window.__AQ_CTX;
    var f = ctx && ctx.registry && ctx.registry.fauna;
    if (!f || !f.group) return false;
    var list = [];
    try {
      f.group.traverse(function (o) {
        if (o && o.isInstancedMesh && o.instanceMatrix &&
            typeof o.name === 'string' && o.name.indexOf('rummy-nose') === 0) {
          var dup = false;
          for (var i = 0; i < list.length; i++) {
            if (list[i].attr === o.instanceMatrix) { dup = true; break; }
          }
          /* Visibility is per-mesh, so every mesh is tracked; matrices are
             shared between bodies/fins and between the two shadow proxies,
             so only the first mesh of each shared matrix gets scaled. */
          list.push({ mesh: o, attr: o.instanceMatrix, scale: !dup });
        }
      });
    } catch (e) { return false; }
    if (!list.length) return false;
    fishMeshes = list;
    return true;
  }

  function registerFishHook() {
    if (fishHooked) return;
    var ctx = window.__AQ_CTX;
    if (!ctx || typeof ctx.onUpdate !== 'function') return;
    fishHooked = true;
    ctx.onUpdate(function () {
      if (!collectFish()) return;
      var show = (settings.fish !== 'hide');
      var f = clamp(settings.fishsize, 0.2, 4);
      for (var i = 0; i < fishMeshes.length; i++) {
        var e = fishMeshes[i], m = e.mesh;
        if (m.visible !== show) m.visible = show;
        if (!show || f === 1 || !e.scale) continue;
        var arr = e.attr.array;
        var n = (m.count | 0) * 16;
        for (var off = 0; off < n; off += 16) {
          arr[off] *= f;         arr[off + 1] *= f; arr[off + 2] *= f;
          arr[off + 4] *= f;     arr[off + 5] *= f; arr[off + 6] *= f;
          arr[off + 8] *= f;     arr[off + 9] *= f; arr[off + 10] *= f;
        }
      }
    });
  }

  /* ------------------------------------------------------------------ 2 ---- */
  function applyInputMode() {
    var ctx = window.__AQ_CTX;
    if (!ctx || !ctx.controls) return;
    try {
      ctx.controls.enabled = (settings.mode === 'interactive');
      ctx.controls.autoRotate = false;
      var cv = document.querySelector('#app canvas');
      if (cv) cv.style.cursor = settings.mode === 'interactive' ? 'move' : 'default';
    } catch (e) {}
  }

  function applyAll() { applyInputMode(); applyLighting(); applyRipples(); }

  /* --------------------------- host integration -------------------------- */
  window.wallpaperPropertyListener = {
    applyGeneralProperties: function (properties) {
      if (properties && properties.fps) window.__weSetFps(properties.fps);
    },
    applyUserProperties: function (properties) {
      if (!properties) return;
      if (properties.mode) settings.mode = (properties.mode.value === 'interactive') ? 'interactive' : 'wallpaper';
      if (properties.lightbrightness !== undefined) { var a = num(properties.lightbrightness.value); if (a !== null) settings.lightbrightness = a; }
      if (properties.ambientlight !== undefined) { var b = num(properties.ambientlight.value); if (b !== null) settings.ambientlight = b; }
      if (properties.keylight !== undefined) { var c = num(properties.keylight.value); if (c !== null) settings.keylight = c; }
      if (properties.exposure !== undefined) { var d = num(properties.exposure.value); if (d !== null) settings.exposure = d; }
      if (properties.ripplespeed !== undefined) { var e = num(properties.ripplespeed.value); if (e !== null) settings.ripplespeed = e; }
      if (properties.rippledensity !== undefined) { var f = num(properties.rippledensity.value); if (f !== null) settings.rippledensity = f; }
      if (properties.fish !== undefined) { settings.fish = (properties.fish.value === 'hide') ? 'hide' : 'show'; }
      if (properties.fishsize !== undefined) { var g = num(properties.fishsize.value); if (g !== null) settings.fishsize = g; }
      applyAll();
    }
  };

  /* The artwork boots its scene asynchronously (it "plants the tank") and
     builds its modules in order: environment (lights) -> ... -> water ->
     fauna -> post. Poll until every subsystem this bridge drives exists,
     then apply the current settings and stay applied. */
  var tries = 0;
  (function wait() {
    var done = true;
    if (collectLights()) applyLighting(); else done = false;
    if (collectWaves()) applyRipples(); else done = false;
    if (collectFish()) registerFishHook(); else done = false;
    if (!done && tries++ < 2400) { setTimeout(wait, 25); return; }
    applyInputMode();
  })();

  window.addEventListener('DOMContentLoaded', applyAll);
  window.addEventListener('load', applyAll);
})();