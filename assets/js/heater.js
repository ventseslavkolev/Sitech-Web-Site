/* Sensor Network site: heater-controller page.
   1. Presence + temperature demo (plain DOM, no library).
   2. 3D aiming view: loosen the clamp ring, point the sensor head, tighten the ring.
      three.js and the model are loaded only when the view comes near the screen. */
(function () {
  'use strict';

  var reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var $ = function (id) { return document.getElementById(id); };
  var TX = document.documentElement.lang === 'bg' ? {
    heaterOn: 'Печката работи', heaterOff: 'Печката е изключена',
    present: 'Има човек в зоната на сензора', absent: 'В зоната няма никого',
    allowed: function (t, h) { return t + ', под прага от ' + h + ': отоплението е разрешено'; },
    blocked: function (t, h) { return t + ', не е под прага от ' + h + ': печката остава изключена'; },
    on: 'Включена', off: 'Изключена',
    dTimer: 'Работното място е празно. Тече закъснението при изключване (тук е съкратено).',
    dOn: 'Двете условия са изпълнени.',
    dWarm: 'В халето е достатъчно топло, затова присъствието не се отчита.',
    dEmpty: 'Достатъчно студено е, но на работното място няма никого.',
    canvas: '3D модел на контролера по присъствие. Завъртете го с влачене или със стрелките.',
    workplace: 'Работно място', seen: 'Работното място е в зоната', unseen: 'Работното място е извън зоната',
    moved: '<strong>Работното място е преместено.</strong> Главата на сензора още е фиксирана към старото място.',
    s1: '<strong>Стъпка 1.</strong> Развиване на предния пръстен.',
    s2: function (a) { return '<strong>Стъпка 2.</strong> Пръстенът е развит. Насочване на главата на сензора, наклон ' + a + '\u00b0.'; },
    s3: '<strong>Стъпка 3.</strong> Затягане на пръстена.',
    locked: function (a) { return '<strong>Фиксирано.</strong> Главата на сензора остава на ' + a + '\u00b0, а работното място е в зоната.'; },
    pause: 'Пауза', play: 'Пусни'
  } : {
    heaterOn: 'Heater on', heaterOff: 'Heater off',
    present: 'Someone is in the sensor\u2019s view', absent: 'No one in view',
    allowed: function (t, h) { return t + ', below the ' + h + ' threshold: heating allowed'; },
    blocked: function (t, h) { return t + ', not below the ' + h + ' threshold: heater stays off'; },
    on: 'On', off: 'Off',
    dTimer: 'Station empty. The switch-off delay is running (shortened here).',
    dOn: 'Both conditions hold.',
    dWarm: 'The hall is warm enough, so presence is ignored.',
    dEmpty: 'Cold enough, but nobody is at the station.',
    canvas: '3D model of the presence controller. Drag, or use the arrow keys, to turn it.',
    workplace: 'Workplace', seen: 'Workplace in view', unseen: 'Workplace out of view',
    moved: '<strong>The workplace has moved.</strong> The sensor head is still locked on the old place.',
    s1: '<strong>Step 1.</strong> Loosening the front ring.',
    s2: function (a) { return '<strong>Step 2.</strong> The ring is loose. Pointing the sensor head, tilt ' + a + '\u00b0.'; },
    s3: '<strong>Step 3.</strong> Tightening the ring.',
    locked: function (a) { return '<strong>Locked.</strong> The sensor head stays at ' + a + '\u00b0 with the workplace in view.'; },
    pause: 'Pause', play: 'Play'
  };

  /* ================================================================
     1. Presence + temperature demo
     ================================================================ */
  (function demo() {
    var scene = $('hc-scene');
    if (!scene) { return; }
    var svg = scene.querySelector('svg');
    var btnIn = $('hc-in'), btnOut = $('hc-out');
    var temp = $('hc-temp'), thr = $('hc-thr');
    var tempOut = $('hc-temp-out'), thrOut = $('hc-thr-out');
    var sPresence = $('hc-s-presence'), sTemp = $('hc-s-temp'), sHeater = $('hc-s-heater');
    var delayBox = $('hc-delay'), delayText = delayBox.querySelector('span');
    var fill = svg.querySelector('.thermo-fill'), mark = svg.querySelector('.thr-mark');
    var valText = svg.querySelector('.t-value'), thrText = svg.querySelector('.t-thr'), stateText = svg.querySelector('.heater-state');

    // Thermometer scale in the drawing: -5 \u00b0C at y = 336, 30 \u00b0C at y = 76.
    var Y0 = 336, PX = 260 / 35, T_MIN = -5, BULB = 352;
    var y = function (t) { return Y0 - (t - T_MIN) * PX; };
    var deg = function (t) { return (t < 0 ? '\u2212' + Math.abs(t) : String(t)) + '\u00a0\u00b0C'; };

    var DELAY_MS = 5000;                       // shortened for the demo; on the controller the delay is adjustable
    var st = { present: true, on: true, timer: 0 };

    function stopDelay() {
      if (st.timer) { clearTimeout(st.timer); st.timer = 0; }
      delayBox.classList.remove('is-running');
    }
    function render() {
      var t = Number(temp.value), h = Number(thr.value), enabled = t < h;
      tempOut.textContent = deg(t); thrOut.textContent = deg(h);
      valText.textContent = deg(t); thrText.textContent = deg(h);
      var top = y(t);
      fill.setAttribute('y', top.toFixed(1)); fill.setAttribute('height', (BULB - top).toFixed(1));
      mark.setAttribute('transform', 'translate(0 ' + (y(h) - y(15)).toFixed(1) + ')');

      btnIn.setAttribute('aria-pressed', st.present ? 'true' : 'false');
      btnOut.setAttribute('aria-pressed', st.present ? 'false' : 'true');
      scene.classList.toggle('is-present', st.present);
      scene.classList.toggle('is-on', st.on);
      stateText.textContent = st.on ? TX.heaterOn : TX.heaterOff;

      sPresence.textContent = st.present ? TX.present : TX.absent;
      sTemp.textContent = enabled
        ? TX.allowed(deg(t), deg(h))
        : TX.blocked(deg(t), deg(h));
      sHeater.innerHTML = '<span class="pill' + (st.on ? ' on' : '') + '">' + (st.on ? TX.on : TX.off) + '</span>';
      if (st.timer) { delayText.textContent = TX.dTimer; }
      else if (st.on) { delayText.textContent = TX.dOn; }
      else if (!enabled) { delayText.textContent = TX.dWarm; }
      else { delayText.textContent = TX.dEmpty; }
    }
    function update(cause) {
      var enabled = Number(temp.value) < Number(thr.value);
      if (!enabled) { stopDelay(); st.on = false; }
      else if (st.present) { stopDelay(); st.on = true; }
      else if (cause === 'left' && st.on) {
        stopDelay();
        void delayBox.offsetWidth;               // restart the bar animation
        delayBox.classList.add('is-running');
        st.timer = setTimeout(function () { st.timer = 0; st.on = false; delayBox.classList.remove('is-running'); render(); }, DELAY_MS);
      } else if (!st.timer) { st.on = false; }
      render();
    }
    delayBox.style.setProperty('--hc-delay', (DELAY_MS / 1000) + 's');
    btnIn.addEventListener('click', function () { if (!st.present) { st.present = true; update('arrived'); } });
    btnOut.addEventListener('click', function () { if (st.present) { st.present = false; update('left'); } });
    temp.addEventListener('input', function () { update('temp'); });
    thr.addEventListener('input', function () { update('thr'); });
    render();
  })();

  /* ================================================================
     2. 3D aiming view
     ================================================================ */
  var viewer = $('hc-viewer');
  if (!viewer) { return; }
  var stage = viewer.closest('.hc-stage') || viewer.parentNode;
  var started = false;

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src; s.async = true;
      s.onload = resolve;
      s.onerror = function () { reject(new Error('Could not load ' + src)); };
      document.head.appendChild(s);
    });
  }
  function fallback() { stage.classList.add('hc-viewer-static'); }
  function start() {
    if (started) { return; }
    started = true;
    var chain = window.THREE ? Promise.resolve() : loadScript(viewer.dataset.three);
    chain.then(function () { return window.SN_HEATER_MODEL ? null : loadScript(viewer.dataset.model); })
      .then(build)
      .catch(fallback);
  }
  if ('IntersectionObserver' in window) {
    var pre = new IntersectionObserver(function (entries) {
      if (entries.some(function (e) { return e.isIntersecting; })) { pre.disconnect(); start(); }
    }, { rootMargin: '900px 0px' });
    pre.observe(viewer);
  } else { start(); }

  function build() {
    var THREE = window.THREE, DATA = window.SN_HEATER_MODEL;
    if (!THREE || !DATA) { throw new Error('3D view not available'); }
    var M = DATA.meta, DEG = Math.PI / 180;

    var canvas = document.createElement('canvas');
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', TX.canvas);
    var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    /* ---------- geometry ---------- */
    function bytes(s) { var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) { u[i] = b.charCodeAt(i); } return u.buffer; }
    function geometry(name) {
      var p = DATA.parts[name], q = new Int16Array(bytes(p.p)), pos = new Float32Array(q.length);
      for (var i = 0; i < q.length; i += 3) {
        pos[i] = (q[i] + 32767) * M.scale + M.origin[0];
        pos[i + 1] = (q[i + 1] + 32767) * M.scale + M.origin[1];
        pos[i + 2] = (q[i + 2] + 32767) * M.scale + M.origin[2];
      }
      var g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(bytes(p.n)), 3, true));
      g.setIndex(new THREE.BufferAttribute(p.w === 2 ? new Uint16Array(bytes(p.i)) : new Uint32Array(bytes(p.i)), 1));
      return g;
    }
    function material(hex, opts) {
      var m = new THREE.MeshStandardMaterial(Object.assign({ color: hex, roughness: 0.62, metalness: 0.03 }, opts || {}));
      m.color.convertSRGBToLinear();
      return m;
    }
    function basic(hex, opts) {
      var m = new THREE.MeshBasicMaterial(Object.assign({ color: hex }, opts || {}));
      m.color.convertSRGBToLinear();
      return m;
    }
    // Enclosure in its real light grey; the clamp ring in graphite and the moving sensor head in brand yellow so the two stand apart.
    var COL = { body: 0xC9CBC6, lid: 0xAEB1AB, gland: 0xDADCD7, screw: 0x6F726D, socket: 0xBFC1BB, ring: 0x30322E, head: 0xE9C21A, lens: 0xF7F6EF, ink: 0x1F201C };

    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(30, 4 / 3, 10, 3000);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8f918a, 0.66));
    var key = new THREE.DirectionalLight(0xffffff, 0.74);
    key.position.set(-170, 250, 300);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -130; key.shadow.camera.right = 130; key.shadow.camera.top = 150; key.shadow.camera.bottom = -110;
    key.shadow.camera.near = 50; key.shadow.camera.far = 800;
    key.shadow.bias = -0.0006; key.shadow.normalBias = 0.6; key.shadow.radius = 3;
    scene.add(key);
    var fillLight = new THREE.DirectionalLight(0xffffff, 0.26); fillLight.position.set(240, 30, 200); scene.add(fillLight);
    var rim = new THREE.DirectionalLight(0xffffff, 0.2); rim.position.set(60, 180, -260); scene.add(rim);

    var root = new THREE.Group(); scene.add(root);
    function add(parent, name, mat, cast, receive) {
      var mesh = new THREE.Mesh(geometry(name), mat);
      mesh.castShadow = cast !== false; mesh.receiveShadow = receive !== false;
      parent.add(mesh);
      return mesh;
    }
    add(root, 'body', material(COL.body));
    add(root, 'lid', material(COL.lid));
    add(root, 'glands', material(COL.gland, { roughness: 0.5 }));
    add(root, 'lidscrews', material(COL.screw, { roughness: 0.4, metalness: 0.5 }), false);
    add(root, 'socket', material(COL.socket));
    var ringG = new THREE.Group(); root.add(ringG);
    var ringMat = material(COL.ring, { roughness: 0.55 });
    add(ringG, 'ring', ringMat);
    add(ringG, 'stops', material(COL.screw, { roughness: 0.4, metalness: 0.5 }), false);
    var ballG = new THREE.Group(); root.add(ballG);
    add(ballG, 'ball', material(COL.head, { roughness: 0.5 }));
    add(ballG, 'sensor', material(COL.lens, { roughness: 0.3 }), false, false);

    /* ---------- the sensor's view: a cone from the lens, limited by the tube around it ---------- */
    var HALF = Math.atan(M.tubeBoreR / (M.tubeTopZ - M.lensZ));       // lens sits 11 mm inside the 14.5 mm bore
    var CONE_L = 66, REACH = M.lensZ + CONE_L, SEG = 72, zoneParts = [];
    (function () {
      var R = CONE_L * Math.tan(HALF), pos = [0, 0, 0], idx = [], ringPts = [];
      for (var i = 0; i < SEG; i++) {
        var a = i / SEG * Math.PI * 2;
        pos.push(R * Math.cos(a), R * Math.sin(a), CONE_L);
        idx.push(0, 1 + i, 1 + (i + 1) % SEG);
        ringPts.push(new THREE.Vector3(R * Math.cos(a), R * Math.sin(a), CONE_L));
      }
      var g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
      g.setIndex(idx);
      var cone = new THREE.Mesh(g, basic(0xE9C21A, { transparent: true, opacity: 0.17, side: THREE.DoubleSide, depthWrite: false }));
      cone.position.z = M.lensZ; cone.renderOrder = 3; ballG.add(cone);
      var edge = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(ringPts), new THREE.LineBasicMaterial({ color: 0xC9A50A, transparent: true, opacity: 0.75 }));
      edge.material.color.convertSRGBToLinear();
      edge.position.z = M.lensZ; edge.renderOrder = 4; ballG.add(edge);
      var axisLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, M.tubeTopZ), new THREE.Vector3(0, 0, REACH)]),
        new THREE.LineDashedMaterial({ color: 0xC9A50A, dashSize: 4, gapSize: 3, transparent: true, opacity: 0.8 }));
      axisLine.material.color.convertSRGBToLinear();
      axisLine.computeLineDistances(); axisLine.renderOrder = 4; ballG.add(axisLine);
      zoneParts.push(cone, edge, axisLine);
    })();

    /* ---------- turn arrows around the ring ---------- */
    function turnArrows(ccw) {
      var g = new THREE.Group(), mat = basic(COL.ink, { transparent: true, opacity: 0, depthWrite: false });
      var R = 36.5, ARC = 62 * DEG;
      for (var k = 0; k < 2; k++) {
        var part = new THREE.Group();
        var arc = new THREE.Mesh(new THREE.TorusGeometry(R, 0.95, 8, 36, ARC), mat);
        part.add(arc);
        var head = new THREE.Mesh(new THREE.ConeGeometry(3.3, 8.5, 18), mat);
        var a = ccw ? ARC : 0;
        head.position.set(R * Math.cos(a), R * Math.sin(a), 0);
        head.rotation.z = ccw ? a : a + Math.PI;                    // cone points along +Y by default: tangent of the arc
        part.add(head);
        part.rotation.z = k * Math.PI + (ccw ? 20 : 98) * DEG;
        g.add(part);
      }
      g.position.z = M.ringTopZ - 1; g.renderOrder = 5; g.userData.mat = mat; g.visible = false;
      root.add(g);
      return g;
    }
    var arrowLoosen = turnArrows(true), arrowTighten = turnArrows(false);

    /* ---------- kinematics: ball joint with a peg in a slot, so the head tilts without turning ---------- */
    var PEG = new THREE.Vector3(0, M.pegR, M.pegZ);
    var EZ = new THREE.Vector3(0, 0, 1);
    var qTilt = new THREE.Quaternion(), qInv = new THREE.Quaternion(), qRoll = new THREE.Quaternion(), v1 = new THREE.Vector3(), ax = new THREE.Vector3();
    function dirOf(tilt, az) { var t = tilt * DEG, a = az * DEG; return new THREE.Vector3(Math.sin(t) * Math.cos(a), Math.sin(t) * Math.sin(a), Math.cos(t)); }
    function poseTo(d) {
      var tilt = Math.acos(Math.max(-1, Math.min(1, d.z)));
      var lim = M.tiltMax * DEG;
      if (tilt > lim) { tilt = lim; }
      var a = Math.atan2(d.y, d.x);
      ax.set(-Math.sin(a), Math.cos(a), 0);
      qTilt.setFromAxisAngle(ax, tilt);
      v1.copy(PEG).applyQuaternion(qInv.copy(qTilt).invert());
      var phi = Math.atan2(-v1.x, v1.y);
      if (phi > Math.PI / 2) { phi -= Math.PI; }
      if (phi < -Math.PI / 2) { phi += Math.PI; }
      qRoll.setFromAxisAngle(EZ, phi);
      ballG.quaternion.copy(qTilt).multiply(qRoll);
      return tilt / DEG;
    }
    function between(d0, d1, s) {                                   // rotate d0 towards d1; s may run a little past 1
      var axis = new THREE.Vector3().crossVectors(d0, d1), len = axis.length();
      if (len < 1e-6) { return d1.clone(); }
      var ang = Math.atan2(len, d0.dot(d1));
      return d0.clone().applyAxisAngle(axis.divideScalar(len), ang * s);
    }

    /* ---------- the sequence ---------- */
    var TARGETS = [dirOf(29, 198), dirOf(29, 288), dirOf(29, 112)];  // three workplaces, each outside the view from the one before
    var D = { move: 1.1, loosen: 2.4, aim: 3.9, lock: 2.4, hold: 2.4 };
    var T1 = D.move, T2 = T1 + D.loosen, T3 = T2 + D.aim, T4 = T3 + D.lock, CYCLE = T4 + D.hold, LOOP = CYCLE * TARGETS.length;
    var TURN = 0.75;                                                 // ring travel: three quarters of a turn, 2 mm pitch
    var ease = function (x) { return x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x); };
    function sequence(t) {
      t = ((t % LOOP) + LOOP) % LOOP;
      var n = TARGETS.length, k = Math.floor(t / CYCLE), u = t - k * CYCLE;
      var from = TARGETS[(k + n - 1) % n], to = TARGETS[k];
      var s = { step: 0, ring: 0, target: to, head: from, phase: 'hold' };
      if (u < T1) { s.target = between(from, to, ease(u / D.move)); s.phase = 'moved'; }
      else if (u < T2) { s.ring = ease((u - T1) / D.loosen); s.step = 1; s.phase = 'loosen'; }
      else if (u < T3) {
        var x = (u - T2) / D.aim;                                    // a hand overshoots slightly, then settles
        var f = x < 0.72 ? 1.05 * ease(x / 0.72) : 1.05 - 0.05 * ease((x - 0.72) / 0.28);
        s.ring = 1; s.head = between(from, to, f); s.step = 2; s.phase = 'aim';
      }
      else if (u < T4) { s.ring = 1 - ease((u - T3) / D.lock); s.head = to; s.step = 3; s.phase = 'lock'; }
      else { s.head = to; }
      return s;
    }

    /* ---------- camera ---------- */
    var cam = { az: 0.66, el: 0.2, dist: 430 };
    var look = new THREE.Vector3(-20, 0, 22);
    function placeCamera() {
      var aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
      var d = cam.dist * Math.max(1, 1.1 / aspect);          // a square or upright frame needs the camera a little further back
      camera.position.set(look.x + d * Math.cos(cam.el) * Math.sin(cam.az), look.y + d * Math.sin(cam.el), look.z + d * Math.cos(cam.el) * Math.cos(cam.az));
      camera.lookAt(look);
    }

    /* ---------- overlay: workplace marker, read-out, steps ---------- */
    var marker = document.createElement('div');
    marker.className = 'hc-target';
    marker.innerHTML = '<span class="dot"></span><span class="lbl">' + TX.workplace + '</span>';
    viewer.appendChild(marker);
    var readout = stage.querySelector('.hc-readout');
    var steps = Array.prototype.slice.call(document.querySelectorAll('.hc-steps li'));
    var shown = { step: -1, text: '', seen: null };
    var proj = new THREE.Vector3(), axisNow = new THREE.Vector3();

    function apply(t) {
      var s = sequence(t);
      ringG.rotation.z = s.ring * TURN * Math.PI * 2;                // right-hand thread: anticlockwise loosens
      ringG.position.z = s.ring * TURN * M.pitch;
      var tilt = poseTo(s.head);
      arrowLoosen.visible = s.phase === 'loosen'; arrowTighten.visible = s.phase === 'lock';
      if (arrowLoosen.visible) { var p = (t % CYCLE - T1) / D.loosen; arrowLoosen.userData.mat.opacity = Math.min(1, p * 5, (1 - p) * 5); arrowLoosen.rotation.z = p * 0.9; }
      if (arrowTighten.visible) { var p2 = (t % CYCLE - T3) / D.lock; arrowTighten.userData.mat.opacity = Math.min(1, p2 * 5, (1 - p2) * 5); arrowTighten.rotation.z = -p2 * 0.9; }

      axisNow.set(0, 0, 1).applyQuaternion(ballG.quaternion);
      var off = Math.acos(Math.max(-1, Math.min(1, axisNow.dot(s.target))));
      var seen = off < HALF * 0.9;
      proj.copy(s.target).multiplyScalar(REACH).project(camera);
      var x = (proj.x * 0.5 + 0.5) * canvas.clientWidth, y = (-proj.y * 0.5 + 0.5) * canvas.clientHeight;
      marker.style.transform = 'translate(' + x.toFixed(1) + 'px,' + (y - 13).toFixed(1) + 'px)';
      if (seen !== shown.seen) { shown.seen = seen; marker.classList.toggle('is-seen', seen); marker.querySelector('.lbl').textContent = seen ? TX.seen : TX.unseen; }

      if (s.step !== shown.step) {
        shown.step = s.step;
        steps.forEach(function (li, i) { var on = i + 1 === s.step; li.classList.toggle('is-active', on); if (on) { li.setAttribute('aria-current', 'step'); } else { li.removeAttribute('aria-current'); } });
      }
      var text;
      if (s.phase === 'moved') { text = TX.moved; }
      else if (s.phase === 'loosen') { text = TX.s1; }
      else if (s.phase === 'aim') { text = TX.s2(Math.round(tilt)); }
      else if (s.phase === 'lock') { text = TX.s3; }
      else { text = TX.locked(Math.round(tilt)); }
      if (text !== shown.text) { shown.text = text; readout.innerHTML = text; }
    }

    /* ---------- loop ---------- */
    var playing = !reduceMotion, onScreen = false, dragging = false, raf = 0, last = 0;
    var simT = T4 + 0.2;                                             // opens locked and aimed
    function frame(now) {
      raf = 0;
      var dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
      if (playing && onScreen && !document.hidden) { simT += dt; }
      placeCamera(); apply(simT);
      renderer.render(scene, camera);
      if ((playing && onScreen && !document.hidden) || dragging) { request(); }
    }
    function request() { if (!raf) { raf = requestAnimationFrame(function (now) { if (!last || now - last > 200) { last = now; } frame(now); }); } }
    function resize() {
      var w = viewer.clientWidth, h = viewer.clientHeight;
      if (!w || !h) { return; }
      renderer.setSize(w, h, false);
      camera.aspect = w / h; camera.updateProjectionMatrix();
      request();
    }

    /* ---------- interaction ---------- */
    var drag = null;
    canvas.addEventListener('pointerdown', function (e) {
      drag = { x: e.clientX, y: e.clientY, az: cam.az, el: cam.el, id: e.pointerId, moved: false };
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) { return; }
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved) {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) { return; }
        if (e.pointerType === 'touch' && Math.abs(dy) > Math.abs(dx)) { drag = null; return; }   // vertical swipe scrolls the page
        drag.moved = true; dragging = true; canvas.classList.add('is-dragging');
        try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* not capturable */ }
      }
      cam.az = drag.az - dx * 0.008;
      cam.el = Math.min(1.2, Math.max(-0.5, drag.el + dy * 0.006));
      request();
    });
    function endDrag() { drag = null; dragging = false; canvas.classList.remove('is-dragging'); }
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
    canvas.addEventListener('keydown', function (e) {
      var k = e.key, used = true;
      if (k === 'ArrowLeft') { cam.az -= 0.12; } else if (k === 'ArrowRight') { cam.az += 0.12; }
      else if (k === 'ArrowUp') { cam.el = Math.min(1.2, cam.el + 0.1); } else if (k === 'ArrowDown') { cam.el = Math.max(-0.5, cam.el - 0.1); }
      else { used = false; }
      if (used) { e.preventDefault(); request(); }
    });

    var btnPlay = stage.querySelector('[data-act="play"]'), btnInside = stage.querySelector('[data-act="inside"]');
    function setPlaying(on) { playing = on; btnPlay.textContent = on ? TX.pause : TX.play; request(); }
    btnPlay.textContent = playing ? TX.pause : TX.play;
    btnPlay.addEventListener('click', function () { setPlaying(!playing); });
    btnInside.addEventListener('click', function () {
      var on = btnInside.getAttribute('aria-pressed') !== 'true';
      btnInside.setAttribute('aria-pressed', on ? 'true' : 'false');
      ringMat.transparent = on; ringMat.opacity = on ? 0.24 : 1; ringMat.depthWrite = !on; ringMat.needsUpdate = true;
      request();
    });
    steps.forEach(function (li, i) {
      var b = li.querySelector('button');
      if (!b) { return; }
      b.addEventListener('click', function () {
        var base = Math.floor(simT / CYCLE) * CYCLE;
        simT = base + [T1, T2, T3][i] + 0.01;
        setPlaying(true);
      });
    });

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        onScreen = entries[entries.length - 1].isIntersecting;
        if (onScreen) { request(); }
      }, { threshold: 0.15 }).observe(viewer);
    } else { onScreen = true; }
    if ('ResizeObserver' in window) { new ResizeObserver(resize).observe(viewer); } else { window.addEventListener('resize', resize); }
    document.addEventListener('visibilitychange', function () { if (!document.hidden) { request(); } });

    viewer.insertBefore(canvas, viewer.firstChild);
    resize(); placeCamera(); apply(simT); renderer.render(scene, camera);
    viewer.classList.add('is-live');

    // hooks for still renders and checks
    window.snHeaterView = {
      seek: function (t) { simT = t; playing = false; btnPlay.textContent = TX.play; placeCamera(); apply(simT); renderer.render(scene, camera); },
      camera: function (az, el, dist, lx, ly, lz) { cam.az = az; cam.el = el; if (dist) { cam.dist = dist; } if (lx !== undefined) { look.set(lx, ly, lz); } placeCamera(); apply(simT); renderer.render(scene, camera); },
      times: { T1: T1, T2: T2, T3: T3, T4: T4, cycle: CYCLE, loop: LOOP },
      parts: { ring: ringG, head: ballG, root: root, scene: scene, renderer: renderer, cameraObj: camera },
      zone: function (on) { zoneParts.forEach(function (o) { o.visible = on; }); marker.style.visibility = on ? '' : 'hidden'; renderer.render(scene, camera); },
      draw: function () { renderer.render(scene, camera); }
    };
  }
})();
