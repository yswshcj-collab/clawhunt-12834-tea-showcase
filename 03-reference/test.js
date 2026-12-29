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
  // 6px rotation deadzone: delta is the excess beyond 6px along the drag
  // vector (dist=31.6, factor=(31.6-6)/31.6=0.81, dx=24.3, dy=8.1).
  seq.push(mv && Math.abs(mv.dx - 24.3) < 0.2 && Math.abs(mv.dy - 8.1) < 0.2 && mv.rotating);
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

// 21. Regression round 3 P1: exploded, pitch=0.75, clicking the filter
// centre hits the filter hotspot at the side profiles too. Uses the
// final decluttered display coordinates (what app.js picks from), with
// hotspotMeta: filter pinned, faded spout/handle move aside. Previously
// yaw 84-96deg picked spout and 263-276deg picked handle.
{
  const D = Math.PI / 180;
  for (const [w, h] of [[800, 560], [351, 347]]) {
    let bad = [];
    for (const [lo, hi] of [[80, 100], [260, 280]]) {
      for (let yaw = lo; yaw <= hi; yaw += 2) {
        const v = G.fitView(w, h, { yaw: yaw * D, pitch: 0.75, zoom: 1, explode: 1 });
        const disp = G.declutterHotspots(
          G.HOTSPOTS.map(hs => G.hotspotScreen(hs, v, 1, 0)), w, h, 30,
          { meta: G.hotspotMeta(yaw * D, 1) });
        const fc = G.project(G.partCentreWorld(G.HOTSPOTS[1], 1, 0), v);
        const hit = G.pickHotspot(disp, fc.x, fc.y, 26);
        if (!hit || hit.index !== 1) bad.push(yaw + ":" + (hit ? G.HOTSPOTS[hit.index].id : "null"));
      }
    }
    check("filter centre pick at side profiles " + w + "x" + h, bad.length === 0,
      bad.length ? "bad=" + bad.join(",") : "yaw80-100+260-280 step2 all filter");
  }
  // Every hotspot display centre picks itself (faded ones included:
  // declutter spacing 30 > pick radius 26, so no visible rival in range).
  let badSelf = 0;
  for (const [w, h] of [[800, 560], [351, 347]]) {
    for (let yaw = 0; yaw < 360; yaw += 10) {
      for (const pitch of [-0.55, 0.28, 0.75]) {
        for (const e of [0, 1]) {
          const v = G.fitView(w, h, { yaw: yaw * Math.PI / 180, pitch, zoom: 1, explode: e });
          const disp = G.declutterHotspots(
            G.HOTSPOTS.map(hs => G.hotspotScreen(hs, v, e, 0)), w, h, 30,
            { meta: G.hotspotMeta(yaw * Math.PI / 180, e) });
          disp.forEach((p, i) => {
            const hit = G.pickHotspot(disp, p.x, p.y, 26);
            if (!hit || hit.index !== i) badSelf++;
          });
        }
      }
    }
  }
  check("hotspot centre picks itself (sweep)", badSelf === 0, "bad=" + badSelf);
}

