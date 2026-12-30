/* SeqStudio — hero DNA scene.
 * Original procedural work built on Three.js r149 (MIT, vendored locally).
 * The scene is decorative atmosphere only; every analysis feature remains
 * in the plain-JavaScript application modules.
 */
(function () {
  'use strict';

  var hero = document.querySelector('.hero');
  var canvas = document.getElementById('dna-canvas');
  if (!hero || !canvas) return;

  var motionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var query = new URLSearchParams(window.location.search);
  var requested = query.get('dna');
  var forceWebGL = requested === 'webgl';

  function showStatic(reason) {
    hero.classList.remove('has-webgl');
    hero.classList.add('is-fallback');
    hero.dataset.renderMode = 'static';
    hero.dataset.renderState = 'static';
    if (reason) hero.dataset.fallbackReason = reason;
  }

  // The renderer is an optional layer. It can be forced off for review, and
  // the poster remains the no-JavaScript fallback via CSS.
  if (requested === 'static') {
    showStatic('requested');
    return;
  }

  function lowPowerHint() {
    try {
      var mem = navigator.deviceMemory;
      var cores = navigator.hardwareConcurrency;
      var saveData = navigator.connection && navigator.connection.saveData;
      var reducedData = window.matchMedia && window.matchMedia('(prefers-reduced-data: reduce)').matches;
      return (typeof mem === 'number' && mem <= 2) || (typeof cores === 'number' && cores <= 2) || !!saveData || !!reducedData;
    } catch (err) {
      return false;
    }
  }
  if (!forceWebGL && lowPowerHint()) {
    showStatic('low-power');
    return;
  }

  function init() {
    if (!window.THREE) return fallback('unsupported');

    // Create the context before handing it to Three.js: its renderer logs
    // console errors when WebGL is disabled even though we catch the throw.
    // Reuse the same context so the availability probe costs no extra GPU context.
    var renderContext = null;
    try {
      var contextAttrs = { alpha: true, antialias: true, powerPreference: 'high-performance' };
      renderContext = canvas.getContext('webgl2', contextAttrs) || canvas.getContext('webgl', contextAttrs);
      if (!renderContext) return fallback('no-webgl');
    } catch (err) {
      return fallback('no-webgl');
    }

    var renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas: canvas,
        context: renderContext,
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance'
      });
    } catch (err) {
      return fallback('no-webgl');
    }

    renderer.setClearColor(0x000000, 0);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(26, 1, 0.1, 100);
    var cameraZ = 31.0;
    var baseCameraY = 0.20;
    camera.position.set(0, baseCameraY, cameraZ);
    camera.lookAt(0, -0.15, 0);

    var root = new THREE.Group();
    root.rotation.set(-0.10, 0.28, -0.23);
    scene.add(root);

    /* Geometry: right-handed B-form proportion, 10.4 base pairs per turn. */
    var TURNS = 3.2;
    var HEIGHT = 12.2;
    var RADIUS = 1.8;
    var SEGMENTS = 360;
    var TUBE_RADIUS = 0.195;
    var RUNG_COUNT = 33;

    function helixPoint(t, shift) {
      var a = t * TURNS * Math.PI * 2 + shift;
      var taper = 0.86 + 0.14 * Math.pow(Math.sin(Math.PI * t), 0.45);
      var r = RADIUS * taper;
      // Right-handed helix: counter-clockwise turn while advancing +y.
      return new THREE.Vector3(r * Math.cos(a), (t - 0.5) * HEIGHT, -r * Math.sin(a));
    }

    /* Studio environment: soft, low-intensity panels with selective cool and
       warm highlights. Broad reflections keep the glass from turning white. */
    function studioEnvironment() {
      var c = document.createElement('canvas');
      c.width = 1024;
      c.height = 512;
      var x = c.getContext('2d');
      var g = x.createLinearGradient(0, 0, 0, 512);
      g.addColorStop(0, '#081421');
      g.addColorStop(0.38, '#040910');
      g.addColorStop(0.75, '#020408');
      g.addColorStop(1, '#000000');
      x.fillStyle = g;
      x.fillRect(0, 0, 1024, 512);

      var boxes = [
        [70, 90, 150, 270, '#c9dff0', 0.78],
        [292, 110, 192, 220, '#eef5fb', 0.66],
        [548, 60, 72, 255, '#dceaf5', 0.68],
        [715, 140, 125, 215, '#8cb5da', 0.38],
        [902, 120, 64, 220, '#e7d5bf', 0.32],
        [400, 390, 330, 70, '#2e4d65', 0.20]
      ];
      x.save();
      x.filter = 'blur(32px)';
      boxes.forEach(function (b) {
        x.globalAlpha = b[5];
        x.fillStyle = b[4];
        x.fillRect(b[0], b[1], b[2], b[3]);
      });
      x.restore();

      var tex = new THREE.CanvasTexture(c);
      tex.mapping = THREE.EquirectangularReflectionMapping;
      tex.encoding = THREE.sRGBEncoding;
      var pmrem = new THREE.PMREMGenerator(renderer);
      pmrem.compileEquirectangularShader();
      var env = pmrem.fromEquirectangular(tex).texture;
      tex.dispose();
      pmrem.dispose();
      scene.environment = env;
    }
    studioEnvironment();

    var key = new THREE.DirectionalLight(0xdcefff, 1.4);
    key.position.set(4, 8, 9);
    scene.add(key);
    var fill = new THREE.DirectionalLight(0x6faeff, 0.42);
    fill.position.set(-7, -2, 5);
    scene.add(fill);
    var rim = new THREE.DirectionalLight(0xffd8b0, 0.55);
    rim.position.set(6, 5, -5);
    scene.add(rim);
    // Two moderate point lights add fine, readable glints without clipping.
    var glint = new THREE.PointLight(0xe8f5ff, 4.4, 32, 2);
    glint.position.set(3.5, 7, 8);
    scene.add(glint);
    var cool = new THREE.PointLight(0x4d98ff, 2.4, 28, 2);
    cool.position.set(-6.5, -1, 5.5);
    scene.add(cool);

    function glassMaterial(spec) {
      return new THREE.MeshPhysicalMaterial({
        color: spec.color,
        metalness: 0,
        roughness: spec.roughness,
        transmission: spec.transmission,
        thickness: spec.thickness,
        ior: spec.ior,
        clearcoat: spec.clearcoat,
        clearcoatRoughness: spec.clearcoatRoughness,
        envMapIntensity: spec.envMapIntensity,
        attenuationColor: new THREE.Color(spec.attenuationColor),
        attenuationDistance: spec.attenuationDistance
      });
    }

    var glassA = glassMaterial({
      color: 0xd3e8f5, transmission: 0.975, roughness: 0.075, thickness: 0.78, ior: 1.45,
      clearcoat: 0.28, clearcoatRoughness: 0.3, envMapIntensity: 1.85,
      attenuationColor: 0x6db1e2, attenuationDistance: 5.0
    });
    var glassB = glassMaterial({
      color: 0xe1ddf8, transmission: 0.965, roughness: 0.08, thickness: 0.74, ior: 1.42,
      clearcoat: 0.26, clearcoatRoughness: 0.3, envMapIntensity: 1.8,
      attenuationColor: 0x9e9ae0, attenuationDistance: 5.3
    });

    var phase = [0, Math.PI];
    for (var s = 0; s < 2; s++) {
      var pts = [];
      for (var i = 0; i <= SEGMENTS; i++) pts.push(helixPoint(i / SEGMENTS, phase[s]));
      var curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
      var tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 460, TUBE_RADIUS, 20, false), s === 0 ? glassA : glassB);
      tube.frustumCulled = false;
      root.add(tube);
      [pts[0], pts[pts.length - 1]].forEach(function (p) {
        var cap = new THREE.Mesh(new THREE.SphereGeometry(TUBE_RADIUS, 22, 14), s === 0 ? glassA : glassB);
        cap.position.copy(p);
        root.add(cap);
      });
    }

    /* Matte, hue-coded base pairs contrast with the transmissive backbones. */
    var rungGeometry = new THREE.CylinderGeometry(0.054, 0.054, 1, 8, 1, false);
    function rungMaterial(color) {
      return new THREE.MeshBasicMaterial({ color: color, toneMapped: false });
    }
    var rungMaterials = {
      A: rungMaterial(0x56b5e8),
      T: rungMaterial(0x9f8fe0),
      G: rungMaterial(0x62d0af),
      C: rungMaterial(0xdca86c)
    };
    var rungColours = { A: [], T: [], G: [], C: [] };
    var rng = (function () {
      var seed = 20261223;
      return function () {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };
    })();
    var palette = ['A', 'T', 'G', 'C'];
    var tmp = new THREE.Object3D();
    var up = new THREE.Vector3(0, 1, 0);
    for (var k = 0; k < RUNG_COUNT; k++) {
      var tt = (k + 0.52) / (RUNG_COUNT + 0.04);
      var a = helixPoint(tt, 0);
      var b = helixPoint(tt, Math.PI);
      var c = new THREE.Vector3(0, a.y, 0);
      var pair = [[a, c], [c, b]];
      for (var side = 0; side < 2; side++) {
        var p1 = pair[side][0];
        var p2 = pair[side][1];
        var mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
        var dir = new THREE.Vector3().subVectors(p2, p1);
        var length = dir.length() * 0.91;
        dir.normalize();
        tmp.position.copy(mid);
        tmp.quaternion.setFromUnitVectors(up, dir);
        tmp.scale.set(1, length, 1);
        tmp.updateMatrix();
        var first = palette[Math.floor(rng() * palette.length)];
        var base = side === 0 ? first : ({ A: 'T', T: 'A', G: 'C', C: 'G' }[first]);
        rungColours[base].push(tmp.matrix.clone());
      }
    }
    palette.forEach(function (key) {
      var list = rungColours[key];
      var mesh = new THREE.InstancedMesh(rungGeometry, rungMaterials[key], list.length);
      list.forEach(function (m, i) { mesh.setMatrixAt(i, m); });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.frustumCulled = false;
      root.add(mesh);
    });

    /* Low-key spatial dust and a broad, soft studio haze (no neon halo). */
    var dust = (function () {
      var count = 96;
      var pos = new Float32Array(count * 3);
      for (var i = 0; i < count; i++) {
        pos[i * 3] = (rng() - 0.5) * 19;
        pos[i * 3 + 1] = (rng() - 0.5) * 15;
        pos[i * 3 + 2] = -9 + rng() * 10;
      }
      var geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      var dot = document.createElement('canvas'); dot.width = 64; dot.height = 64;
      var dctx = dot.getContext('2d');
      var gr = dctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(225,244,255,.8)'); gr.addColorStop(0.3, 'rgba(153,213,255,.25)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      dctx.fillStyle = gr; dctx.fillRect(0, 0, 64, 64);
      var mat = new THREE.PointsMaterial({
        map: new THREE.CanvasTexture(dot), color: 0xc6e8ff, size: 0.15, transparent: true, opacity: 0.28,
        depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true
      });
      var points = new THREE.Points(geo, mat);
      scene.add(points);
      return points;
    })();

    var aura = (function () {
      var c = document.createElement('canvas'); c.width = 256; c.height = 256;
      var x = c.getContext('2d');
      var gr = x.createRadialGradient(128, 128, 0, 128, 128, 128);
      gr.addColorStop(0, 'rgba(83,140,211,.15)');
      gr.addColorStop(0.44, 'rgba(40,83,140,.065)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = gr; x.fillRect(0, 0, 256, 256);
      var sprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending,
        depthWrite: false, transparent: true, opacity: 0.6
      }));
      sprite.scale.set(15.5, 18.5, 1);
      sprite.position.set(0.3, -0.1, -4.5);
      scene.add(sprite);
      return sprite;
    })();

    /* Responsive canvas, gentle parallax, scroll-driven depth and pause logic. */
    var pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    var scrollProgress = 0;
    var scrollTarget = 0;
    var active = true;
    var clock = 0;
    var previous = performance.now();
    var lastWidth = 0;
    var lastHeight = 0;

    function pointerMove(e) {
      var r = hero.getBoundingClientRect();
      pointer.tx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
      pointer.ty = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
    }
    hero.addEventListener('pointermove', pointerMove, { passive: true });
    hero.addEventListener('pointerleave', function () { pointer.tx = 0; pointer.ty = 0; }, { passive: true });

    function readScroll(immediate) {
      var height = hero.offsetHeight - window.innerHeight;
      var p = height > 0 ? Math.max(0, Math.min(1, -hero.getBoundingClientRect().top / height)) : 0;
      scrollTarget = p;
      if (immediate) scrollProgress = p;
    }
    window.addEventListener('scroll', function () { readScroll(false); }, { passive: true });
    window.addEventListener('resize', function () { readScroll(false); }, { passive: true });

    function resize() {
      var host = canvas.parentElement || hero;
      var w = Math.max(1, host.clientWidth);
      var h = Math.max(1, host.clientHeight);
      if (w === lastWidth && h === lastHeight) return;
      lastWidth = w; lastHeight = h;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, window.innerWidth < 760 ? 1.4 : 1.75));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderFrame(performance.now());
    }
    if (window.ResizeObserver) new ResizeObserver(resize).observe(canvas.parentElement || hero);
    else window.addEventListener('resize', resize);

    var frameRequest = 0;
    var qualityChecked = forceWebGL;
    var sampleTime = 0;
    var sampleFrames = 0;

    function reduced() { return !!(motionQuery && motionQuery.matches); }

    function onIntersect(entries) {
      active = entries[0] && entries[0].isIntersecting;
      if (active && !reduced()) startLoop(); else stopLoop();
    }
    if (window.IntersectionObserver) new IntersectionObserver(onIntersect, { threshold: 0.01 }).observe(hero);

    function stopLoop() {
      if (frameRequest) {
        window.cancelAnimationFrame(frameRequest);
        frameRequest = 0;
      }
      hero.dataset.renderState = reduced() ? 'reduced-static' : 'paused';
    }

    function startLoop() {
      if (frameRequest || !active || document.hidden || reduced()) return;
      previous = performance.now();
      frameRequest = window.requestAnimationFrame(loop);
    }

    function loop(now) {
      frameRequest = 0;
      if (!active || document.hidden || reduced()) return;
      var rawMs = Math.max(1, now - previous);
      previous = now;

      // If the first ~2 seconds of active rendering run below 24 fps, hand
      // the hero over to the same high-quality still used for WebGL fallback.
      if (!qualityChecked) {
        sampleTime += rawMs;
        sampleFrames++;
        if (sampleTime > 1800 && sampleFrames >= 20) {
          var measured = sampleFrames * 1000 / sampleTime;
          hero.dataset.measuredFps = measured.toFixed(1);
          if (measured < 24) { fallback('low-fps'); return; }
          qualityChecked = true;
        }
      }

      var dt = Math.min(0.05, rawMs / 1000);
      clock += dt;
      var pointerEase = 1 - Math.exp(-dt * 4.2);
      var scrollEase = 1 - Math.exp(-dt * 5.5);
      pointer.x += (pointer.tx - pointer.x) * pointerEase;
      pointer.y += (pointer.ty - pointer.y) * pointerEase;
      scrollProgress += (scrollTarget - scrollProgress) * scrollEase;
      renderFrame(now);
      hero.dataset.renderState = 'running';
      frameRequest = window.requestAnimationFrame(loop);
    }

    function renderFrame(now) {
      var still = reduced();
      var motionTime = still ? 0 : clock * 0.08;
      var px = still ? 0 : pointer.x;
      var py = still ? 0 : pointer.y;
      var sp = still ? 0 : scrollProgress;
      var living = still ? 0 : 1;
      root.rotation.y = 0.28 + motionTime + sp * 0.72 + px * 0.16;
      root.rotation.x = -0.10 + py * 0.055 + sp * 0.055 + Math.sin(clock * 0.19) * 0.006 * living;
      root.rotation.z = -0.23 + px * 0.012 - sp * 0.15;
      root.position.y = -0.18 - sp * 0.70 + Math.sin(clock * 0.22) * 0.035 * living;
      root.scale.setScalar(1 - sp * 0.045);
      camera.position.x = px * 0.22;
      camera.position.y = baseCameraY - py * 0.16 - sp * 0.26;
      camera.position.z = cameraZ + sp * 3.9;
      camera.lookAt(0, -0.15 - sp * 0.30, 0);
      dust.rotation.y = motionTime * 0.26;
      dust.material.opacity = still ? 0.24 : 0.24 + 0.05 * Math.sin(clock * 0.45);
      aura.material.opacity = still ? 0.6 : 0.6 - sp * 0.18;
      renderer.render(scene, camera);
    }

    function fallback(reason) {
      if (hero.classList.contains('is-fallback')) return;
      stopLoop();
      showStatic(reason);
      try { renderer.dispose(); } catch (err) { /* the still fallback remains */ }
    }

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) stopLoop(); else startLoop();
    });

    readScroll(true);
    resize();
    hero.classList.add('has-webgl');
    hero.dataset.renderMode = 'webgl';
    if (reduced()) {
      stopLoop();
      renderFrame(performance.now());
    } else {
      startLoop();
    }

    if (motionQuery && motionQuery.addEventListener) {
      motionQuery.addEventListener('change', function () {
        if (reduced()) {
          stopLoop();
          renderFrame(performance.now());
        } else {
          startLoop();
        }
      });
    }

    window.addEventListener('pageshow', function () { readScroll(true); resize(); });
    canvas.addEventListener('webglcontextlost', function (event) {
      event.preventDefault();
      fallback('context-lost');
    }, false);

    // Used by the local asset/audit tooling to export a deterministic still.
    window.SeqStudioHero = {
      captureStill: function () {
        renderer.render(scene, camera);
        return canvas.toDataURL('image/png');
      }
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
