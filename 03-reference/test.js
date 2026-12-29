// Quantitative checks for the tea-set showcase. Run: node test.js
"use strict";
const G = require("./geometry.js");
let failures = 0;
function check(name, cond, detail) {
  console.log((cond ? "PASS" : "FAIL") + " " + name + (detail ? " — " + detail : ""));
  if (!cond) failures++;
}
const view = { yaw: 0.6, pitch: 0.28, zoom: 1, scale: 150, cx: 400, cy: 300 };

// 1. Projection: origin lands on centre; a point rotated 360° returns (<2px).
const o = G.project([0, 0, 0], view);
check("origin at centre", Math.abs(o.x - 400) < 0.001 && Math.abs(o.y - 300) < 0.001);
const p1 = G.project([1, 0.4, 0.2], view);
const p2 = G.project([1, 0.4, 0.2], { ...view, yaw: view.yaw + Math.PI * 2 });
const err = Math.hypot(p1.x - p2.x, p1.y - p2.y);
check("360deg projection error < 2px", err < 2, "err=" + err.toFixed(4) + "px");

// 2. Hotspot anchors track rotation and explode (move, never NaN).
for (const h of G.HOTSPOTS) {
  const a = G.hotspotScreen(h, view, 0);
  const b = G.hotspotScreen(h, { ...view, yaw: view.yaw + 1.2 }, 0);
  const onAxis = h.point[0] === 0 && h.point[2] === 0;
  // On-axis points (lid knob) correctly stay put under yaw; others must move.
  check("hotspot tracks yaw: " + h.id,
    Number.isFinite(a.x + a.y + b.x + b.y) &&
    (onAxis ? Math.hypot(a.x - b.x, a.y - b.y) < 0.001
            : Math.hypot(a.x - b.x, a.y - b.y) > 1));
}
const knobPitch = G.hotspotScreen(G.HOTSPOTS[0], { ...view, pitch: 0.7 }, 0);
const knobBase = G.hotspotScreen(G.HOTSPOTS[0], view, 0);
check("lid knob moves with pitch", Math.abs(knobPitch.y - knobBase.y) > 1);
const lid0 = G.hotspotScreen(G.HOTSPOTS[0], view, 0);
const lid1 = G.hotspotScreen(G.HOTSPOTS[0], view, 1);
// Fixed test view (scale=150, no fit): see rubric for the fitted-view口径 too.
check("lid hotspot rises when exploded (fixed view)", lid1.y < lid0.y - 50,
  "dy=" + (lid0.y - lid1.y).toFixed(1) + "px");

// 3. Explode gaps monotonic at 0 / 0.5 / 1.
const g0 = G.layerGap(0), g5 = G.layerGap(0.5), g1 = G.layerGap(1);
check("filter-body gap monotonic", g0.filterBody < g5.filterBody && g5.filterBody < g1.filterBody,
  [g0, g5, g1].map(g => g.filterBody.toFixed(2)).join(" < "));
check("lid-filter gap monotonic", g0.lidFilter < g5.lidFilter && g5.lidFilter < g1.lidFilter,
  [g0, g5, g1].map(g => g.lidFilter.toFixed(2)).join(" < "));
check("explode clamped", G.layerOffset("lid", 5) === G.layerOffset("lid", 1) &&
  G.layerOffset("lid", -1) === 0);

// 4. Clamps: pitch / zoom bounds.
check("pitch clamp", G.clampPitch(9) === 0.75 && G.clampPitch(-9) === -0.55);
check("zoom clamp", G.clampZoom(9) === 1.9 && G.clampZoom(0.01) === 0.6);

// 5. Three glazes, each a full palette; shading stays in rgb range.
check("three glazes", G.GLAZES.length === 3 &&
  G.GLAZES.every(g => g.body && g.dark && g.light && g.accent));
check("shade range", /^rgb\(\d+,\d+,\d+\)$/.test(G.shade("#7fb5a3", 1.4)) &&
  G.shade("#ffffff", 2) === "rgb(255,255,255)");