// 22. Regression round 3 P1: micro-drag cannot swap the pick.
// 351x347 exploded yaw=269.7 pitch=0.02: press spout hotspot, move 1px,
// release -> still spout, no rotation emitted. Declutter direction is
// kept across anchor crossings (chained prev), drag past 6px rotates.
{
  const D = Math.PI / 180;
  const sceneAt = (yawDeg, prev) => {
    const v = G.fitView(351, 347, { yaw: yawDeg * D, pitch: 0.02, zoom: 1, explode: 1 });
    return G.declutterHotspots(
      G.HOTSPOTS.map(hs => G.hotspotScreen(hs, v, 1, 0)), 351, 347, 30,
      { meta: G.hotspotMeta(yawDeg * D, 1), prev: prev || null });
  };
  const disp0 = sceneAt(269.7, null);
  const tr = G.createPointerTracker();
  const press = G.pickHotspot(disp0, disp0[2].x, disp0[2].y, 26);
  tr.down(1, disp0[2].x, disp0[2].y, press.index);
  const mv1 = tr.move(1, disp0[2].x + 1, disp0[2].y);
  const up1 = tr.up(1);
  check("1px tremor: no rotation, release picks pressed hotspot",
    mv1.dx === 0 && mv1.dy === 0 && !mv1.rotating &&
    up1.click && up1.pressIndex === 2,
    "press=" + G.HOTSPOTS[press.index].label + " release=" + G.HOTSPOTS[up1.pressIndex].label);
  let prev = null, maxJump = 0;
  for (const [lo, hi] of [[265, 275], [85, 95]]) {
    prev = null;
    for (let yaw = lo; yaw <= hi + 1e-9; yaw += 0.1) {
      const disp = sceneAt(yaw, prev);
      if (prev) disp.forEach((p, i) => {
        maxJump = Math.max(maxJump, Math.hypot(p.x - prev[i].x, p.y - prev[i].y));
      });
      prev = disp;
    }
  }
  check("declutter direction continuous through crossings", maxJump < 2,
    "maxJump=" + maxJump.toFixed(2) + "px/0.1deg (was 30.25px in 1px drag)");
  // Synthetic crossing: anchors swap sides, prev direction must hold.
  const prevPair = [{ x: 85, y: 100 }, { x: 115, y: 100 }];
  const crossed = G.declutterHotspots(
    [{ x: 102, y: 100, depth: 0, scale: 1 }, { x: 99, y: 100, depth: 0, scale: 1 }],
    351, 347, 30, { prev: prevPair });
  check("crossed anchors keep prev separation direction",
    crossed[0].x < crossed[1].x &&
    Math.abs(crossed[0].x - 85) < 6 && Math.abs(crossed[1].x - 115) < 6,
    "disp=" + crossed.map(p => p.x.toFixed(1)).join(","));
  const tr2 = G.createPointerTracker();
  tr2.down(1, 100, 100, 2);
  const under = tr2.move(1, 105, 100);
  const over = tr2.move(1, 120, 100);
  const up2 = tr2.up(1);
  check("drag past 6px rotates and does not click",
    under.dx === 0 && over.dx === 14 && over.rotating && !up2.click,
    "under6 dx=" + under.dx + " at20 dx=" + over.dx);
}

// 23. Regression round 3 P2: layer labels never cover a hotspot centre.
// Failing scene was phone explode=0.5 yaw=224 pitch=0.72 (filter label
// covered the handle dot); sweep all three labels on the phone canvas.
{
  const labelBoxAt = (w, h, yawDeg, pitch, e) => {
    const v = G.fitView(w, h, { yaw: yawDeg * Math.PI / 180, pitch, zoom: 1, explode: e });
    const disp = G.declutterHotspots(
      G.HOTSPOTS.map(hs => G.hotspotScreen(hs, v, e, 0)), w, h, 30,
      { meta: G.hotspotMeta(yawDeg * Math.PI / 180, e) });
    const centre = G.project([0, 0, 0], v);
    const anchors = [
      [G.project([0, 0.62 + G.layerOffset("filter", e), 0], v), 0.62, 0],
      [G.project([0, 0.92 + G.layerOffset("lid", e), 0], v), 0.66, -0.10],
      [centre, 1.05, 0.35]
    ];
    return anchors.map(([a, dx, dy]) => {
      const pos = G.clampLabel(a.x + centre.scale * dx, a.y + centre.scale * dy, 39, w, h);
      return G.avoidLabelBox({ x: pos.x - 4, y: pos.y - 13, w: 47, h: 18 }, disp, w, h);
    }).map(box => ({ box, disp }));
  };
  const covers = ({ box, disp }) => disp.some(p =>
    p.x >= box.x - 2 && p.x <= box.x + box.w + 2 &&
    p.y >= box.y - 2 && p.y <= box.y + box.h + 2);
  const sceneBoxes = labelBoxAt(351, 347, 224, 0.72, 0.5);
  check("filter label avoids handle hotspot (yaw224 scene)",
    !sceneBoxes.some(covers),
    "filterLabelBox x=" + sceneBoxes[0].box.x.toFixed(1) +
    " handle x=" + sceneBoxes[0].disp[3].x.toFixed(1));
  let bad = 0, total = 0;
  for (let yaw = 0; yaw < 360; yaw += 10) {
    for (const pitch of [0, 0.28, 0.72, 0.75]) {
      for (const e of [0.5, 1]) {
        for (const item of labelBoxAt(351, 347, yaw, pitch, e)) {
          total++;
          const b = item.box;
          if (covers(item) || b.x < 0 || b.y < 0 || b.x + b.w > 351 || b.y + b.h > 347) bad++;
        }
      }
    }
  }
  check("labels avoid hotspot centres (phone sweep)", bad === 0,
    "bad=" + bad + "/" + total);
}

