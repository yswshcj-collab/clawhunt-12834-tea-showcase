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
check("lid hotspot rises when exploded", lid1.y < lid0.y - 50,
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

console.log(failures === 0 ? "ALL TESTS PASSED" : failures + " TEST(S) FAILED");
process.exit(failures === 0 ? 0 : 1);
