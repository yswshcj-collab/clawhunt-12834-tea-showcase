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
    selected: null, t: 0, labels: [],
    stillFrames: 0, lastViewKey: "", hotspotFade: 1
  };
  var tracker = G.createPointerTracker();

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
    var p = G.project([Math.cos(angle) * G.CUP.radius, G.CUP.y, Math.sin(angle) * G.CUP.radius], v);
    var s = p.scale * G.CUP.size;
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

  function drawTeapot(v, glaze, bob) {
    var e = state.explode;
    var centre = G.project([0, bob, 0], v);
    var s = centre.scale;
    // soft shadow on the ring plane
    ellipse(centre.x, v.cy + s * 0.98, s * 0.95, s * 0.2, "rgba(0,0,0,0.35)");

    // Handle and spout are drawn from projected world points (the same
    // source as their hotspots), so at yaw=180deg both mirror to the
    // opposite side together with their hotspot dots. Whichever points
    // away from the viewer (depth < 0) is drawn behind the body.
    // Opacity fades to 0 at the exact side profile; whichever of
    // spout/handle points away from the viewer is drawn behind the body
    // so it never shows through the silhouette.
    var alpha = G.sideAlpha(state.yaw);
    var hp = G.project(G.handleAnchor(bob), v);
    var sp = G.spoutShape(bob);
    var spoutPts = {
      baseTop: G.project(sp.baseTop, v), ctrlTop: G.project(sp.ctrlTop, v),
      tip: G.project(sp.tip, v), ctrlBottom: G.project(sp.ctrlBottom, v),
      baseBottom: G.project(sp.baseBottom, v)
    };
    var handlePts = G.handleShape(bob).map(function (pt) { return G.project(pt, v); });
    function drawHandle() {
      if (alpha <= 0.01) return;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      handlePts.forEach(function (p, i) { i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y); });
      ctx.strokeStyle = glaze.dark; ctx.lineWidth = Math.max(4, s * 0.09); ctx.lineCap = "round"; ctx.stroke();
      ctx.globalAlpha = 1;
    }
    function drawSpout() {
      if (alpha <= 0.01) return;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.moveTo(spoutPts.baseTop.x, spoutPts.baseTop.y);
      ctx.quadraticCurveTo(spoutPts.ctrlTop.x, spoutPts.ctrlTop.y, spoutPts.tip.x, spoutPts.tip.y);
      ctx.quadraticCurveTo(spoutPts.ctrlBottom.x, spoutPts.ctrlBottom.y, spoutPts.baseBottom.x, spoutPts.baseBottom.y);
      ctx.closePath(); ctx.fillStyle = G.shade(glaze.body, 0.80); ctx.fill();
      ctx.strokeStyle = glaze.dark; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.globalAlpha = 1;
    }
    var handleBehind = G.sideDepth(G.handleAnchor(bob), state.yaw) < 0;
    var spoutBehind = G.sideDepth(sp.tip, state.yaw) < 0;
    if (handleBehind) drawHandle();
    if (spoutBehind) drawSpout();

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

    if (!handleBehind) drawHandle();
    if (!spoutBehind) drawSpout();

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
      state.labels.push({ x: fp.x + s * 0.62, y: fp.y, text: "滤网层", alpha: e });
    }

    // lid
    var lp = G.project([0, 0.92 + G.layerOffset("lid", e) + bob, 0], v);
    ctx.beginPath();
    ctx.moveTo(lp.x - s * 0.54, lp.y);
    ctx.quadraticCurveTo(lp.x, lp.y - s * 0.52, lp.x + s * 0.54, lp.y);
    ctx.quadraticCurveTo(lp.x, lp.y + s * 0.14, lp.x - s * 0.54, lp.y);
    ctx.closePath(); ctx.fillStyle = G.shade(glaze.body, 1.08); ctx.fill();
    ellipse(lp.x, lp.y - s * 0.34, s * 0.11, s * 0.11, glaze.accent, glaze.dark);
    if (e > 0.02) state.labels.push({ x: lp.x + s * 0.66, y: lp.y - s * 0.1, text: "壶盖", alpha: e });
    if (e > 0.02) state.labels.push({ x: centre.x + s * 1.05, y: centre.y + s * 0.35, text: "壶身", alpha: e });
  }

  // Labels are drawn last (after cups and hotspots) with a dark backing,
  // clamped inside the canvas and shifted so the box never covers a
  // hotspot centre.
  function drawLabels(width, height) {
    ctx.font = "13px system-ui, sans-serif";
    state.labels.forEach(function (lb) {
      var tw = ctx.measureText(lb.text).width;
      var pos = G.clampLabel(lb.x, lb.y, tw, width, height);
      var box = G.avoidLabelBox(
        { x: pos.x - 4, y: pos.y - 13, w: tw + 8, h: 18 },
        state.hotspotPts || [], width, height);
      ctx.globalAlpha = Math.min(1, lb.alpha * 1.4);
      ctx.fillStyle = "rgba(10,12,20,0.72)";
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(box.x, box.y, box.w, box.h, 4);
      else ctx.rect(box.x, box.y, box.w, box.h);
      ctx.fill();
      ctx.fillStyle = "#f3ead8";
      ctx.fillText(lb.text, box.x + 4, box.y + 13);
      ctx.globalAlpha = 1;
    });
    state.labels = [];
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
    var ringC = G.project([0, G.RING.y, 0], v);
    ctx.save();
    ctx.translate(ringC.x, ringC.y);
    ctx.scale(1, G.ringSquash(state.pitch));
    ctx.beginPath(); ctx.arc(0, 0, ringC.scale * G.RING.radius, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(201,164,92,0.85)"; ctx.lineWidth = 3;
    ctx.setLineDash([14, 10]); ctx.lineDashOffset = -state.t * 26; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, ringC.scale * G.RING.innerRadius, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(201,164,92,0.35)"; ctx.lineWidth = 1.5;
    ctx.setLineDash([]); ctx.stroke();
    ctx.restore();

    var bob = Math.sin(state.t * 1.4) * G.BOB_AMP;
    // cups sorted by depth around the teapot
    var cups = G.CUP.angles.map(function (ang) {
      return { ang: ang, depth: G.project([Math.cos(ang) * G.CUP.radius, G.CUP.y, Math.sin(ang) * G.CUP.radius], v).depth };
    }).sort(function (a, b) { return a.depth - b.depth; });
    var back = cups.filter(function (c) { return c.depth < 0; });
    var front = cups.filter(function (c) { return c.depth >= 0; });
    back.forEach(function (c) { drawCup(v, c.ang, glaze); });
    drawTeapot(v, glaze, bob);
    front.forEach(function (c) { drawCup(v, c.ang, glaze); });

    // hotspots: same bob as the drawn parts; overlapping dots are
    // decluttered apart with leader lines back to their true anchors.
    var rawPts = G.HOTSPOTS.map(function (h) { return G.hotspotScreen(h, v, state.explode, bob); });
    // Count frames with an unchanged view (bob excluded) so geometry
    // can restore a stranded hotspot layout after ~100 still frames.
    var viewKey = [state.yaw, state.pitch, state.zoom, state.explode].join(",");
    state.stillFrames = viewKey === state.lastViewKey ? state.stillFrames + 1 : 0;
    state.lastViewKey = viewKey;
    state.hotspotPts = G.declutterHotspots(rawPts, r.width, r.height, 30, {
      meta: G.hotspotMeta(state.yaw, state.explode),
      prev: state.prevHotspotPts || null,
      stillFrames: state.stillFrames
    });
    state.prevHotspotPts = state.hotspotPts;
    // A static-fallback snap restarts the dots transparent and fades
    // them back in at the correct positions over ~15 frames.
    if (state.hotspotPts.some(function (p) { return p.snapped; })) {
      state.hotspotFade = 0;
    }
    state.hotspotFade = Math.min(1, state.hotspotFade + 1 / 15);
    ctx.save();
    ctx.globalAlpha = state.hotspotFade;
    state.hotspotPts.forEach(function (p) {
      if (Math.hypot(p.x - p.ox, p.y - p.oy) > 2) {
        ctx.beginPath(); ctx.moveTo(p.ox, p.oy); ctx.lineTo(p.x, p.y);
        ctx.strokeStyle = "rgba(240,212,138,0.65)"; ctx.lineWidth = 1; ctx.stroke();
        ctx.beginPath(); ctx.arc(p.ox, p.oy, 2, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(240,212,138,0.8)"; ctx.fill();
      }
    });
    state.hotspotPts.forEach(function (p, idx) {
      var pulse = 5 + Math.sin(state.t * 3 + idx) * 1.6;
      ctx.beginPath(); ctx.arc(p.x, p.y, pulse + 5, 0, Math.PI * 2);
      ctx.fillStyle = state.selected === idx ? "rgba(240,212,138,0.45)" : "rgba(240,212,138,0.22)"; ctx.fill();
      ctx.beginPath(); ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = "#f0d48a"; ctx.fill();
      ctx.strokeStyle = "#6e5620"; ctx.lineWidth = 1; ctx.stroke();
    });
    ctx.restore();
    drawLabels(r.width, r.height);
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
    var p = pos(ev);
    // Record the hotspot under the press: a sub-6px tremor release
    // selects this one, even if declutter shifted dots meanwhile.
    var pressed = state.hotspotPts ? G.pickHotspot(state.hotspotPts, p.x, p.y, 26) : null;
    if (!tracker.down(ev.pointerId, p.x, p.y, pressed ? pressed.index : null)) return; // second finger ignored
    state.dragging = true;
    try { canvas.setPointerCapture(ev.pointerId); } catch (err) { /* noop */ }
  });
  canvas.addEventListener("pointermove", function (ev) {
    var p = pos(ev);
    var mv = tracker.move(ev.pointerId, p.x, p.y);
    if (!mv) return;
    state.yaw += mv.dx * 0.01;
    state.pitch = G.clampPitch(state.pitch + mv.dy * 0.006);
  });
  function endPointer(ev, cancelled) {
    var res = cancelled ? (tracker.cancel(ev.pointerId) ? { click: false } : null)
                        : tracker.up(ev.pointerId);
    if (!res) return;
    state.dragging = tracker.active();
    if (res.click && state.hotspotPts) {
      if (res.pressIndex !== null && res.pressIndex !== undefined) {
        selectHotspot(res.pressIndex);
      } else {
        var p = pos(ev);
        var hit = G.pickHotspot(state.hotspotPts, p.x, p.y, 26);
        if (hit) selectHotspot(hit.index);
      }
    }
  }
  canvas.addEventListener("pointerup", function (ev) { endPointer(ev, false); });
  canvas.addEventListener("pointercancel", function (ev) { endPointer(ev, true); });
  canvas.addEventListener("lostpointercapture", function (ev) { endPointer(ev, true); });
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
    state.prevHotspotPts = null; // view jumped: drop declutter direction memory
  });

  resize();
  selectHotspot(4);
  requestAnimationFrame(frame);
})();