// 24/25. Regression round 3 P2: handle upper endpoint attaches to the
// body silhouette and the spout hotspot sits inside the spout outline.
// Threshold: inside the outline, or within 6px of it (stroke covers).
{
  const distSeg = (px, py, a, b) => {
    const vx = b[0] - a[0], vy = b[1] - a[1], den = vx * vx + vy * vy;
    const t = den ? Math.max(0, Math.min(1, ((px - a[0]) * vx + (py - a[1]) * vy) / den)) : 0;
    return Math.hypot(px - (a[0] + vx * t), py - (a[1] + vy * t));
  };
  const insidePoly = (px, py, poly) => {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
      if (((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / (yj - yi) + xi)) c = !c;
    }
    return c;
  };
  const distToPoly = (px, py, poly) => {
    let d = Infinity;
    for (let i = 0; i < poly.length; i++) {
      d = Math.min(d, distSeg(px, py, poly[i], poly[(i + 1) % poly.length]));
    }
    return d;
  };
  // Body silhouette polygon, mirroring app.js drawTeapot constants.
  const bez = (p0, c1, c2, p1, t) => {
    const u = 1 - t;
    return [u*u*u*p0[0] + 3*u*u*t*c1[0] + 3*u*t*t*c2[0] + t*t*t*p1[0],
            u*u*u*p0[1] + 3*u*u*t*c1[1] + 3*u*t*t*c2[1] + t*t*t*p1[1]];
  };
  const quad = (p0, c, p1, t) => {
    const u = 1 - t;
    return [u*u*p0[0] + 2*u*t*c[0] + t*t*p1[0], u*u*p0[1] + 2*u*t*c[1] + t*t*p1[1]];
  };
  const v = G.fitView(800, 560, { yaw: 0, pitch: 0.28, zoom: 1, explode: 0 });
  const centre = G.project([0, 0, 0], v), s = centre.scale;
  const A = [-0.52, -0.62], B = [-0.55, 0.82], C = [0.55, 0.82], Dd = [0.52, -0.62];
  const body = [];
  for (let i = 0; i <= 40; i++) body.push(bez(A, [-1.02, -0.3], [-0.98, 0.55], B, i / 40));
  for (let i = 1; i <= 20; i++) body.push(quad(B, [0, 0.98], C, i / 20));
  for (let i = 1; i <= 40; i++) body.push(bez(C, [0.98, 0.55], [1.02, -0.3], Dd, i / 40));
  for (let i = 1; i <= 20; i++) body.push(quad(Dd, [0, -0.78], A, i / 20));
  const bodyPx = body.map(p => [centre.x + p[0] * s, centre.y + p[1] * s]);
  const hp = G.handleShape(0).map(p => G.project(p, v));
  const upper = hp[0];
  const upperDist = distToPoly(upper.x, upper.y, bodyPx);
  check("handle upper endpoint attached to body (inside or <=6px)",
    insidePoly(upper.x, upper.y, bodyPx) || upperDist <= 6,
    "inside=" + insidePoly(upper.x, upper.y, bodyPx) +
    " distToOutline=" + upperDist.toFixed(1) + "px (was 27.5px outside)");
  const sp = G.spoutShape(0);
  const quadW = (p0, c, p1, t) => {
    const q = quad(p0, c, p1, t); return [q[0], q[1], 0];
  };
  const outline = [];
  for (let i = 0; i <= 40; i++) outline.push(G.project(quadW(sp.baseTop, sp.ctrlTop, sp.tip, i / 40), v));
  for (let i = 1; i <= 40; i++) outline.push(G.project(quadW(sp.tip, sp.ctrlBottom, sp.baseBottom, i / 40), v));
  const outlinePx = outline.map(p => [p.x, p.y]);
  const hs = G.hotspotScreen(G.HOTSPOTS[2], v, 0);
  const hsDist = distToPoly(hs.x, hs.y, outlinePx);
  check("spout hotspot inside spout outline (or <=6px)",
    insidePoly(hs.x, hs.y, outlinePx) || hsDist <= 6,
    "inside=" + insidePoly(hs.x, hs.y, outlinePx) +
    " distToOutline=" + hsDist.toFixed(1) + "px (was 13.3px above outline)");
}

