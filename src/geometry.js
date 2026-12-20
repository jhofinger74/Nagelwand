const EPSILON = 1e-9;

export function toRadians(degrees) {
  return degrees * Math.PI / 180;
}

export function distance(a, b) {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function cross(a, b) {
  return a.x * b.y - a.y * b.x;
}

function cleanPoints(points) {
  const cleaned = [];
  for (const point of points) {
    const previous = cleaned.at(-1);
    if (!previous || distance(previous, point) > EPSILON) {
      cleaned.push({ x: point.x, y: point.y });
    }
  }
  if (cleaned.length > 1 && distance(cleaned[0], cleaned.at(-1)) <= EPSILON) {
    cleaned.pop();
  }
  return cleaned;
}

export function polygonSignedArea(polygon) {
  let sum = 0;
  for (let index = 0; index < polygon.length; index += 1) {
    const current = polygon[index];
    const next = polygon[(index + 1) % polygon.length];
    sum += current.x * next.y - next.x * current.y;
  }
  return sum / 2;
}

export function polygonArea(polygon) {
  return Math.abs(polygonSignedArea(polygon));
}

export function measurePolygon(polygon) {
  let signedArea = 0;
  let x = 0;
  let y = 0;
  for (let index = 0; index < polygon.length; index += 1) {
    const current = polygon[index];
    const next = polygon[(index + 1) % polygon.length];
    const factor = current.x * next.y - next.x * current.y;
    signedArea += factor;
    x += (current.x + next.x) * factor;
    y += (current.y + next.y) * factor;
  }
  signedArea /= 2;
  if (Math.abs(signedArea) <= EPSILON) {
    return { area: 0, centroid: { x: 0, y: 0 } };
  }
  return {
    area: Math.abs(signedArea),
    centroid: { x: x / (6 * signedArea), y: y / (6 * signedArea) }
  };
}

function clipPolygonAtX(polygon, bound, keepGreater) {
  if (polygon.length === 0) {
    return [];
  }
  const result = [];
  for (let index = 0; index < polygon.length; index += 1) {
    const current = polygon[index];
    const next = polygon[(index + 1) % polygon.length];
    const currentInside = keepGreater ? current.x >= bound : current.x <= bound;
    const nextInside = keepGreater ? next.x >= bound : next.x <= bound;
    if (currentInside) {
      result.push(current);
    }
    if (currentInside !== nextInside && Math.abs(next.x - current.x) > EPSILON) {
      const ratio = (bound - current.x) / (next.x - current.x);
      result.push({
        x: bound,
        y: current.y + ratio * (next.y - current.y)
      });
    }
  }
  return cleanPoints(result);
}

export function clipPolygonToStrip(polygon, xMin, xMax) {
  const lower = clipPolygonAtX(polygon, xMin, true);
  return clipPolygonAtX(lower, xMax, false);
}

function onSegment(point, start, end) {
  return point.x >= Math.min(start.x, end.x) - EPSILON
    && point.x <= Math.max(start.x, end.x) + EPSILON
    && point.y >= Math.min(start.y, end.y) - EPSILON
    && point.y <= Math.max(start.y, end.y) + EPSILON;
}

function segmentsIntersect(a, b, c, d) {
  const ab = { x: b.x - a.x, y: b.y - a.y };
  const cd = { x: d.x - c.x, y: d.y - c.y };
  const ac = { x: c.x - a.x, y: c.y - a.y };
  const ad = { x: d.x - a.x, y: d.y - a.y };
  const ca = { x: a.x - c.x, y: a.y - c.y };
  const cb = { x: b.x - c.x, y: b.y - c.y };
  const o1 = cross(ab, ac);
  const o2 = cross(ab, ad);
  const o3 = cross(cd, ca);
  const o4 = cross(cd, cb);
  if (((o1 > EPSILON && o2 < -EPSILON) || (o1 < -EPSILON && o2 > EPSILON))
    && ((o3 > EPSILON && o4 < -EPSILON) || (o3 < -EPSILON && o4 > EPSILON))) {
    return true;
  }
  if (Math.abs(o1) <= EPSILON && onSegment(c, a, b)) return true;
  if (Math.abs(o2) <= EPSILON && onSegment(d, a, b)) return true;
  if (Math.abs(o3) <= EPSILON && onSegment(a, c, d)) return true;
  if (Math.abs(o4) <= EPSILON && onSegment(b, c, d)) return true;
  return false;
}

export function isSimplePolygon(polygon) {
  const count = polygon.length;
  if (count < 3) return false;
  for (let first = 0; first < count; first += 1) {
    const a = polygon[first];
    const b = polygon[(first + 1) % count];
    for (let second = first + 1; second < count; second += 1) {
      if ((second + 1) % count === first || (first + 1) % count === second) continue;
      const c = polygon[second];
      const d = polygon[(second + 1) % count];
      if (segmentsIntersect(a, b, c, d)) return false;
    }
  }
  return true;
}

export function segmentIntersectionPoint(a, b, c, d) {
  const r = { x: b.x - a.x, y: b.y - a.y };
  const s = { x: d.x - c.x, y: d.y - c.y };
  const denominator = cross(r, s);
  if (Math.abs(denominator) <= EPSILON) return null;
  const offset = { x: c.x - a.x, y: c.y - a.y };
  const t = cross(offset, s) / denominator;
  const u = cross(offset, r) / denominator;
  if (t < -EPSILON || t > 1 + EPSILON || u < -EPSILON || u > 1 + EPSILON) {
    return null;
  }
  return {
    point: { x: a.x + t * r.x, y: a.y + t * r.y },
    t,
    u
  };
}

function positiveAngle(angle) {
  const fullCircle = 2 * Math.PI;
  return ((angle % fullCircle) + fullCircle) % fullCircle;
}

function createArc(center, radius, startAngle, endAngle, direction, segments) {
  const delta = direction > 0
    ? positiveAngle(endAngle - startAngle)
    : -positiveAngle(startAngle - endAngle);
  const points = [];
  for (let index = 0; index <= segments; index += 1) {
    const angle = startAngle + delta * index / segments;
    points.push({
      x: center.x + radius * Math.cos(angle),
      y: center.y + radius * Math.sin(angle)
    });
  }
  return points;
}

function arcLength(arc) {
  let length = 0;
  for (let index = 1; index < arc.length; index += 1) {
    length += distance(arc[index - 1], arc[index]);
  }
  return length;
}

function arcViolation(arc, crestX, height) {
  let violation = 0;
  for (const point of arc) {
    if (point.y > height) {
      violation = Math.max(violation, point.y - height);
    }
    const minimumX = point.y >= 0 && point.y <= height ? crestX * point.y / height : 0;
    if (point.x < minimumX) {
      violation = Math.max(violation, minimumX - point.x);
    }
  }
  return violation;
}

export function buildSlidingMass({ height, wallAngle, center }) {
  const toe = { x: 0, y: 0 };
  const angle = toRadians(wallAngle);
  const crest = {
    x: Math.abs(wallAngle - 90) <= EPSILON ? 0 : height / Math.tan(angle),
    y: height
  };
  const radius = distance(center, toe);
  if (radius <= EPSILON) {
    throw new Error('Der Kreismittelpunkt darf nicht im Wandfuß liegen.');
  }
  const verticalDistance = height - center.y;
  const discriminant = radius * radius - verticalDistance * verticalDistance;
  if (discriminant < -EPSILON) {
    throw new Error('Der Gleitkreis erreicht die Geländeoberkante nicht.');
  }
  const root = Math.sqrt(Math.max(0, discriminant));
  const exitCandidates = [center.x - root, center.x + root]
    .filter((x) => x > crest.x + EPSILON)
    .sort((a, b) => a - b);
  if (exitCandidates.length === 0) {
    throw new Error('Der Gleitkreis hat keinen gültigen Austrittspunkt hinter der Wandkrone.');
  }
  const toeAngle = Math.atan2(toe.y - center.y, toe.x - center.x);
  const candidates = [];
  for (const exitX of exitCandidates) {
    const exit = { x: exitX, y: height };
    const exitAngle = Math.atan2(exit.y - center.y, exit.x - center.x);
    for (const direction of [1, -1]) {
      const arc = createArc(center, radius, exitAngle, toeAngle, direction, 256);
      const polygon = cleanPoints([toe, crest, ...arc.slice(0, -1)]);
      const violation = arcViolation(arc, crest.x, height);
      const area = polygonArea(polygon);
      if (violation <= 1e-6 && area > EPSILON && isSimplePolygon(polygon)) {
        candidates.push({ toe, crest, exit, center, radius, polygon, arc, arcLength: arcLength(arc) });
      }
    }
  }
  candidates.sort((a, b) => a.arcLength - b.arcLength || a.exit.x - b.exit.x);
  if (candidates.length === 0) {
    throw new Error('Für diesen Kreismittelpunkt wurde keine gültige Gleitfläche innerhalb des Bodenkörpers gefunden.');
  }
  const { arcLength: selectedArcLength, ...selected } = candidates[0];
  return { ...selected, arcLength: selectedArcLength };
}

export function clipArcSegmentsToStrip(arc, xMin, xMax) {
  const segments = [];
  for (let index = 1; index < arc.length; index += 1) {
    const a = arc[index - 1];
    const b = arc[index];
    const dx = b.x - a.x;
    let lower = 0;
    let upper = 1;
    if (Math.abs(dx) <= EPSILON) {
      if (a.x < xMin || a.x > xMax) continue;
    } else {
      const first = (xMin - a.x) / dx;
      const second = (xMax - a.x) / dx;
      lower = Math.max(0, Math.min(first, second));
      upper = Math.min(1, Math.max(first, second));
      if (lower > upper + EPSILON) continue;
    }
    lower = Math.max(0, Math.min(1, lower));
    upper = Math.max(0, Math.min(1, upper));
    const start = { x: a.x + lower * dx, y: a.y + lower * (b.y - a.y) };
    const end = { x: a.x + upper * dx, y: a.y + upper * (b.y - a.y) };
    const length = distance(start, end);
    if (length > EPSILON) {
      segments.push({
        start,
        end,
        length,
        midpoint: { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 }
      });
    }
  }
  return segments;
}

export function getBounds(points) {
  if (points.length === 0) {
    return { minX: 0, maxX: 0, minY: 0, maxY: 0 };
  }
  return points.reduce((bounds, point) => ({
    minX: Math.min(bounds.minX, point.x),
    maxX: Math.max(bounds.maxX, point.x),
    minY: Math.min(bounds.minY, point.y),
    maxY: Math.max(bounds.maxY, point.y)
  }), { minX: points[0].x, maxX: points[0].x, minY: points[0].y, maxY: points[0].y });
}
