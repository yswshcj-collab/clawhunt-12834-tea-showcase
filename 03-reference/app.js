// Canvas pseudo-3D product showcase: floating tea set on a star ring.
// All product, brand and copy are original and fictional. Zero dependencies.
(function () {
  "use strict";
  var G = window.TeaGeometry;
  var canvas = document.getElementById("stage");
  var ctx = canvas.getContext("2d");
  var info = document.getElementById("info");
  var state = {
    yaw: 0.6, pitch: 0.28, zoom: 1, explode: 0, explodeTarget: 0,
    glaze: 0, auto: true, dragging: false, lastX: 0, lastY: 0, moved: 0,
    selected: null, t: 0
  };

  function resize() {
    var r = canvas.getBoundingClientRect();
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(r.width * dpr);
    canvas.height = Math.round(r.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener("resize", resize);

  function view() {
    var r = canvas.getBoundingClientRect();
    // fitView shrinks/shifts the scene as it explodes so the raised lid
    // and every hotspot stay inside the canvas (desktop and 375px alike).
    return G.fitView(r.width, r.height, {
      yaw: state.yaw, pitch: state.pitch, zoom: state.zoom, explode: state.explode
    });
  }

  function ellipse(x, y, rx, ry, fill, stroke) {
    ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.stroke(); }
  }

  function drawCup(v, angle, glaze) {
    var p = G.project([Math.cos(angle) * 1.55, -0.72, Math.sin(angle) * 1.55], v);
    var s = p.scale * 0.16;
    ellipse(p.x, p.y + s * 0.55, s * 1.15, s * 0.32, "rgba(0,0,0,0.25)");
    ctx.beginPath();
    ctx.moveTo(p.x - s, p.y - s * 0.5);
    ctx.quadraticCurveTo(p.x - s * 0.85, p.y + s * 0.55, p.x, p.y + s * 0.6);
    ctx.quadraticCurveTo(p.x + s * 0.85, p.y + s * 0.55, p.x + s, p.y - s * 0.5);
    ctx.closePath();
    ctx.fillStyle = G.shade(glaze.body, G.lightFactor(state.yaw, angle)); ctx.fill();
    ellipse(p.x, p.y - s * 0.5, s, s * 0.28, glaze.light, glaze.dark);
    ellipse(p.x, p.y - s * 0.5, s * 0.78, s * 0.2, "#8a5a33");
    return p.depth;
  }

  function drawTeapot(v, glaze) {
    var e = state.explode;
    var bob = Math.sin(state.t * 1.4) * 0.035;
    var centre = G.project([0, bob, 0], v);
    var s = centre.scale;
    // soft shadow on the ring plane
    ellipse(centre.x, v.cy + s * 0.98, s * 0.95, s * 0.2, "rgba(0,0,0,0.35)");

    // Handle and spout are drawn from projected world points (the same
    // source as their hotspots), so at yaw=180deg both mirror to the
    // opposite side together with their hotspot dots. Whichever points
    // away from the viewer (depth < 0) is drawn behind the body.
    var sideAlpha = 0.45 + 0.55 * Math.abs(Math.cos(state.yaw));
    var hp = G.project(G.handleAnchor(bob), v);
    var sp = G.spoutShape(bob);
    var spoutPts = {
      baseTop: G.project(sp.baseTop, v), ctrlTop: G.project(sp.ctrlTop, v),
      tip: G.project(sp.tip, v), ctrlBottom: G.project(sp.ctrlBottom, v),
      baseBottom: G.project(sp.baseBottom, v)
    };
    function drawHandle() {
      var dir = hp.x >= centre.x ? 1 : -1;
      ctx.globalAlpha = sideAlpha;
      ctx.beginPath();
      ctx.ellipse(hp.x, hp.y, s * 0.34, s * 0.42, -0.25 * dir,
        dir > 0 ? Math.PI * 0.45 : Math.PI * 0.55,
        dir > 0 ? Math.PI * 1.25 : Math.PI * 1.75, dir > 0);
      ctx.strokeStyle = glaze.dark; ctx.lineWidth = Math.max(4, s * 0.09); ctx.lineCap = "round"; ctx.stroke();
      ctx.globalAlpha = 1;
    }
    function drawSpout() {
      ctx.globalAlpha = sideAlpha;
      ctx.beginPath();
      ctx.moveTo(spoutPts.baseTop.x, spoutPts.baseTop.y);
      ctx.quadraticCurveTo(spoutPts.ctrlTop.x, spoutPts.ctrlTop.y, spoutPts.tip.x, spoutPts.tip.y);
      ctx.quadraticCurveTo(spoutPts.ctrlBottom.x, spoutPts.ctrlBottom.y, spoutPts.baseBottom.x, spoutPts.baseBottom.y);
      ctx.closePath(); ctx.fillStyle = G.shade(glaze.body, 0.80); ctx.fill();
      ctx.strokeStyle = glaze.dark; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (hp.depth < 0) drawHandle();
    // The spout is always drawn over the body silhouette (as in the
    // original design) so it stays readable at three-quarter angles;
    // its outline still comes from projected world points, so it mirrors
    // with its hotspot at 180deg and foreshortens near 90/270deg.

    // body: lathe-like bezier silhouette with yaw-shifting gradient
    var grad = ctx.createLinearGradient(centre.x - s, centre.y, centre.x + s, centre.y);
    var shift = Math.sin(state.yaw) * 0.18;
    grad.addColorStop(Math.max(0, 0.05 + shift), glaze.dark);
    grad.addColorStop(Math.min(0.95, Math.max(0.1, 0.38 + shift)), glaze.light);
    grad.addColorStop(Math.min(1, 0.72 + shift), glaze.body);
    grad.addColorStop(1, glaze.dark);
    ctx.beginPath();
    ctx.moveTo(centre.x - s * 0.52, centre.y - s * 0.62);
    ctx.bezierCurveTo(centre.x - s * 1.02, centre.y - s * 0.3, centre.x - s * 0.98, centre.y + s * 0.55, centre.x - s * 0.55, centre.y + s * 0.82);
    ctx.quadraticCurveTo(centre.x, centre.y + s * 0.98, centre.x + s * 0.55, centre.y + s * 0.82);
    ctx.bezierCurveTo(centre.x + s * 0.98, centre.y + s * 0.55, centre.x + s * 1.02, centre.y - s * 0.3, centre.x + s * 0.52, centre.y - s * 0.62);
    ctx.quadraticCurveTo(centre.x, centre.y - s * 0.78, centre.x - s * 0.52, centre.y - s * 0.62);
    ctx.closePath(); ctx.fillStyle = grad; ctx.fill();
    // gold band + foot
    ellipse(centre.x, centre.y + s * 0.62, s * 0.82, s * 0.17, null, glaze.accent);
    ellipse(centre.x, centre.y + s * 0.86, s * 0.5, s * 0.11, glaze.dark);

    if (hp.depth >= 0) drawHandle();
    drawSpout();

    // filter layer (visible as it separates)
    if (e > 0.02) {
      var fp = G.project([0, 0.62 + G.layerOffset("filter", e) + bob, 0], v);
      ellipse(fp.x, fp.y, s * 0.5, s * 0.14, "#cfd6dd", "#7c8794");
      ctx.strokeStyle = "rgba(90,100,112,0.7)"; ctx.lineWidth = 1;
      for (var i = -3; i <= 3; i++) {
        ctx.beginPath();
        ctx.moveTo(fp.x + i * s * 0.13, fp.y - s * 0.1);
        ctx.lineTo(fp.x + i * s * 0.13, fp.y + s * 0.1); ctx.stroke();
      }
      label(fp.x + s * 0.62, fp.y, "滤网层", e);
    }

    // lid
    var lp = G.project([0, 0.92 + G.layerOffset("lid", e) + bob, 0], v);
    ctx.beginPath();
    ctx.moveTo(lp.x - s * 0.54, lp.y);
    ctx.quadraticCurveTo(lp.x, lp.y - s * 0.52, lp.x + s * 0.54, lp.y);
    ctx.quadraticCurveTo(lp.x, lp.y + s * 0.14, lp.x - s * 0.54, lp.y);
    ctx.closePath(); ctx.fillStyle = G.shade(glaze.body, 1.08); ctx.fill();
    ellipse(lp.x, lp.y - s * 0.34, s * 0.11, s * 0.11, glaze.accent, glaze.dark);
    if (e > 0.02) label(lp.x + s * 0.66, lp.y - s * 0.1, "壶盖", e);
    if (e > 0.02) label(centre.x + s * 1.05, centre.y + s * 0.35, "壶身", e);
  }

  function label(x, y, text, alpha) {
    ctx.globalAlpha = Math.min(1, alpha * 1.4);
    ctx.fillStyle = "#f3ead8"; ctx.font = "13px system-ui, sans-serif";
    ctx.fillText(text, x, y);
    ctx.globalAlpha = 1;
  }

  function draw() {
    var r = canvas.getBoundingClientRect();
    var v = view();
    var glaze = G.GLAZES[state.glaze];
    var bg = ctx.createRadialGradient(r.width / 2, r.height * 0.42, 40, r.width / 2, r.height / 2, Math.max(r.width, r.height) * 0.75);
    bg.addColorStop(0, "#2c3350"); bg.addColorStop(0.55, "#171b2e"); bg.addColorStop(1, "#0b0e1a");
    ctx.fillStyle = bg; ctx.fillRect(0, 0, r.width, r.height);

    // stars
    ctx.fillStyle = "rgba(255,244,214,0.8)";
    for (var i = 0; i < 70; i++) {
      var sx = (i * 173.3) % r.width, sy = (i * 97.7) % (r.height * 0.8);
      ctx.globalAlpha = 0.25 + 0.55 * Math.abs(Math.sin(state.t * 0.7 + i));
      ctx.fillRect(sx, sy, 1.6, 1.6);
    }
    ctx.globalAlpha = 1;

    // star ring pedestal (rotating dashes projected as ellipse)
    var ringC = G.project([0, -0.95, 0], v);
    ctx.save();
    ctx.translate(ringC.x, ringC.y);
    ctx.scale(1, 0.30 + state.pitch * 0.18);
    ctx.beginPath(); ctx.arc(0, 0, ringC.scale * 1.62, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(201,164,92,0.85)"; ctx.lineWidth = 3;
    ctx.setLineDash([14, 10]); ctx.lineDashOffset = -state.t * 26; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, ringC.scale * 1.38, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(201,164,92,0.35)"; ctx.lineWidth = 1.5;
    ctx.setLineDash([]); ctx.stroke();
    ctx.restore();

    // cups sorted by depth around the teapot
    var cups = [0.4, 2.5, 4.6].map(function (a) {
      var ang = a + state.yaw * 0; // cups fixed in world, view rotates
      return { ang: ang, depth: G.project([Math.cos(ang) * 1.55, -0.72, Math.sin(ang) * 1.55], v).depth };
    }).sort(function (a, b) { return a.depth - b.depth; });
    var back = cups.filter(function (c) { return c.depth < 0; });
    var front = cups.filter(function (c) { return c.depth >= 0; });
    back.forEach(function (c) { drawCup(v, c.ang, glaze); });
    drawTeapot(v, glaze);
    front.forEach(function (c) { drawCup(v, c.ang, glaze); });

    // hotspots
    state.hotspotPts = G.HOTSPOTS.map(function (h) { return G.hotspotScreen(h, v, state.explode); });
    state.hotspotPts.forEach(function (p, idx) {
      var pulse = 5 + Math.sin(state.t * 3 + idx) * 1.6;
      ctx.beginPath(); ctx.arc(p.x, p.y, pulse + 5, 0, Math.PI * 2);
      ctx.fillStyle = state.selected === idx ? "rgba(240,212,138,0.45)" : "rgba(240,212,138,0.22)"; ctx.fill();
      ctx.beginPath(); ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = "#f0d48a"; ctx.fill();
      ctx.strokeStyle = "#6e5620"; ctx.lineWidth = 1; ctx.stroke();
    });
  }

  function frame(ts) {
    state.t = ts / 1000;
    if (state.auto && !state.dragging) state.yaw += 0.0035;
    state.explode += (state.explodeTarget - state.explode) * 0.12;
    if (Math.abs(state.explodeTarget - state.explode) < 0.001) state.explode = state.explodeTarget;
    var slider = document.getElementById("explode");
    if (document.activeElement !== slider) slider.value = String(Math.round(state.explode * 100));
    draw();
    requestAnimationFrame(frame);
  }

  function pos(ev) {
    var r = canvas.getBoundingClientRect();
    var t = ev.touches ? ev.touches[0] : ev;
    return { x: t.clientX - r.left, y: t.clientY - r.top };
  }
  canvas.addEventListener("pointerdown", function (ev) {
    state.dragging = true; state.moved = 0;
    var p = pos(ev); state.lastX = p.x; state.lastY = p.y;
    canvas.setPointerCapture(ev.pointerId);
  });
  canvas.addEventListener("pointermove", function (ev) {
    if (!state.dragging) return;
    var p = pos(ev);
    var dx = p.x - state.lastX, dy = p.y - state.lastY;
    state.moved += Math.abs(dx) + Math.abs(dy);
    state.yaw += dx * 0.01;
    state.pitch = G.clampPitch(state.pitch + dy * 0.006);
    state.lastX = p.x; state.lastY = p.y;
  });
  canvas.addEventListener("pointerup", function (ev) {
    state.dragging = false;
    if (state.moved < 6 && state.hotspotPts) {
      var p = pos(ev);
      var hit = G.pickHotspot(state.hotspotPts, p.x, p.y, 26);
      if (hit) selectHotspot(hit.index);
    }
  });
  canvas.addEventListener("wheel", function (ev) {
    ev.preventDefault();
    state.zoom = G.clampZoom(state.zoom * (ev.deltaY < 0 ? 1.08 : 0.93));
  }, { passive: false });

  function selectHotspot(i) {
    state.selected = i;
    info.innerHTML = "<strong>" + G.HOTSPOTS[i].label + "</strong><p>" + G.HOTSPOTS[i].text + "</p>";
    document.querySelectorAll("[data-hotspot]").forEach(function (b) {
      b.classList.toggle("active", Number(b.dataset.hotspot) === i);
    });
  }

  document.querySelectorAll("[data-glaze]").forEach(function (b) {
    b.addEventListener("click", function () {
      state.glaze = Number(b.dataset.glaze);
      document.querySelectorAll("[data-glaze]").forEach(function (x) { x.classList.toggle("active", x === b); });
      document.getElementById("glaze-name").textContent = G.GLAZES[state.glaze].name;
    });
  });
  document.querySelectorAll("[data-hotspot]").forEach(function (b) {
    b.addEventListener("click", function () { selectHotspot(Number(b.dataset.hotspot)); });
  });
  document.getElementById("explode").addEventListener("input", function (ev) {
    state.explodeTarget = G.clampExplode(Number(ev.target.value) / 100);
  });
  document.getElementById("explode-btn").addEventListener("click", function () {
    state.explodeTarget = state.explodeTarget > 0.5 ? 0 : 1;
  });
  document.getElementById("auto-btn").addEventListener("click", function (ev) {
    state.auto = !state.auto;
    ev.currentTarget.textContent = state.auto ? "暂停旋转" : "自动旋转";
    ev.currentTarget.classList.toggle("active", state.auto);
  });
  document.getElementById("reset-btn").addEventListener("click", function () {
    state.yaw = 0.6; state.pitch = 0.28; state.zoom = 1; state.explodeTarget = 0;
  });

  resize();
  selectHotspot(4);
  requestAnimationFrame(frame);
})();