// 6. Picking: nearest within 24px, null outside.
const pts = G.HOTSPOTS.map(h => G.hotspotScreen(h, view, 0));
const hit = G.pickHotspot(pts, pts[2].x + 3, pts[2].y - 2, 24);
check("pick nearest hotspot", hit && hit.index === 2);
check("pick misses far click", G.pickHotspot(pts, -500, -500, 24) === null);

// 7. Lighting varies continuously with yaw (no jumps).
let maxJump = 0, prev = G.lightFactor(0, 0.8);
for (let a = 0.01; a <= Math.PI * 2; a += 0.01) {
  const f = G.lightFactor(a, 0.8);
  maxJump = Math.max(maxJump, Math.abs(f - prev)); prev = f;
}
check("lighting continuous", maxJump < 0.01, "maxJump=" + maxJump.toFixed(4));

// 8. Depth ordering: front cup (z+) is deeper than back cup (z-) at yaw 0.
const front = G.project([0, 0, 1.4], { ...view, yaw: 0 });
const back = G.project([0, 0, -1.4], { ...view, yaw: 0 });
check("depth ordering front > back", front.depth > back.depth);

// 9. Regression: drawn spout/handle and their hotspots stay on the same
// side of the body centre at every quarter turn (180deg used to mirror
// the hotspot but not the drawn spout).
const spoutHot = G.HOTSPOTS.find(h => h.id === "spout");
const handleHot = G.HOTSPOTS.find(h => h.id === "handle");
function sameSide(a, b, cx) {
  const da = a - cx, db = b - cx;
  return Math.abs(da) < 2 || Math.abs(db) < 2 || Math.sign(da) === Math.sign(db);
}
for (const deg of [0, 90, 180, 270, 360]) {
  const v = G.fitView(800, 560, { yaw: deg * Math.PI / 180, pitch: 0.28, zoom: 1, explode: 0 });
  const tip = G.project(G.spoutShape(0).tip, v);
  const hs = G.hotspotScreen(spoutHot, v, 0);
  const anchor = G.project(G.handleAnchor(0), v);
  const hh = G.hotspotScreen(handleHot, v, 0);
  check("spout+handle follow hotspot at " + deg + "deg",
    sameSide(tip.x, hs.x, v.cx) && sameSide(anchor.x, hh.x, v.cx) &&
    Math.hypot(tip.x - hs.x, tip.y - hs.y) < v.scale * 0.45,
    "tip.x=" + tip.x.toFixed(1) + " hotspot.x=" + hs.x.toFixed(1) + " cx=" + v.cx);
}

// 10. Regression: fully exploded, every layer centre and hotspot stays
// inside the canvas, layers still clearly separated. Checked on the
// 800x560 desktop canvas and the 375px phone layout (canvas ~351x347
// after page padding at 375x667, plus a direct 375x560 canvas).
for (const [w, h] of [[800, 560], [351, 347], [375, 560]]) {
  const v = G.fitView(w, h, { yaw: 0.6, pitch: 0.28, zoom: 1, explode: 1 });
  const pts = G.HOTSPOTS.map(hs => G.hotspotScreen(hs, v, 1));
  const lid = G.project([0, 0.92 + G.layerOffset("lid", 1), 0], v);
  const filter = G.project([0, 0.62 + G.layerOffset("filter", 1), 0], v);
  const body = G.project([0, 0, 0], v);
  const inCanvas = p => p.x >= 0 && p.x <= w && p.y >= 0 && p.y <= h;
  check("exploded scene in canvas " + w + "x" + h,
    pts.every(inCanvas) && inCanvas(lid) && inCanvas(filter) && inCanvas(body) &&
    v.cx - 1.62 * v.scale >= 0 && v.cx + 1.62 * v.scale <= w,
    "lid.y=" + lid.y.toFixed(1) + " knob.y=" + pts[0].y.toFixed(1) +
    " fit=" + v.fit.toFixed(3));
  check("exploded layers distinguishable " + w + "x" + h,
    filter.y - lid.y > 30 && body.y - filter.y > 30,
    "lid-filter=" + (filter.y - lid.y).toFixed(1) + "px filter-body=" +
    (body.y - filter.y).toFixed(1) + "px");
}
// Unexploded desktop view is unshrunk (fit only engages when needed).
const v0 = G.fitView(800, 560, { yaw: 0.6, pitch: 0.28, zoom: 1, explode: 0 });
check("unexploded desktop fit=1", v0.fit === 1, "fit=" + v0.fit.toFixed(3));