// 26. Actual drawn pulse margin (round 3 P2): sceneBounds' 10.0px worst
// margin is a boundary estimate including a 12px pad; the real pulse
// radius is at most 5+1.6+5=11.6px. Measure the decluttered display
// points' actual pulse edge margin on the phone canvas, exploded.
{
  let minMargin = Infinity, worst = "";
  for (let yaw = 0; yaw < 360; yaw += 2) {
    for (const pitch of [-0.55, -0.37, 0, 0.28, 0.75]) {
      for (const bob of [-G.BOB_AMP, G.BOB_AMP]) {
        const v = G.fitView(351, 347, { yaw: yaw * Math.PI / 180, pitch, zoom: 1, explode: 1 });
        const disp = G.declutterHotspots(
          G.HOTSPOTS.map(hs => G.hotspotScreen(hs, v, 1, bob)), 351, 347, 30,
          { meta: G.hotspotMeta(yaw * Math.PI / 180, 1) });
        disp.forEach((p, i) => {
          const m = Math.min(p.x - 11.6, 351 - p.x - 11.6, p.y - 11.6, 347 - p.y - 11.6);
          if (m < minMargin) {
            minMargin = m;
            worst = "yaw=" + yaw + " pitch=" + pitch + " " + G.HOTSPOTS[i].id;
          }
        });
      }
    }
  }
  check("actual pulse edge margin >= 8px (phone, exploded)", minMargin >= 8,
    "minMargin=" + minMargin.toFixed(2) + "px at " + worst +
    " (bounds estimate 10.0px incl. 12px pad)");
}

