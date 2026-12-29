// Pure geometry / product logic for the floating tea-set showcase.
// No DOM access here, so node test.js can verify every quantitative claim.
(function (root) {
  "use strict";

  var GLAZES = [
    { id: "celadon", name: "青瓷釉", body: "#7fb5a3", dark: "#3d6b5c", light: "#d7efe4", accent: "#c9a45c" },
    { id: "midnight", name: "星夜釉", body: "#46548c", dark: "#232c52", light: "#b9c6f2", accent: "#e6c87a" },
    { id: "ember", name: "窑变红釉", body: "#b45a4a", dark: "#6e2f27", light: "#f2c9b8", accent: "#f0d48a" }
  ];

  // Three structural layers, bottom to top. explodeDir is in world units.
  // Offsets are sized so a fully exploded stack plus fitView() below keeps
  // every layer and hotspot inside the canvas (see regression tests).
  var LAYERS = [
    { id: "body", name: "壶身", explodeDir: 0, baseY: 0 },
    { id: "filter", name: "滤网层", explodeDir: 0.65, baseY: 0.62 },
    { id: "lid", name: "壶盖", explodeDir: 1.25, baseY: 0.92 }
  ];

  // Scene constants shared by the renderer and the bounds computation, so
  // fitView() measures exactly what app.js draws.
  var RING = { y: -0.95, radius: 1.62, innerRadius: 1.38 };
  var CUP = { radius: 1.55, y: -0.72, angles: [0.4, 2.5, 4.6], size: 0.16 };
  var BOB_AMP = 0.035; // teapot hover amplitude, world units

  var HOTSPOTS = [
    { id: "lid-knob", layer: "lid", label: "壶盖钮", point: [0, 1.28, 0],
      text: "壶盖钮：手工捏塑的星点钮，隔热且便于单手提起，盖沿与壶口研磨贴合。" },
    // On the filter ellipse plane (centre y=0.62, rx=0.50), within
    // ~0.026 world units of its centre, so the anchor's screen offset
    // from the ellipse centre stays under 10px even at zoom 1.9 and
    // clicking the filter centre hits it at every yaw/pitch/explode.
    { id: "filter", layer: "filter", label: "茶滤网", point: [0.025, 0.62, 0.006],
      text: "茶滤网：316 不锈钢细密滤网，可整层取出清洗，茶汤流速均匀不堵叶。" },
    // Inside the drawn spout outline (upper edge at x=1.08 is y~0.33,
    // lower edge y~0.23), so the dot sits on the spout, not above it.
    { id: "spout", layer: "body", label: "壶嘴", point: [1.08, 0.28, 0],
      text: "壶嘴：内壁收分导流，出水成柱、断水利落，嘴尖做了防滴釉处理。" },
    { id: "handle", layer: "body", label: "壶把", point: [-1.02, 0.45, 0],
      text: "壶把：中空隔热结构，满壶热水时把手温度仍可直接握持。" },
    { id: "glaze", layer: "body", label: "釉面", point: [0.55, -0.05, 0.72],
      text: "釉面：高温烧制结晶釉，每件纹理略有差异；可切换三种釉色预览。" }
  ];

  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function clampPitch(p) { return clamp(p, -0.55, 0.75); }
  function clampZoom(z) { return clamp(z, 0.6, 1.9); }
  function clampExplode(e) { return clamp(e, 0, 1); }

  // Rotate a world point by yaw (around Y) then pitch (around X), then
  // weak-perspective project. Returns screen coords + depth for sorting.
  function project(point, view) {
    var x = point[0], y = point[1], z = point[2];
    var cy = Math.cos(view.yaw), sy = Math.sin(view.yaw);
    var x1 = x * cy + z * sy;
    var z1 = -x * sy + z * cy;
    var cp = Math.cos(view.pitch), sp = Math.sin(view.pitch);
    var y2 = y * cp - z1 * sp;
    var z2 = y * sp + z1 * cp;
    var scale = view.scale * view.zoom * (1 + z2 * 0.08);
    return {
      x: view.cx + x1 * scale,
      y: view.cy - y2 * scale,
      depth: z2,
      scale: scale
    };
  }

  // Pre-pitch depth (toward viewer > 0). Decides whether the spout/handle
  // is drawn behind or in front of the body silhouette.
  function sideDepth(point, yaw) {
    return -point[0] * Math.sin(yaw) + point[2] * Math.cos(yaw);
  }

  // Spout/handle opacity: fully visible face-on, smoothly fading to 0 at
  // the exact side profile (yaw 90/270deg) where the projected shape
  // degenerates into a line/blob over the body.
  function sideAlpha(yaw) {
    var t = clamp((Math.abs(Math.cos(yaw)) - 0.04) / 0.40, 0, 1);
    return t * t * (3 - 2 * t);
  }

  // World Y offset of a layer at a given explode progress (0..1).
  function layerOffset(layerId, explode) {
    for (var i = 0; i < LAYERS.length; i++) {
      if (LAYERS[i].id === layerId) return LAYERS[i].explodeDir * clampExplode(explode);
    }
    return 0;
  }

  // Gap between adjacent layers; must grow monotonically with explode.
  function layerGap(explode) {
    var e = clampExplode(explode);
    return {
      filterBody: (LAYERS[1].baseY + LAYERS[1].explodeDir * e) - (LAYERS[0].baseY + LAYERS[0].explodeDir * e),
      lidFilter: (LAYERS[2].baseY + LAYERS[2].explodeDir * e) - (LAYERS[1].baseY + LAYERS[1].explodeDir * e)
    };
  }

  // Every drawn teapot part hovers with the same bob, so hotspots add it
  // too; otherwise dots drift off their parts at bob extremes.
  function hotspotWorld(h, explode, bob) {
    return [h.point[0], h.point[1] + layerOffset(h.layer, explode) + (bob || 0), h.point[2]];
  }

  function hotspotScreen(h, view, explode, bob) {
    return project(hotspotWorld(h, explode, bob), view);
  }

  // Centre of the drawn part each hotspot belongs to (world coords), for
  // hotspot-to-part distance checks.
  function partCentreWorld(h, explode, bob) {
    var b = bob || 0;
    if (h.id === "lid-knob") return [0, 0.92 + layerOffset("lid", explode) + b + 0.34, 0];
    if (h.id === "filter") return [0, 0.62 + layerOffset("filter", explode) + b, 0];
    if (h.id === "spout") {
      var s = spoutShape(b), pts = [s.baseTop, s.ctrlTop, s.tip, s.ctrlBottom, s.baseBottom];
      var c = [0, 0, 0];
      pts.forEach(function (p) { c[0] += p[0] / 5; c[1] += p[1] / 5; c[2] += p[2] / 5; });
      return c;
    }
    if (h.id === "handle") {
      var hp = handleShape(b), hc = [0, 0, 0];
      hp.forEach(function (p) { hc[0] += p[0] / hp.length; hc[1] += p[1] / hp.length; hc[2] += p[2] / hp.length; });
      return hc;
    }
    return [0, b, 0]; // glaze: body centre
  }

  // Spout outline in world coordinates (same source the renderer draws and
  // the tests check). Projecting these points makes the drawn spout follow
  // yaw exactly like the spout hotspot at [1.08, 0.28, 0]: at yaw=180deg
  // the spout and its hotspot are on the left, handle+hotspot on the right.
  function spoutShape(bob) {
    var b = bob || 0;
    return {
      baseTop: [0.78, 0.12 + b, 0],
      ctrlTop: [1.18, 0.38 + b, 0],
      tip: [1.30, 0.58 + b, 0],
      ctrlBottom: [1.02, 0.16 + b, 0],
      baseBottom: [0.88, -0.14 + b, 0]
    };
  }

  // Handle anchor in world coordinates, beside the handle hotspot.
  function handleAnchor(bob) {
    return [-0.92, 0.42 + (bob || 0), 0];
  }

  // Handle as a sampled world-space quadratic bezier. Projecting every
  // sample makes the arc continuous through yaw=90deg: its horizontal
  // width foreshortens to near zero instead of flipping sides.
  function handleShape(bob) {
    var b = bob || 0;
    // Upper endpoint tucked inside the body silhouette (shoulder), so
    // the handle visibly attaches instead of floating beside the body.
    var p0 = [-0.55, 0.58 + b, 0], c = [-1.34, 0.46 + b, 0], p1 = [-0.76, 0.02 + b, 0];
    var pts = [];
    for (var i = 0; i <= 16; i++) {
      var t = i / 16, u = 1 - t;
      pts.push([
        u * u * p0[0] + 2 * u * t * c[0] + t * t * p1[0],
        u * u * p0[1] + 2 * u * t * c[1] + t * t * p1[1],
        0
      ]);
    }
    return pts;
  }

  // Ring ellipse vertical squash factor used by the renderer.
  function ringSquash(pitch) { return 0.30 + pitch * 0.18; }

  // Pixel bounds (relative to view centre, zoom=1, scale=baseScale) of
  // everything the renderer draws: lid/filter/body silhouettes + shadow,
  // spout, handle, hotspot pulses, layer labels, the star-ring ellipse
  // and the cups at their worst yaw. Yaw-independent (worst case over a
  // full turn) so the fit never pumps while rotating.
  function sceneBounds(pitch, explode, baseScale) {
    var e = clampExplode(explode);
    var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    function add(x, y, left, right, top, bottom) {
      if (x - left < minX) minX = x - left;
      if (x + right > maxX) maxX = x + right;
      if (y - top < minY) minY = y - top;
      if (y + bottom > maxY) maxY = y + bottom;
    }
    function addPoint(p, left, right, top, bottom) { add(p.x, p.y, left, right, top, bottom); }

    for (var yi = 0; yi < 72; yi++) {
      var yaw = yi * Math.PI / 36;
      var v = { yaw: yaw, pitch: pitch, zoom: 1, scale: baseScale, cx: 0, cy: 0 };
      var i, p;
      for (i = 0; i < HOTSPOTS.length; i++) {
        addPoint(hotspotScreen(HOTSPOTS[i], v, e, 0), 12, 12, 12, 12);
      }
      var sp = spoutShape(0);
      [sp.baseTop, sp.ctrlTop, sp.tip, sp.ctrlBottom, sp.baseBottom].forEach(function (pt) {
        p = project(pt, v); addPoint(p, 4, 4, 4, 4);
      });
      handleShape(0).forEach(function (pt) {
        p = project(pt, v); addPoint(p, 7, 7, 7, 7);
      });
      // Glaze hotspot already covers the body surface point; body and
      // layer silhouettes are axis-centred, added once below.
    }
    var va = { yaw: 0, pitch: pitch, zoom: 1, scale: baseScale, cx: 0, cy: 0 };
    var body = project([0, 0, 0], va);
    addPoint(body, 1.04 * baseScale, 1.04 * baseScale, 0.80 * baseScale, 1.20 * baseScale);
    var filter = project([0, 0.62 + layerOffset("filter", e), 0], va);
    addPoint(filter, 0.52 * baseScale, 0.52 * baseScale, 0.16 * baseScale, 0.16 * baseScale);
    var lid = project([0, 0.92 + layerOffset("lid", e), 0], va);
    addPoint(lid, 0.56 * baseScale, 0.56 * baseScale, 0.47 * baseScale, 0.16 * baseScale);
    // Star ring: actual drawn ellipse (centre projection + squash).
    var ringC = project([0, RING.y, 0], va);
    var ringRx = ringC.scale * RING.radius;
    addPoint(ringC, ringRx + 3, ringRx + 3, ringRx * ringSquash(pitch) + 3, ringRx * ringSquash(pitch) + 3);
    // Cups: full circle sweep (worst yaw), with cup silhouette extents.
    for (var ci = 0; ci < 72; ci++) {
      var a = ci * Math.PI / 36;
      var cp = project([Math.cos(a) * CUP.radius, CUP.y, Math.sin(a) * CUP.radius], va);
      addPoint(cp, 0.18 * cp.scale, 0.18 * cp.scale, 0.15 * cp.scale, 0.16 * cp.scale);
    }
    // Layer labels (drawn when exploded): anchor + text box estimate.
    if (e > 0.02) {
      add(filter.x + 0.62 * baseScale, filter.y, 2, 48, 13, 9);
      add(lid.x + 0.66 * baseScale, lid.y - 0.10 * baseScale, 2, 48, 13, 9);
      add(body.x + 1.05 * baseScale, body.y + 0.35 * baseScale, 2, 48, 13, 9);
    }
    // Hover bob shifts teapot parts up/down; pad vertically for it.
    var bobPad = BOB_AMP * baseScale + 2;
    return { minX: minX, maxX: maxX, minY: minY - bobPad, maxY: maxY + bobPad };
  }

  // View that keeps the whole scene inside a width x height canvas at
  // zoom <= 1. The base fit is always computed at zoom=1 from the actual
  // scene bounds; the user's zoom is then applied independently by
  // project(), so zooming out visibly shrinks the scene even when fully
  // exploded. Zooming past 1 is deliberate and may overflow.
  function fitView(width, height, opts) {
    var w = Math.max(1, width || 1), h = Math.max(1, height || 1);
    var pitch = opts.pitch, explode = clampExplode(opts.explode || 0);
    var baseScale = Math.min(w, h) * 0.30;
    var b = sceneBounds(pitch, explode, baseScale);
    var margin = Math.min(10, w * 0.05, h * 0.05);
    var availW = Math.max(4, w - margin * 2);
    var availH = Math.max(4, h - margin * 2);
    var fit = Math.min(1, availW / (b.maxX - b.minX), availH / (b.maxY - b.minY));
    fit = Math.max(fit, 0.02); // tiny-canvas guard: never zero/negative
    return {
      yaw: opts.yaw, pitch: pitch, zoom: opts.zoom || 1,
      scale: baseScale * fit,
      cx: w / 2 - fit * (b.minX + b.maxX) / 2,
      cy: h / 2 - fit * (b.minY + b.maxY) / 2,
      fit: fit
    };
  }

  // Per-hotspot display/pick metadata at a given yaw/explode.
  // weight: declutter stiffness (higher moves less). The exploded filter
  // hotspot is pinned inside the filter ellipse; spout/handle hotspots
  // whose part has faded out at the side profile (alpha < 0.35) yield
  // in declutter (they move aside), but picking stays nearest-first.
  function hotspotMeta(yaw, explode) {
    var alpha = sideAlpha(yaw), e = clampExplode(explode);
    return HOTSPOTS.map(function (h) {
      var faded = (h.id === "spout" || h.id === "handle") && alpha < 0.35;
      var weight = 1;
      if (h.id === "filter" && e > 0.02) weight = 20;
      if (faded) weight = 0.2;
      return { weight: weight, faded: faded, alpha: alpha };
    });
  }

  // Push hotspot display points apart to at least minDist px (leader
  // lines are drawn from the true anchor ox/oy to the display point),
  // clamped inside the canvas. Deterministic relaxation.
  // opts.meta: hotspotMeta() array (stiffness + faded flags).
  // opts.prev: previous frame's display points. The separation
  // direction turns from the previous frame's direction toward the
  // current anchor direction by at most 0.1 rad per call, so display
  // points move gradually through anchor crossings at every pitch
  // instead of jumping in one frame.
  // opts.stillFrames: frames the view (yaw/pitch/zoom/explode) has
  // been unchanged; at >= 100 a stranded layout snaps back to the
  // no-prev target (see static fallback below).
  function declutterHotspots(points, width, height, minDist, opts) {
    var meta = (opts && opts.meta) || null;
    var prev = (opts && opts.prev) || null;
    var pts = points.map(function (p, i) {
      var m = meta && meta[i];
      return {
        x: p.x, y: p.y, ox: p.x, oy: p.y, depth: p.depth, scale: p.scale,
        weight: m ? m.weight : (p.weight || 1),
        faded: m ? m.faded : !!p.faded
      };
    });
    var lo = 14;
    function clampPt(p) {
      p.x = width > lo * 2 ? clamp(p.x, lo, width - lo) : width / 2;
      p.y = height > lo * 2 ? clamp(p.y, lo, height - lo) : height / 2;
    }
    pts.forEach(clampPt);
    for (var iter = 0; iter < 120; iter++) {
      var moved = false;
      for (var i = 0; i < pts.length; i++) {
        for (var j = i + 1; j < pts.length; j++) {
          var dx = pts[j].x - pts[i].x, dy = pts[j].y - pts[i].y;
          var d = Math.hypot(dx, dy);
          if (d < minDist) {
            var ux, uy;
            var pvx = prev && prev[j] && prev[i] ? prev[j].x - prev[i].x : 0;
            var pvy = prev && prev[j] && prev[i] ? prev[j].y - prev[i].y : 0;
            var pd = Math.hypot(pvx, pvy);
            if (pd > minDist * 0.8) {
              // Rotate last frame's separation direction toward the
              // current anchor direction by at most 0.1 rad per call.
              // Near an anchor crossing the anchor direction itself
              // swings ~180deg within a degree of yaw (at some pitches),
              // so following it directly — or switching only when the
              // dot product turns negative — snaps the display points
              // by 12-42px in one 0.1deg step. Capping the turn keeps
              // each step under ~2px while spacing stays at minDist;
              // successive frames complete the turn.
              var pu = pvx / pd, pv = pvy / pd;
              if (d < 0.001) { ux = pu; uy = pv; }
              else {
                var du = dx / d, dv = dy / d;
                var cross = pu * dv - pv * du;
                var dot = clamp(pu * du + pv * dv, -1, 1);
                var diff = Math.atan2(cross, dot);
                var maxTurn = 0.1;
                if (Math.abs(diff) <= maxTurn) { ux = du; uy = dv; }
                else {
                  var turn = diff > 0 ? maxTurn : -maxTurn;
                  var ct = Math.cos(turn), st = Math.sin(turn);
                  ux = pu * ct - pv * st; uy = pu * st + pv * ct;
                }
              }
            } else if (d < 0.001) { // coincident: separate along a fixed diagonal
              var ang = (i * 2.4 + j * 1.1);
              ux = Math.cos(ang); uy = Math.sin(ang);
            } else { ux = dx / d; uy = dy / d; }
            var total = (minDist - d) + 0.2;
            var wi = 1 / pts[i].weight, wj = 1 / pts[j].weight;
            var shareI = wi / (wi + wj);
            pts[i].x -= ux * total * shareI; pts[i].y -= uy * total * shareI;
            pts[j].x += ux * total * (1 - shareI); pts[j].y += uy * total * (1 - shareI);
            clampPt(pts[i]); clampPt(pts[j]);
            moved = true;
          }
        }
      }
      if (!moved) break;
    }
    // Temporal cap: with a previous frame, a display point may move at
    // most its anchor's movement + 1.5px per call. Multi-pair
    // equilibria can otherwise shift abruptly when a pair crosses the
    // minDist threshold (observed 9-21px snaps at some pitch/explode
    // combos even with the direction turn cap). The point glides to
    // the relaxed target over the next frames instead. The hard
    // spacing floor below then re-separates any pair the cap left
    // overlapping (fast drags collapsed pairs to 1.9-7.8px, causing
    // mispicks): recognisable, clickable spacing wins over the cap.
    if (prev) {
      pts.forEach(function (p, i) {
        var q = prev[i];
        if (!q) return;
        var anchorMove = (q.ox !== undefined && q.oy !== undefined)
          ? Math.hypot(p.ox - q.ox, p.oy - q.oy) : 0;
        var allowed = anchorMove + 1.5;
        var mx = p.x - q.x, my = p.y - q.y;
        var md = Math.hypot(mx, my);
        if (md > allowed && md > 0) {
          p.x = q.x + mx * allowed / md;
          p.y = q.y + my * allowed / md;
          clampPt(p);
        }
      });
      // Hard spacing floor (minDist - 1.8, i.e. 28.2px at minDist 30):
      // weighted re-separation after the cap, so the filter hotspot
      // (weight 20 when exploded) stays pinned and lighter hotspots
      // move aside. Runs only when prev exists; without prev the main
      // relaxation already guarantees minDist.
      var floor = minDist - 1.8;
      function applyFloor() {
      for (var iter2 = 0; iter2 < 120; iter2++) {
        var moved2 = false;
        for (var a = 0; a < pts.length; a++) {
          for (var b = a + 1; b < pts.length; b++) {
            var ddx = pts[b].x - pts[a].x, ddy = pts[b].y - pts[a].y;
            var dd = Math.hypot(ddx, ddy);
            if (dd < floor) {
              var ux2, uy2;
              if (dd >= 0.001) { ux2 = ddx / dd; uy2 = ddy / dd; }
              else if (prev[b] && prev[a] &&
                       Math.hypot(prev[b].x - prev[a].x, prev[b].y - prev[a].y) > 0.001) {
                var pdd = Math.hypot(prev[b].x - prev[a].x, prev[b].y - prev[a].y);
                ux2 = (prev[b].x - prev[a].x) / pdd;
                uy2 = (prev[b].y - prev[a].y) / pdd;
              } else {
                var ang2 = a * 2.4 + b * 1.1;
                ux2 = Math.cos(ang2); uy2 = Math.sin(ang2);
              }
              var total2 = (floor - dd) + 0.2;
              // A gliding (stranded) point is temporarily heavy so
              // neighbours step aside instead of pushing it back into
              // the equilibrium it is escaping.
              var wa = 1 / (pts[a].gliding ? Math.max(pts[a].weight, 20) : pts[a].weight);
              var wb = 1 / (pts[b].gliding ? Math.max(pts[b].weight, 20) : pts[b].weight);
              var shareA = wa / (wa + wb);
              pts[a].x -= ux2 * total2 * shareA; pts[a].y -= uy2 * total2 * shareA;
              pts[b].x += ux2 * total2 * (1 - shareA); pts[b].y += uy2 * total2 * (1 - shareA);
              clampPt(pts[a]); clampPt(pts[b]);
              moved2 = true;
            }
          }
        }
        if (!moved2) break;
      }
      }
      applyFloor();
      // Convergence glide: cap + floor can reach an equilibrium far
      // from the anchor layout after a fast drag at some zoom/pitch
      // combos (a hotspot stayed 94.9px from its anchor 5s after
      // release). When the scene is nearly static (anchors moved
      // < 2.5px since last frame), glide any point stranded > 35px
      // from the no-prev target layout toward that target, at most
      // 3px per call, then re-apply the spacing floor (gliding point
      // temporarily heavy) so it detours around neighbours instead
      // of overlapping them. The 35px threshold stays above the
      // <= 28.8px target offset seen in slow anchor crossings, so
      // slow-rotation continuity is untouched.
      var maxAnchorMove = 0;
      pts.forEach(function (p, i) {
        var q = prev[i];
        if (q && q.ox !== undefined && q.oy !== undefined) {
          maxAnchorMove = Math.max(maxAnchorMove,
            Math.hypot(p.ox - q.ox, p.oy - q.oy));
        }
      });
      // Stillness: opts.stillFrames (app counts frames with unchanged
      // yaw/pitch/zoom/explode) or, for direct callers, a chained
      // counter on the returned points while anchors barely move.
      var stillFrames;
      if (opts && typeof opts.stillFrames === "number") {
        stillFrames = opts.stillFrames;
      } else if (prev[0] && typeof prev[0].stillFrames === "number" &&
                 maxAnchorMove < 0.5) {
        stillFrames = prev[0].stillFrames + 1;
      } else {
        stillFrames = 0;
      }
      pts.forEach(function (p) { p.stillFrames = stillFrames; });
      if (maxAnchorMove < 2.5 || stillFrames >= 100) {
        var target = declutterHotspots(points, width, height, minDist,
          { meta: meta, prev: null });
        var glided = false;
        pts.forEach(function (p, i) {
          var tx = target[i].x - p.x, ty = target[i].y - p.y;
          var td = Math.hypot(tx, ty);
          if (td > 35) {
            var step = Math.min(3, td * 0.1);
            p.x += tx * step / td; p.y += ty * step / td;
            clampPt(p);
            p.gliding = true;
            glided = true;
          }
        });
        if (glided) applyFloor();
        pts.forEach(function (p) { delete p.gliding; });
        // Static fallback: glide + floor can still equilibrate far
        // from the target at neighbouring parameters (51-65px off
        // after 600 static frames). Once the view has been still
        // for ~100 frames, drop the direction memory and restore
        // the target layout outright; p.snapped lets the renderer
        // fade the dots back in instead of showing a raw jump.
        if (stillFrames >= 100) {
          var maxTd = 0;
          pts.forEach(function (p, i) {
            maxTd = Math.max(maxTd,
              Math.hypot(p.x - target[i].x, p.y - target[i].y));
          });
          if (maxTd > 2) {
            pts.forEach(function (p, i) {
              p.x = target[i].x; p.y = target[i].y;
              p.snapped = true;
            });
          }
        }
      }
    }
    return pts;
  }

  // Clamp a label's text baseline so its box stays inside the canvas.
  function clampLabel(x, y, textWidth, width, height) {
    var maxX = Math.max(4, width - textWidth - 4);
    return {
      x: clamp(x, 4, maxX),
      y: clamp(y, Math.min(16, Math.max(10, height - 4)), Math.max(16, height - 6))
    };
  }

  // Shift a label box (top-left x/y, w/h) so it covers no hotspot centre
  // (2px pad), staying inside the canvas. Tries nearby offsets in order
  // of increasing displacement; if none is clean, returns the candidate
  // covering the fewest centres. Deterministic.
  function avoidLabelBox(box, points, width, height) {
    function clampBox(b) {
      return {
        x: clamp(b.x, 2, Math.max(2, width - b.w - 2)),
        y: clamp(b.y, 2, Math.max(2, height - b.h - 2)),
        w: b.w, h: b.h
      };
    }
    function covered(b) {
      var n = 0;
      points.forEach(function (p) {
        if (p.x >= b.x - 2 && p.x <= b.x + b.w + 2 &&
            p.y >= b.y - 2 && p.y <= b.y + b.h + 2) n++;
      });
      return n;
    }
    var base = clampBox(box);
    if (covered(base) === 0) return base;
    var offsets = [];
    [0, -26, 26, -52, 52, -78, 78].forEach(function (dy) {
      [0, -(box.w + 20), 20, -70, 70].forEach(function (dx) {
        if (dx !== 0 || dy !== 0) offsets.push([dx, dy]);
      });
    });
    offsets.sort(function (a, b) {
      return Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1]);
    });
    var best = base, bestCovered = covered(base);
    for (var k = 0; k < offsets.length; k++) {
      var cand = clampBox({ x: base.x + offsets[k][0], y: base.y + offsets[k][1], w: box.w, h: box.h });
      var c = covered(cand);
      if (c === 0) return cand;
      if (c < bestCovered) { best = cand; bestCovered = c; }
    }
    return best;
  }

  // Single-pointer drag tracker: a second finger can never hijack or
  // rotate the scene; cancel / lost capture ends the drag with no click.
  // Rotation deadzone: cumulative displacement under 6px emits no
  // rotation delta and release counts as a click on the hotspot pressed
  // at pointerdown (pressIndex), so a 1px tremor cannot swap the pick.
  // Past 6px, deltas are the excess beyond the deadzone, continuous.
  function createPointerTracker() {
    var activeId = null, downX = 0, downY = 0, moved = 0;
    var pressIndex = null, rotating = false, lastEffX = 0, lastEffY = 0;
    return {
      down: function (id, x, y, pressed) {
        if (activeId !== null) return false;
        activeId = id; downX = x; downY = y; moved = 0;
        pressIndex = (pressed === undefined ? null : pressed);
        rotating = false; lastEffX = 0; lastEffY = 0;
        return true;
      },
      move: function (id, x, y) {
        if (id !== activeId) return null;
        var tx = x - downX, ty = y - downY;
        moved = Math.hypot(tx, ty);
        if (moved < 6) {
          var backX = -lastEffX, backY = -lastEffY;
          lastEffX = 0; lastEffY = 0;
          return { dx: backX, dy: backY, moved: moved, rotating: rotating };
        }
        rotating = true;
        var f = (moved - 6) / moved;
        var effX = tx * f, effY = ty * f;
        var dx = effX - lastEffX, dy = effY - lastEffY;
        lastEffX = effX; lastEffY = effY;
        return { dx: dx, dy: dy, moved: moved, rotating: true };
      },
      up: function (id) {
        if (id !== activeId) return null;
        activeId = null;
        return { click: !rotating, moved: moved, pressIndex: pressIndex };
      },
      cancel: function (id) {
        if (id !== activeId) return false;
        activeId = null; moved = 0; pressIndex = null; rotating = false;
        return true;
      },
      active: function () { return activeId !== null; }
    };
  }

  // Nearest displayed hotspot within radius px, or null. Front-most
  // wins ties. Faded hotspots (part invisible at side profile) are
  // pushed aside by declutter, but if the user clicks right on their
  // gold dot they are still the nearest and must win the pick.
  function pickHotspot(screenPoints, mx, my, radius) {
    var best = null;
    for (var i = 0; i < screenPoints.length; i++) {
      var p = screenPoints[i];
      var d = Math.hypot(p.x - mx, p.y - my);
      if (d > radius) continue;
      if (!best || d < best.d || (d === best.d && p.depth > best.p.depth)) {
        best = { index: i, d: d, p: p };
      }
    }
    return best;
  }

  // Simple lambert-ish light factor from yaw so shading moves with rotation.
  function lightFactor(yaw, normalAngle) {
    return 0.55 + 0.45 * Math.cos(yaw - normalAngle);
  }

  function shade(hex, factor) {
    var n = parseInt(hex.slice(1), 16);
    var r = clamp(Math.round(((n >> 16) & 255) * factor), 0, 255);
    var g = clamp(Math.round(((n >> 8) & 255) * factor), 0, 255);
    var b = clamp(Math.round((n & 255) * factor), 0, 255);
    return "rgb(" + r + "," + g + "," + b + ")";
  }

  var api = {
    GLAZES: GLAZES, LAYERS: LAYERS, HOTSPOTS: HOTSPOTS,
    RING: RING, CUP: CUP, BOB_AMP: BOB_AMP,
    clamp: clamp, clampPitch: clampPitch, clampZoom: clampZoom, clampExplode: clampExplode,
    project: project, sideDepth: sideDepth, sideAlpha: sideAlpha,
    layerOffset: layerOffset, layerGap: layerGap,
    hotspotWorld: hotspotWorld, hotspotScreen: hotspotScreen,
    partCentreWorld: partCentreWorld,
    spoutShape: spoutShape, handleAnchor: handleAnchor, handleShape: handleShape,
    ringSquash: ringSquash, sceneBounds: sceneBounds, fitView: fitView,
    hotspotMeta: hotspotMeta,
    declutterHotspots: declutterHotspots, clampLabel: clampLabel,
    avoidLabelBox: avoidLabelBox,
    createPointerTracker: createPointerTracker,
    pickHotspot: pickHotspot, lightFactor: lightFactor, shade: shade
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.TeaGeometry = api;
})(typeof window !== "undefined" ? window : globalThis);
