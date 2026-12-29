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

  var HOTSPOTS = [
    { id: "lid-knob", layer: "lid", label: "壶盖钮", point: [0, 1.28, 0],
      text: "壶盖钮：手工捏塑的星点钮，隔热且便于单手提起，盖沿与壶口研磨贴合。" },
    { id: "filter", layer: "filter", label: "茶滤网", point: [0.42, 0.72, 0.18],
      text: "茶滤网：316 不锈钢细密滤网，可整层取出清洗，茶汤流速均匀不堵叶。" },
    { id: "spout", layer: "body", label: "壶嘴", point: [1.05, 0.42, 0],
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

  function hotspotWorld(h, explode) {
    return [h.point[0], h.point[1] + layerOffset(h.layer, explode), h.point[2]];
  }

  function hotspotScreen(h, view, explode) {
    return project(hotspotWorld(h, explode), view);
  }

  // Spout outline in world coordinates (same source the renderer draws and
  // the tests check). Projecting these points makes the drawn spout follow
  // yaw exactly like the spout hotspot at [1.05, 0.42, 0]: at yaw=180deg
  // both land on the left of the body centre.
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

  // View that keeps the whole scene inside a width x height canvas at
  // zoom <= 1: as explode grows, the scene scales down just enough and
  // shifts down so the raised lid, its hotspot, the ring and the cups all
  // stay in frame. Zooming past 1 is a deliberate user action and may
  // overflow, so the fit guarantee is computed at min(zoom, 1).
  function fitView(width, height, opts) {
    var pitch = opts.pitch, explode = clampExplode(opts.explode || 0);
    var fitZoom = Math.min(opts.zoom || 1, 1);
    var baseScale = Math.min(width, height) * 0.30;
    var margin = 16;
    // Highest scene point: lid-knob hotspot + bob + hotspot pulse radius.
    var yTop = 1.28 + layerOffset("lid", explode) + 0.26;
    // Lowest scene point: star ring / shadow plane.
    var yBottom = -1.30;
    function dyFromCentre(worldY) {
      var y2 = worldY * Math.cos(pitch);
      var z2 = worldY * Math.sin(pitch);
      return y2 * baseScale * fitZoom * (1 + z2 * 0.08);
    }
    var dyTop = dyFromCentre(yTop);
    var dyBottom = -dyFromCentre(yBottom);
    // Widest scene extent: star ring radius 1.62 / cups at 1.55 + cup body.
    var dxExtent = 1.78 * baseScale * fitZoom * 1.05;
    var fit = Math.min(
      1,
      (height - margin * 2) / (dyTop + dyBottom),
      (width - margin * 2) / (dxExtent * 2)
    );
    var cyLo = margin + fit * dyTop;
    var cyHi = height - margin - fit * dyBottom;
    var cy = clamp(height * 0.52, cyLo, Math.max(cyLo, cyHi));
    return {
      yaw: opts.yaw, pitch: pitch, zoom: opts.zoom || 1,
      scale: baseScale * fit, cx: width / 2, cy: cy, fit: fit
    };
  }

  // Nearest hotspot within radius px, or null. Front-most wins ties.
  function pickHotspot(screenPoints, mx, my, radius) {
    var best = null;
    for (var i = 0; i < screenPoints.length; i++) {
      var p = screenPoints[i];
      var d = Math.hypot(p.x - mx, p.y - my);
      if (d <= radius && (!best || d < best.d || (d === best.d && p.depth > best.p.depth))) {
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
    clamp: clamp, clampPitch: clampPitch, clampZoom: clampZoom, clampExplode: clampExplode,
    project: project, layerOffset: layerOffset, layerGap: layerGap,
    hotspotWorld: hotspotWorld, hotspotScreen: hotspotScreen,
    spoutShape: spoutShape, handleAnchor: handleAnchor, fitView: fitView,
    pickHotspot: pickHotspot, lightFactor: lightFactor, shade: shade
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.TeaGeometry = api;
})(typeof window !== "undefined" ? window : globalThis);