// 27. Regression round 4 (Astra recheck of af74f5d): P1 filter centre
// click dead at partial explode / zoomed (anchor was >26px from the
// ellipse centre), faded hotspot losing to a farther visible one;
// P2 declutter jumps at pitch 0.11 / -0.05 / 0.69 (was 21.17 / 12.48 /
// 42.14px per 0.1deg).
{
  const D = Math.PI / 180;
  const dispAt = (w, h, yawDeg, pitch, e, zoom, prev) => {
    const v = G.fitView(w, h, { yaw: yawDeg * D, pitch, explode: e, zoom });
    return {
      v,
      disp: G.declutterHotspots(
        G.HOTSPOTS.map(hs => G.hotspotScreen(hs, v, e, 0)), w, h, 30,
        { meta: G.hotspotMeta(yawDeg * D, e), prev: prev || null })
    };
  };
  // Exact failing scenes: 800x560 yaw18 explode25% pitch0.28/0.75 and
  // initial yaw explode100% zoom1.36 — centre click must hit filter.
  let badScenes = [];
  for (const [yaw, pitch, e, zoom] of
       [[18, 0.28, 0.25, 1], [18, 0.75, 0.25, 1], [34.38, 0.28, 1, 1.36]]) {
    const { v, disp } = dispAt(800, 560, yaw, pitch, e, zoom);
    const fc = G.project(G.partCentreWorld(G.HOTSPOTS[1], e, 0), v);
    const hit = G.pickHotspot(disp, fc.x, fc.y, 26);
    if (!hit || hit.index !== 1) badScenes.push(yaw + "/" + pitch + "/" + e + "/" + zoom);
  }
  check("filter centre pick at partial explode and zoom (Astra scenes)",
    badScenes.length === 0, badScenes.length ? "bad=" + badScenes.join(",") : "3/3 filter");
  // Sweep: anchor within 10px of ellipse centre, centre click hits
  // filter, at partial/full explode and zoom up to 1.9.
  let maxAnchorOff = 0, badSweep = 0;
  for (let yaw = 0; yaw < 360; yaw += 10) {
    for (const pitch of [0.28, 0.75]) {
      for (const e of [0.25, 1]) {
        for (const zoom of [1, 1.36, 1.9]) {
          const { v, disp } = dispAt(800, 560, yaw, pitch, e, zoom);
          const fc = G.project(G.partCentreWorld(G.HOTSPOTS[1], e, 0), v);
          maxAnchorOff = Math.max(maxAnchorOff,
            Math.hypot(disp[1].ox - fc.x, disp[1].oy - fc.y));
          const hit = G.pickHotspot(disp, fc.x, fc.y, 26);
          if (!hit || hit.index !== 1) badSweep++;
        }
      }
    }
  }
  check("filter anchor within 10px of ellipse centre (sweep)",
    maxAnchorOff <= 10, "maxOff=" + maxAnchorOff.toFixed(1) + "px");
  check("filter centre pick sweep explode/zoom", badSweep === 0, "bad=" + badSweep);
  // Nearest wins even when faded: phone exploded yaw90 pitch0.75,
  // click (173,129) is 4.37px from the faded spout dot, 25.83px from
  // the filter dot — must pick spout.
  const { disp: sideDisp } = dispAt(351, 347, 90, 0.75, 1, 1);
  const nearHit = G.pickHotspot(sideDisp, 173, 129, 26);
  check("nearest hotspot wins even when faded",
    nearHit && G.HOTSPOTS[nearHit.index].id === "spout",
    "pick=" + (nearHit ? G.HOTSPOTS[nearHit.index].id : "null"));
  // Continuity at the newly found pitches, both rotation directions.
  let maxJump = 0, minPair = Infinity;
  for (const [pitch, e, lo, hi] of
       [[0.11, 1, 85, 95], [-0.05, 1, 265, 275], [0.69, 0.5, 82, 92]]) {
    for (const [y0, y1] of [[lo, hi], [hi, lo]]) {
      let prev = null;
      const step = y1 > y0 ? 0.1 : -0.1;
      for (let yaw = y0; step > 0 ? yaw <= y1 + 1e-9 : yaw >= y1 - 1e-9; yaw += step) {
        const { disp } = dispAt(351, 347, yaw, pitch, e, 1, prev);
        if (prev) disp.forEach((p, i) => {
          maxJump = Math.max(maxJump, Math.hypot(p.x - prev[i].x, p.y - prev[i].y));
        });
        for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) {
          minPair = Math.min(minPair, Math.hypot(disp[i].x - disp[j].x, disp[i].y - disp[j].y));
        }
        prev = disp;
      }
    }
  }
  check("declutter continuous at pitch 0.11/-0.05/0.69 both directions",
    maxJump < 2 && minPair >= 28,
    "maxJump=" + maxJump.toFixed(2) + "px/0.1deg minPair=" + minPair.toFixed(1) +
    "px (was 21.17/12.48/42.14px)");
}

