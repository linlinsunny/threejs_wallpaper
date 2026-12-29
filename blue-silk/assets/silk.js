/* ------------------------------------------------------------------ *
 *  蓝丝流光 · Blue Silk Flow
 *  以当前桌面壁纸（Windows Bloom 蓝色丝绸）为基础的 Three.js 动态壁纸
 *
 *  画面构成：
 *    1. 背景微光：缓慢呼吸的深蓝光晕
 *    2. 丝绸本体（3840×2400 原始壁纸贴图）：
 *       - 大尺度缓慢起伏（billow）：整块丝绸像被微风轻托
 *       - 沿褶皱流线（flow map）的滑动：丝带顺着自身走向来回流动
 *       - 高度场 + 动态波纹 → 法线 → 缓慢游走的主光 → 缎面 / 各向异性高光
 *       - 边缘轮廓光（rim）
 *    3. 胶片式抖动，消除暗部色带
 *
 *  所有运动纯自动、无鼠标交互，节奏放慢（光周期 ~2 分钟，起伏周期 ~30 秒）。
 * ------------------------------------------------------------------ */
(function () {
  'use strict';

  var canvas = document.getElementById('scene');
  var loadingEl = document.getElementById('loading');
  var loadingTextEl = document.getElementById('loadingText');

  function showError(msg) {
    loadingTextEl.innerHTML = '<div class="error">' + msg + '</div>';
    var sp = loadingEl.querySelector('.spinner');
    if (sp) sp.remove();
  }

  var renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas: canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance'
    });
  } catch (err) {
    showError('当前环境不支持 WebGL，无法渲染该壁纸。');
    return;
  }

  // 保持原生清晰度（DPR 不做性能降档，仅限制到 2x）
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputEncoding = THREE.LinearEncoding;   // 片元着色器内自行做 gamma
  renderer.toneMapping = THREE.NoToneMapping;

  var scene = new THREE.Scene();
  var camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  var MAP_ASPECT = 3840 / 2400;

  var uniforms = {
    uMap:          { value: null },
    uFlow:         { value: null },
    uTime:         { value: 0 },
    uMapAspect:    { value: MAP_ASPECT },
    uScreenAspect: { value: window.innerWidth / window.innerHeight },
    uExposure:     { value: 1.0 }
  };

  var VERT = [
    'varying vec2 vUv;',
    'void main() {',
    '  vUv = uv;',
    '  gl_Position = vec4(position.xy, 0.0, 1.0);',
    '}'
  ].join('\n');

  var FRAG = [
    'precision highp float;',
    '',
    'varying vec2 vUv;',
    'uniform sampler2D uMap;',
    'uniform sampler2D uFlow;',
    'uniform float uTime;',
    'uniform float uMapAspect;',
    'uniform float uScreenAspect;',
    'uniform float uExposure;',
    '',
    '/* ---------------- simplex noise (Ashima Arts) ---------------- */',
    'vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }',
    'vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }',
    'vec3 permute(vec3 x) { return mod289(((x * 34.0) + 1.0) * x); }',
    'float snoise(vec2 v) {',
    '  const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);',
    '  vec2 i  = floor(v + dot(v, C.yy));',
    '  vec2 x0 = v -   i + dot(i, C.xx);',
    '  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);',
    '  vec4 x12 = x0.xyxy + C.xxzz;',
    '  x12.xy -= i1;',
    '  i = mod289(i);',
    '  vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));',
    '  vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);',
    '  m = m * m; m = m * m;',
    '  vec3 x = 2.0 * fract(p * C.www) - 1.0;',
    '  vec3 h = abs(x) - 0.5;',
    '  vec3 ox = floor(x + 0.5);',
    '  vec3 a0 = x - ox;',
    '  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);',
    '  vec3 g;',
    '  g.x  = a0.x * x0.x + h.x * x0.y;',
    '  g.yz = a0.yz * x12.xz + h.yz * x12.yw;',
    '  return 130.0 * dot(m, g);',
    '}',
    '',
    'float hash12(vec2 p) {',
    '  vec3 p3 = fract(vec3(p.xyx) * 0.1031);',
    '  p3 += dot(p3, p3.yzx + 33.33);',
    '  return fract((p3.x + p3.y) * p3.z);',
    '}',
    '',
    '/* 流动波纹（高度扰动）：三层慢速噪声，波峰缓慢游走 */',
    'float ripple(vec2 q, float t) {',
    '  float r  = 0.58 * snoise(q * 2.1 + vec2(0.0, t * 0.11));',
    '  r += 0.28 * snoise(q * 4.6 + vec2(t * 0.14, 3.7));',
    '  r += 0.14 * snoise(q * 9.3 + vec2(7.1, -t * 0.17));',
    '  return r;',
    '}',
    '',
    'void main() {',
    '  /* ---- 与原壁纸“填充”一致的比例映射（居中裁切） ---- */',
    '  vec2 wuv = vUv - 0.5;',
    '  if (uScreenAspect > uMapAspect) wuv.y *= uMapAspect / uScreenAspect;',
    '  else                            wuv.x *= uScreenAspect / uMapAspect;',
    '  wuv += 0.5;',
    '',
    '  /* q：等比坐标，1.0 = 壁纸高度 */',
    '  vec2 q = (wuv - 0.5) * vec2(uMapAspect, 1.0);',
    '  float t = uTime;',
    '',
    '  /* 画幅边缘不做位移，保持和原壁纸完全对齐 */',
    '  float edge = smoothstep(0.0, 0.05, wuv.x) * smoothstep(0.0, 0.05, 1.0 - wuv.x)',
    '             * smoothstep(0.0, 0.05, wuv.y) * smoothstep(0.0, 0.05, 1.0 - wuv.y);',
    '',
    '  /* ---- 1) 大尺度持续飘动：噪声域随风滚动，绸面连绵起伏 ---- */',
    '  float b1 = snoise(q * 1.05 + vec2(-t * 0.070, t * 0.026) + vec2(1.7, 0.0));',
    '  float b2 = snoise(q * 1.05 + vec2(9.3, 2.4) + vec2(0.048, -0.062) * t);',
    '  float b3 = snoise(q * 2.45 + vec2(-t * 0.115, 4.1) + vec2(0.0, -0.075) * t);',
    '  float b4 = snoise(q * 2.45 + vec2(6.2, 8.8) + vec2(-0.083, 0.052) * t);',
    '  vec2 billow = vec2(b1 + 0.5 * b3, b2 + 0.5 * b4);',
    '',
    '  /* ---- 2) 沿褶皱法向的缓慢推拉（高度梯度，连续无撕裂） ---- */',
    '  vec3 f0 = texture2D(uFlow, wuv).rgb;',
    '  vec2 d0 = f0.rg * 2.0 - 1.0;',
    '  float ge  = 0.010;',
    '  float gex = ge / uMapAspect;',
    '  float ghL = texture2D(uFlow, wuv - vec2(gex, 0.0)).b;',
    '  float ghR = texture2D(uFlow, wuv + vec2(gex, 0.0)).b;',
    '  float ghD = texture2D(uFlow, wuv - vec2(0.0, ge)).b;',
    '  float ghU = texture2D(uFlow, wuv + vec2(0.0, ge)).b;',
    '  vec2 gradH = vec2(ghR - ghL, ghU - ghD) / (2.0 * ge);',
    '  float gradMag = length(gradH);',
    '  vec2 foldDir = gradH / max(gradMag, 1e-4);',
    '  float foldW = smoothstep(0.35, 7.0, gradMag);',
    '  /* 褶皱波浪：一道波沿对角线持续滚过整匹布面 */',
    '  float wavePhase = t * 0.40 - dot(q, vec2(0.62, 0.78)) * 5.0 + 1.6 * b1;',
    '',
    '  vec2 dispQ = billow * 0.018 + foldDir * foldW * 0.012 * sin(wavePhase);',
    '  vec2 uvC = wuv + dispQ * edge / vec2(uMapAspect, 1.0);',
    '  uvC = clamp(uvC, 0.0015, 0.9985);',
    '',
    '  vec3 base = texture2D(uMap, uvC).rgb;',
    '',
    '  /* ---- 3) 高度场 + 动态波纹 → 法线 ---- */',
    '  float e  = 0.0052;',
    '  float ex = e / uMapAspect;',
    '  float dynAmp = 0.16;',
    '  float hL = texture2D(uFlow, uvC - vec2(ex, 0.0)).b + dynAmp * ripple(q - vec2(e, 0.0), t);',
    '  float hR = texture2D(uFlow, uvC + vec2(ex, 0.0)).b + dynAmp * ripple(q + vec2(e, 0.0), t);',
    '  float hD = texture2D(uFlow, uvC - vec2(0.0, e)).b + dynAmp * ripple(q - vec2(0.0, e), t);',
    '  float hU = texture2D(uFlow, uvC + vec2(0.0, e)).b + dynAmp * ripple(q + vec2(0.0, e), t);',
    '  float gx = (hR - hL) / (2.0 * e);',
    '  float gy = (hU - hD) / (2.0 * e);',
    '  vec3 N = normalize(vec3(-gx * 0.026, -gy * 0.026, 1.0));',
    '',
    '  /* ---- 4) 缓慢游走的主光 + 缎面高光 ---- */',
    '  float lt = t * 0.10;',
    '  vec3 L  = normalize(vec3(cos(lt) * 0.72, 0.30 + 0.18 * sin(lt * 0.61 + 1.0), 0.62));',
    '  vec3 Hv = normalize(L + vec3(0.0, 0.0, 1.0));',
    '  float ndl = max(dot(N, L), 0.0);',
    '  float ndh = max(dot(N, Hv), 0.0);',
    '  float specBroad = pow(ndh, 14.0);',
    '  float specTight = pow(ndh, 60.0);',
    '  float rim = pow(1.0 - clamp(N.z, 0.0, 1.0), 2.4);',
    '',
    '  /* 各向异性丝光：沿褶皱切向拉长的光带 */',
    '  float ftw = min(length(d0), 1.0);',
    '  vec2 fdir = d0 / max(length(d0), 1e-4);',
    '  vec3 T = normalize(vec3(fdir, 0.0));',
    '  float tdh = dot(T, Hv);',
    '  float sinTH = sqrt(max(1.0 - tdh * tdh, 0.0));',
    '  float aniso = pow(sinTH, 24.0) * ftw;',
    '  float shimmer = 0.62 + 0.38 * snoise(q * 3.4 + vec2(t * 0.22, -t * 0.17));',
    '',
    '  /* 丝绸区域蒙版：背景深蓝不参与高光 */',
    '  float silk = smoothstep(0.16, 0.34, base.b);',
    '',
    '  /* 缓慢扫过整匹丝绸的柔光带（约 74 秒一圈，边界处衰减为 0 无跳变） */',
    '  float sweepX = dot(q, vec2(0.78, 0.62));',
    '  float sweepPos = mod(t * 0.075, 2.6) - 1.1;',
    '  float sweep = exp(-pow((sweepX - sweepPos) * 3.0, 2.0));',
    '',
    '  vec3 lin = pow(base, vec3(2.2));',
    '  lin *= mix(1.0, 0.86 + 0.28 * ndl, 0.50 * silk);',
    '  vec3 sheenCol = vec3(0.42, 0.68, 1.0);',
    '  float sheenEnv = 0.72 + 1.25 * sweep;',
    '  lin += sheenCol * (specBroad * 0.030 + specTight * 0.065) * sheenEnv * silk;',
    '  lin += sheenCol * aniso * shimmer * 0.032 * sheenEnv * silk;',
    '  lin += vec3(0.25, 0.55, 1.0) * rim * 0.055 * silk;',
    '',
    '  /* ---- 5) 背景微光：缓慢呼吸的深蓝光晕 ---- */',
    '  float glowR = length((q - vec2(0.02, 0.0)) * vec2(0.72, 1.0));',
    '  float glow = smoothstep(0.88, 0.08, glowR);',
    '  lin += vec3(0.0004, 0.0010, 0.0030) * glow * (0.65 + 0.35 * sin(t * 0.10));',
    '',
    '  /* 轻微暗角 */',
    '  float vig = smoothstep(1.35, 0.45, length(q * vec2(0.85, 1.0)));',
    '  lin *= mix(0.88, 1.0, vig);',
    '',
    '  lin *= uExposure;',
    '  vec3 col = pow(max(lin, vec3(0.0)), vec3(1.0 / 2.2));',
    '',
    '  /* 细粒度抖动，避免 8bit 暗部渐变色带 */',
    '  float dn = hash12(gl_FragCoord.xy);',
    '  col += (dn - 0.5) / 255.0;',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  var material = new THREE.ShaderMaterial({
    uniforms: uniforms,
    vertexShader: VERT,
    fragmentShader: FRAG,
    depthTest: false,
    depthWrite: false
  });

  var quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  scene.add(quad);

  /* ------------------------------------------------------------------ *
   *  纹理加载（data URI 内嵌，file:// 与 http 均不受跨域限制）
   * ------------------------------------------------------------------ */
  var images = window.SILK_TEXTURES || {};

  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error('纹理解码失败')); };
      img.src = src;
    });
  }

  function makeTexture(img, isMap) {
    var tex = new THREE.Texture(img);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = isMap ? renderer.capabilities.getMaxAnisotropy() : Math.min(4, renderer.capabilities.getMaxAnisotropy());
    tex.encoding = THREE.LinearEncoding;
    tex.needsUpdate = true;
    return tex;
  }

  /* ------------------------------------------------------------------ *
   *  时间控制（所有运动均为纯自动；可用 ?t=秒 冻结到指定时刻便于核对画面）
   * ------------------------------------------------------------------ */
  var query = {};
  try {
    var sp = new URLSearchParams(window.location.search);
    sp.forEach(function (v, k) { query[k] = v; });
  } catch (_) { /* 忽略 */ }

  var frozenTime = (query.t !== undefined && query.t !== '' && !isNaN(parseFloat(query.t))) ? parseFloat(query.t) : null;
  var startStamp = performance.now();
  var currentTime = frozenTime !== null ? frozenTime : 0;
  /* 整体动感倍速：?motion=1.5 可整体加速，__silk.setMotion(x) 运行时调整 */
  var motionScale = (query.motion !== undefined && !isNaN(parseFloat(query.motion)) && parseFloat(query.motion) > 0) ? parseFloat(query.motion) : 1.0;

  window.__silk = {
    ready: false,
    frozen: frozenTime !== null,
    setTime: function (s) { frozenTime = s; currentTime = s; },
    setMotion: function (v) { motionScale = Math.max(0.1, v); },
    getMotion: function () { return motionScale; },
    resume: function () { frozenTime = null; startStamp = performance.now() - currentTime * 1000; },
    getTime: function () { return currentTime; },
    renderer: renderer,
    uniforms: uniforms
  };

  function onResize() {
    var w = Math.max(1, window.innerWidth);
    var h = Math.max(1, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    uniforms.uScreenAspect.value = w / h;
  }
  window.addEventListener('resize', onResize);

  var running = true;
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) {
      // 页面不可见期间时间可能被系统暂停/节流，恢复时从当前进度继续即可
      if (frozenTime === null) startStamp = performance.now() - currentTime * 1000;
      running = true;
    } else {
      running = false;
    }
  });

  function frame() {
    requestAnimationFrame(frame);
    if (!running) return;

    if (frozenTime !== null) {
      currentTime = frozenTime;
      uniforms.uTime.value = currentTime;
    } else {
      currentTime = (performance.now() - startStamp) / 1000;
      uniforms.uTime.value = currentTime * motionScale;
    }
    renderer.render(scene, camera);

    if (!window.__silk.ready) {
      window.__silk.ready = true;
      // 首帧渲染完成后再淡出加载层
      requestAnimationFrame(function () {
        loadingEl.classList.add('hidden');
      });
    }
  }

  function start(mapImg, flowImg) {
    var mapTex = makeTexture(mapImg, true);
    var flowTex = makeTexture(flowImg, false);
    mapTex.needsUpdate = true;
    flowTex.needsUpdate = true;
    uniforms.uMap.value = mapTex;
    uniforms.uFlow.value = flowTex;

    onResize();
    frame();
  }

  if (!images.map || !images.flow) {
    showError('缺少壁纸纹理数据（assets/textures.js）。');
    return;
  }

  Promise.all([loadImage(images.map), loadImage(images.flow)]).then(function (arr) {
    start(arr[0], arr[1]);
  }).catch(function (err) {
    console.error(err);
    showError('壁纸纹理加载失败。');
  });

})();