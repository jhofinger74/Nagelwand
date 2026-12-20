import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSlidingMass,
  clipPolygonToStrip,
  getBounds,
  measurePolygon,
  polygonArea
} from '../src/geometry.js';

const verticalWall = {
  height: 8,
  wallAngle: 90,
  center: { x: 4, y: 4 }
};

test('Gleitkreis durch den Wandfuß wird mit Austritt an der Geländeoberkante gebildet', () => {
  const geometry = buildSlidingMass(verticalWall);
  assert.ok(Math.abs(geometry.radius - Math.sqrt(32)) < 1e-9);
  assert.ok(Math.abs(geometry.exit.x - 8) < 1e-9);
  assert.equal(geometry.exit.y, 8);
  assert.ok(geometry.arcLength > 0);
  assert.ok(polygonArea(geometry.polygon) > 0);
  for (const point of geometry.arc) {
    assert.ok(point.y <= verticalWall.height + 1e-6);
    assert.ok(point.x >= -1e-6);
  }
});

test('Vertikale Lamellen erhalten die Fläche des Gleitkörpers', () => {
  const geometry = buildSlidingMass(verticalWall);
  const bounds = getBounds(geometry.polygon);
  const count = 40;
  const width = (bounds.maxX - bounds.minX) / count;
  let area = 0;
  for (let index = 0; index < count; index += 1) {
    const xMin = bounds.minX + index * width;
    const xMax = index === count - 1 ? bounds.maxX : xMin + width;
    area += measurePolygon(clipPolygonToStrip(geometry.polygon, xMin, xMax)).area;
  }
  assert.ok(Math.abs(area - polygonArea(geometry.polygon)) < 1e-6);
});

test('Ein zu kleiner Kreis erreicht die Geländeoberkante nicht', () => {
  assert.throws(
    () => buildSlidingMass({ height: 8, wallAngle: 90, center: { x: 0.1, y: 0.1 } }),
    /Geländeoberkante/
  );
});

test('Ein Kreis ohne Austritt hinter der Wandkrone wird abgelehnt', () => {
  assert.throws(
    () => buildSlidingMass({ height: 8, wallAngle: 90, center: { x: -4, y: 4 } }),
    /Austrittspunkt/
  );
});

test('Auch eine geneigte Wand erzeugt einen geschlossenen Gleitkörper', () => {
  const geometry = buildSlidingMass({ height: 8, wallAngle: 60, center: { x: 8, y: 4 } });
  assert.ok(geometry.crest.x > 0);
  assert.ok(geometry.exit.x > geometry.crest.x);
  assert.ok(polygonArea(geometry.polygon) > 0);
});