// 28. Regression round 5 (Astra recheck of 288fdb7): the temporal cap
// let fast drags collapse hotspot pairs to 1.9-7.8px (mispick: after
// a 16px/frame drag, filter/handle 2.16px apart, clicking the filter
// centre popped the handle). Hard spacing floor after the cap must
// keep every pair >= 28px during and after fast drags, while the
// slow-crossing continuity above stays intact.
{
  const simDrag = (w, h, pitch, e, pxPerFrame, dragFrames, afterFrames) => {
    let yaw = 0.6, prev = null, minPair = Infinity, badPick = 0;
    for (let f = 0; f < dragFrames + afterFrames; f++) {
      if (f < dragFrames) yaw += pxPerFrame * 0.01; // app: yaw += dx*0.01
      const bob = Math.sin((f / 60) * 1.4) * G.BOB_AMP;
      const v = G.fitView(w, h, { yaw, pitch, explode: e, zoom: 1 });
      const disp = G.declutterHotspots(
        G.HOTSPOTS.map(hs => G.hotspotScreen(hs, v, e, bob)), w, h, 30,
        { meta: G.hotspotMeta(yaw, e), prev });
      for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) {
        minPair = Math.min(minPair, Math.hypot(disp[i].x - disp[j].x, disp[i].y - disp[j].y));
      }
      if (f >= dragFrames) {
        const fc = G.project(G.partCentreWorld(G.HOTSPOTS[1], e, bob), v);
        const hit = G.pickHotspot(disp, fc.x, fc.y, 26);
        if (!hit || hit.index !== 1) badPick++;
      }
      prev = disp;
    }
    return { minPair, badPick };
  };
  let worstPair = Infinity, badPicks = 0;
  for (const px of [6, 10, 16, 20]) {
    for (const e of [0, 1]) {
      const r = simDrag(351, 347, 0.28, e, px, 30, 20);
      worstPair = Math.min(worstPair, r.minPair); badPicks += r.badPick;
    }
  }
  for (const [w, h, pitch, e, px] of
       [[351, 347, 0.13, 0, 6], [351, 347, 0.69, 0, 10], [800, 560, 0.11, 1, 10]]) {
    const r = simDrag(w, h, pitch, e, px, 30, 20);
    worstPair = Math.min(worstPair, r.minPair); badPicks += r.badPick;
  }
  check("fast drag keeps hotspot spacing >= 28px (6-20px/frame)",
    worstPair >= 28, "minPair=" + worstPair.toFixed(2) + "px (was 1.88-7.81px)");
  check("filter centre pick after fast drag release (20 frames)",
    badPicks === 0, "bad=" + badPicks);
  const mispick = simDrag(351, 347, -0.49, 0.75, 16, 8, 20);
  check("Astra mispick scene: spacing and filter pick after release",
    mispick.minPair >= 28 && mispick.badPick === 0,
    "minPair=" + mispick.minPair.toFixed(2) + "px badPick=" + mispick.badPick +
    " (was 2.16px, picked handle)");
}

// 29. Regression round 6 (Astra recheck of 35a4a70): cap + spacing
// floor could strand a hotspot far from its anchor after a fast drag
// at some zoom/pitch combos (94.94px / 96.65px off, still there 4-5s
// after release). Convergence glide must return every hotspot to the
// no-prev target layout within 300 frames, spacing >= 28px throughout.
{
  const simStranded = (w, h, pitch, e, zoom, px, dragFrames, afterFrames) => {
    let yaw = 0.6, prev = null, disp = null, minPair = Infinity, raw = null;
    for (let f = 0; f < dragFrames + afterFrames; f++) {
      if (f < dragFrames) yaw += px * 0.01;
      const bob = Math.sin((f / 60) * 1.4) * G.BOB_AMP;
      const v = G.fitView(w, h, { yaw, pitch, explode: e, zoom });
      raw = G.HOTSPOTS.map(hs => G.hotspotScreen(hs, v, e, bob));
      disp = G.declutterHotspots(raw, w, h, 30,
        { meta: G.hotspotMeta(yaw, e), prev });
      for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) {
        minPair = Math.min(minPair, Math.hypot(disp[i].x - disp[j].x, disp[i].y - disp[j].y));
      }
      prev = disp;
    }
    const target = G.declutterHotspots(raw, w, h, 30,
      { meta: G.hotspotMeta(yaw, e) });
    const maxTd = Math.max(...disp.map((p, i) =>
      Math.hypot(p.x - target[i].x, p.y - target[i].y)));
    return { minPair, maxTd };
  };
  const a = simStranded(448, 340, 0.5, 0.25, 0.6, 16, 20, 300);
  check("stranded hotspot reconverges scene A (448x340 zoom0.6)",
    a.maxTd <= 2 && a.minPair >= 28,
    "maxDistToTarget=" + a.maxTd.toFixed(2) + "px minPair=" + a.minPair.toFixed(2) +
    "px (was spout 94.94px off anchor after 300 frames)");
  const b = simStranded(800, 560, -0.49, 0.75, 1.9, 6, 20, 240);
  check("stranded hotspot reconverges scene B (800x560 zoom1.9)",
    b.maxTd <= 2 && b.minPair >= 28,
    "maxDistToTarget=" + b.maxTd.toFixed(2) + "px minPair=" + b.minPair.toFixed(2) +
    "px (was handle ~96px off anchor after 240 frames)");
}

