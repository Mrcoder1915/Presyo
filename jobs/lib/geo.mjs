const rings = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates);

function ringArea(ring) {
  let a = 0, x = 0, y = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const f = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
    a += f;
    x += (ring[j][0] + ring[i][0]) * f;
    y += (ring[j][1] + ring[i][1]) * f;
  }
  return { area: a / 2, cx: x / (3 * a), cy: y / (3 * a) };
}

/** Centre of the largest part, so island towns do not land in the sea between parts. */
export function centroid(g) {
  const parts = rings(g).map((p) => ringArea(p[0])).filter((p) => p.area !== 0);
  if (!parts.length) return rings(g)[0][0][0];
  const big = parts.sort((a, b) => Math.abs(b.area) - Math.abs(a.area))[0];
  return [big.cx, big.cy];
}

export function areaKm2(g) {
  return rings(g).reduce((s, p) => s + Math.abs(ringArea(p[0]).area), 0) * 111 * 111;
}

function inRing(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function pointInGeometry(x, y, g) {
  return rings(g).some(([outer, ...holes]) => inRing(x, y, outer) && !holes.some((h) => inRing(x, y, h)));
}

export function haversineM(lat1, lng1, lat2, lng2) {
  const rad = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * rad) / 2) ** 2
    + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lng2 - lng1) * rad) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(a));
}