// 11. Regression round 2: fully exploded, the *drawn* scene bounds (ring
// ellipse, cups at worst yaw, labels, hotspot pulses) stay inside the
// canvas at zoom<=1 across pitch extremes and sizes.
{
  let worstMargin = Infinity, worstCase = "";
  for (const [w, h] of [[800, 560], [351, 347], [375, 560], [1024, 600]]) {
    for (const pitch of [-0.55, -0.37, 0, 0.28, 0.75]) {
      for (const zoom of [1, 0.8, 0.6]) {
        const v = G.fitView(w, h, { yaw: 0.6, pitch, zoom, explode: 1 });
        const b = G.sceneBounds(pitch, 1, Math.min(w, h) * 0.30);
        const m = Math.min(
          v.cx + b.minX * v.fit * zoom, w - (v.cx + b.maxX * v.fit * zoom),
          v.cy + b.minY * v.fit * zoom, h - (v.cy + b.maxY * v.fit * zoom));
        if (m < worstMargin) { worstMargin = m; worstCase = w + "x" + h + " pitch=" + pitch + " zoom=" + zoom; }
      }
    }
  }
  check("exploded bounds in canvas (pitch/size/zoom sweep)", worstMargin >= 0,
    "worstMargin=" + worstMargin.toFixed(1) + "px at " + worstCase);
  // Explicit ring/cup bottoms at the previously failing pitches.
  for (const pitch of [0.28, 0.75]) {
    const v = G.fitView(800, 560, { yaw: 0.6, pitch, zoom: 1, explode: 1 });
    const rc = G.project([0, G.RING.y, 0], v);
    const ringBottom = rc.y + rc.scale * G.RING.radius * G.ringSquash(pitch);
    let cupBottom = -Infinity;
    for (let yaw = 0; yaw < 360; yaw += 2) {
      const vv = G.fitView(800, 560, { yaw: yaw * Math.PI / 180, pitch, zoom: 1, explode: 1 });
      for (const a of G.CUP.angles) {
        const p = G.project([Math.cos(a) * G.CUP.radius, G.CUP.y, Math.sin(a) * G.CUP.radius], vv);
        cupBottom = Math.max(cupBottom, p.y + p.scale * G.CUP.size * 0.87);
      }
    }
    check("ring+cup bottoms in canvas pitch=" + pitch, ringBottom <= 560 && cupBottom <= 560,
      "ringBottom=" + ringBottom.toFixed(1) + " cupBottom=" + cupBottom.toFixed(1));
  }
}

// 12. Zoom-out visibly shrinks even when fully exploded (base fit is
// computed at zoom=1, user zoom applied independently).
{
  const v1 = G.fitView(800, 560, { yaw: 0.6, pitch: 0.28, zoom: 1, explode: 1 });
  const v08 = G.fitView(800, 560, { yaw: 0.6, pitch: 0.28, zoom: 0.804, explode: 1 });
  const ratio = (v08.scale * v08.zoom) / (v1.scale * v1.zoom);
  check("zoom-out shrinks exploded scene", Math.abs(ratio - 0.804) < 0.001,
    "effScale " + (v1.scale * v1.zoom).toFixed(1) + " -> " + (v08.scale * v08.zoom).toFixed(1));
}