// 30. Regression round 7 (Astra recheck of 93a4b7b): neighbouring
// parameters still equilibrated 51-65px from the target layout after
// 600 static frames. Static fallback: after ~100 still frames the
// layout snaps back to the no-prev target (renderer fades dots in).
// Check the three scenes at 120/300/600 frames after release.
{
  const simStatic = (w, h, pitch, e, zoom, px, dragFrames) => {
    let yaw = 0.6, prev = null, minPair = Infinity;
    const checks = {};
    for (let f = 0; f < dragFrames + 600; f++) {
      if (f < dragFrames) yaw += px * 0.01;
      const bob = Math.sin((f / 60) * 1.4) * G.BOB_AMP;
      const v = G.fitView(w, h, { yaw, pitch, explode: e, zoom });
      const raw = G.HOTSPOTS.map(hs => G.hotspotScreen(hs, v, e, bob));
      const disp = G.declutterHotspots(raw, w, h, 30, {
        meta: G.hotspotMeta(yaw, e), prev,
        stillFrames: f < dragFrames ? 0 : f - dragFrames
      });
      for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) {
        minPair = Math.min(minPair, Math.hypot(disp[i].x - disp[j].x, disp[i].y - disp[j].y));
      }
      if ([120, 300, 600].includes(f - dragFrames + 1)) {
        const target = G.declutterHotspots(raw, w, h, 30,
          { meta: G.hotspotMeta(yaw, e) });
        checks[f - dragFrames + 1] = Math.max(...disp.map((p, i) =>
          Math.hypot(p.x - target[i].x, p.y - target[i].y)));
      }
      prev = disp;
    }
    return { minPair, checks };
  };
  const scenes = [
    [800, 560, -0.49, 0.75, 1.9, 6, 17, "51.61px"],
    [800, 560, -0.488, 0.75, 1.9, 6, 18, "57.87px"],
    [448, 340, 0.11, 0.25, 0.6, 10, 19, "65.46px"]
  ];
  scenes.forEach(([w, h, pitch, e, zoom, px, drag, was], idx) => {
    const r = simStatic(w, h, pitch, e, zoom, px, drag);
    check("static fallback reconverges scene " + (idx + 1) +
          " (" + w + "x" + h + " pitch" + pitch + " zoom" + zoom + ")",
      r.checks[120] <= 2 && r.checks[300] <= 2 && r.checks[600] <= 2 &&
      r.minPair >= 28,
      "maxTd@120/300/600=" + [120, 300, 600].map(k => r.checks[k].toFixed(2)).join("/") +
      "px minPair=" + r.minPair.toFixed(2) + "px (was " + was + " at 300f)");
  });
}

console.log(failures === 0 ? "ALL TESTS PASSED" : failures + " TEST(S) FAILED");
process.exit(failures === 0 ? 0 : 1);