// 13. Every hotspot stays on its drawn part (same bob, bound anchors);
// clicking the filter centre hits the filter hotspot.
{
  let worstRel = 0, worstId = "";
  for (const h of G.HOTSPOTS) {
    if (h.id === "glaze") continue; // on body surface, checked separately
    for (let yaw = 0; yaw < 360; yaw += 5) {
      for (const pitch of [-0.55, 0.28, 0.75]) {
        for (const bob of [-G.BOB_AMP, G.BOB_AMP]) {
          const v = G.fitView(800, 560, { yaw: yaw * Math.PI / 180, pitch, zoom: 1, explode: 1 });
          const hs = G.hotspotScreen(h, v, 1, bob);
          const pc = G.project(G.partCentreWorld(h, 1, bob), v);
          const rel = Math.hypot(hs.x - pc.x, hs.y - pc.y) / v.scale;
          if (rel > worstRel) { worstRel = rel; worstId = h.id; }
        }
      }
    }
  }
  check("hotspots bound to part centres", worstRel < 0.25,
    "worst=" + worstId + " " + worstRel.toFixed(3) + " x scale");
  const v = G.fitView(800, 560, { yaw: 113 * Math.PI / 180, pitch: 0.75, zoom: 1, explode: 1 });
  const pts = G.HOTSPOTS.map(h => G.hotspotScreen(h, v, 1, G.BOB_AMP));
  const fc = G.project(G.partCentreWorld(G.HOTSPOTS[1], 1, G.BOB_AMP), v);
  const hit = G.pickHotspot(pts, fc.x, fc.y, 26);
  check("clicking filter centre hits filter hotspot", hit && hit.index === 1,
    "dist=" + Math.hypot(pts[1].x - fc.x, pts[1].y - fc.y).toFixed(1) + "px");
  const gv = G.fitView(800, 560, { yaw: 0.6, pitch: 0.28, zoom: 1, explode: 0 });
  const glaze = G.hotspotScreen(G.HOTSPOTS[4], gv, 0, 0);
  const bodyC = G.project([0, 0, 0], gv);
  const glazeRel = Math.hypot(glaze.x - bodyC.x, glaze.y - bodyC.y) / gv.scale;
  check("glaze hotspot on body surface", glazeRel > 0.5 && glazeRel < 1.1,
    "rel=" + glazeRel.toFixed(3));
}

// 14. Labels clamp inside the canvas (incl. narrow canvas).
{
  const a = G.clampLabel(-50, -50, 40, 351, 347);
  const b = G.clampLabel(999, 999, 40, 351, 347);
  const c = G.clampLabel(10, 10, 400, 100, 50);
  check("label clamp in canvas",
    a.x >= 4 && a.y >= 10 && b.x + 40 <= 351 && b.y <= 347 - 6 && c.x === 4,
    JSON.stringify([a, b, c]));
}

// 15. Spout/handle fade at side profile; back-facing side is behind body.
{
  const D = Math.PI / 180;
  check("side alpha fades at profile",
    G.sideAlpha(0) === 1 && G.sideAlpha(90 * D) === 0 && G.sideAlpha(270 * D) === 0 &&
    G.sideAlpha(180 * D) === 1 && G.sideAlpha(80 * D) > 0 && G.sideAlpha(80 * D) < 0.5,
    "alpha80=" + G.sideAlpha(80 * D).toFixed(3));
  const tip = G.spoutShape(0).tip;
  check("spout depth order by yaw",
    G.sideDepth(tip, 45 * D) < 0 && G.sideDepth(tip, 225 * D) > 0 &&
    G.sideDepth(G.handleAnchor(0), 45 * D) > 0 && G.sideDepth(G.handleAnchor(0), 225 * D) < 0);
}

// 16. Handle arc is continuous through 90deg (no flip jump), width
// foreshortens to near zero at the profile.
{
  let maxJump = 0, prev = null;
  for (let deg = 89; deg <= 91.001; deg += 0.05) {
    const v = G.fitView(800, 560, { yaw: deg * Math.PI / 180, pitch: 0.28, zoom: 1, explode: 0 });
    const pts = G.handleShape(0).map(p => G.project(p, v));
    if (prev) pts.forEach((p, i) => { maxJump = Math.max(maxJump, Math.hypot(p.x - prev[i].x, p.y - prev[i].y)); });
    prev = pts;
  }
  const widthAt = deg => {
    const v = G.fitView(800, 560, { yaw: deg * Math.PI / 180, pitch: 0.28, zoom: 1, explode: 0 });
    const xs = G.handleShape(0).map(p => G.project(p, v).x);
    return Math.max(...xs) - Math.min(...xs);
  };
  check("handle continuous through 90deg", maxJump < 1 && widthAt(90) < widthAt(0) * 0.05,
    "maxJump=" + maxJump.toFixed(3) + "px/0.05deg width0=" + widthAt(0).toFixed(1) +
    " width90=" + widthAt(90).toFixed(1));
}

// 17. Overlapping hotspots declutter to a clickable minimum spacing,
// staying inside the phone canvas at every yaw/pitch.
{
  let minDist = Infinity, inCanvas = true;
  for (let yaw = 0; yaw < 360; yaw += 5) {
    for (const pitch of [-0.55, -0.37, 0, 0.02, 0.28, 0.75]) {
      for (const e of [0, 1]) {
        const v = G.fitView(351, 347, { yaw: yaw * Math.PI / 180, pitch, zoom: 1, explode: e });
        const pts = G.declutterHotspots(
          G.HOTSPOTS.map(h => G.hotspotScreen(h, v, e, 0)), 351, 347, 30);
        pts.forEach(p => { if (p.x < 0 || p.x > 351 || p.y < 0 || p.y > 347) inCanvas = false; });
        for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) {
          minDist = Math.min(minDist, Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y));
        }
      }
    }
  }
  check("hotspot declutter min spacing (phone sweep)", minDist >= 28 && inCanvas,
    "minDist=" + minDist.toFixed(1) + "px");
}

// 18. Fitted-view口径 for lid rise (actual canvas, fit applied), stated
// alongside the fixed-view 195.4px figure in rubric/README.
for (const [w, h, minRise] of [[800, 560, 25], [351, 347, 18]]) {
  const va = G.fitView(w, h, { yaw: 0.6, pitch: 0.28, zoom: 1, explode: 0 });
  const vb = G.fitView(w, h, { yaw: 0.6, pitch: 0.28, zoom: 1, explode: 1 });
  const rise = G.hotspotScreen(G.HOTSPOTS[0], va, 0).y - G.hotspotScreen(G.HOTSPOTS[0], vb, 1).y;
  check("lid rise fitted view " + w + "x" + h, rise > minRise, "rise=" + rise.toFixed(1) + "px");
}

// 19. Pointer tracker: second finger ignored, cancel/lost-capture ends
// drag without click, tap still clicks.
{
  const tr = G.createPointerTracker();
  const seq = [];
  seq.push(tr.down(1, 100, 100) === true);
  seq.push(tr.down(2, 200, 200) === false);          // second finger rejected
  seq.push(tr.move(2, 260, 200) === null);           // cannot rotate scene
  const mv = tr.move(1, 130, 110);
  seq.push(mv && mv.dx === 30 && mv.dy === 10);
  seq.push(tr.cancel(1) === true && !tr.active());   // pointercancel
  seq.push(tr.up(1) === null);                       // no click after cancel
  seq.push(tr.down(3, 50, 50) === true);
  const tap = tr.up(3);
  seq.push(tap && tap.click === true);               // tap clicks
  seq.push(tr.down(4, 0, 0) === true);
  tr.move(4, 80, 0);
  const drag = tr.up(4);
  seq.push(drag && drag.click === false);            // drag does not click
  check("pointer tracker single-pointer + cancel", seq.every(Boolean));
}

// 20. Tiny-canvas guard: fit/scale stay finite and positive.
{
  let ok = true;
  for (const [w, h] of [[20, 20], [8, 8], [1, 100], [100, 1], [31, 31]]) {
    const v = G.fitView(w, h, { yaw: 0, pitch: 0.28, zoom: 1, explode: 1 });
    ok = ok && Number.isFinite(v.fit + v.scale + v.cx + v.cy) && v.fit > 0 && v.scale > 0;
  }
  check("tiny canvas fit guard", ok);
}

console.log(failures === 0 ? "ALL TESTS PASSED" : failures + " TEST(S) FAILED");
process.exit(failures === 0 ? 0 : 1);
