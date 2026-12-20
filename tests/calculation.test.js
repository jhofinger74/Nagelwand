import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateStability, createExampleInput, validateInput } from '../src/calculation.js';

function inputWith(overrides = {}) {
  const base = createExampleInput();
  return {
    ...base,
    ...overrides,
    center: { ...base.center, ...(overrides.center ?? {}) }
  };
}

test('Das Beispiel liefert konsistente Momente und einen endlichen Sicherheitsbeiwert', () => {
  const result = calculateStability(createExampleInput());
  assert.ok(Number.isFinite(result.factorOfSafety));
  assert.ok(result.factorOfSafety > 0);
  assert.equal(result.slices.length, 40);
  assert.ok(result.nailResistanceMoment > 0);
  assert.ok(Math.abs(result.totalResistanceMoment - result.soilResistanceMoment - result.nailResistanceMoment) < 1e-9);
  assert.ok(Math.abs(result.factorOfSafety - result.totalResistanceMoment / result.drivingMoment) < 1e-12);
});

test('Mehr Kohäsion erhöht den rechnerischen Widerstand', () => {
  const low = calculateStability(inputWith({ cohesion: 0, nails: [], waterLevel: null }));
  const high = calculateStability(inputWith({ cohesion: 10, nails: [], waterLevel: null }));
  assert.ok(high.factorOfSafety > low.factorOfSafety);
});

test('Ein größerer Reibungswinkel erhöht den rechnerischen Widerstand', () => {
  const low = calculateStability(inputWith({ cohesion: 0, frictionAngle: 10, nails: [], waterLevel: null }));
  const high = calculateStability(inputWith({ cohesion: 0, frictionAngle: 30, nails: [], waterLevel: null }));
  assert.ok(high.factorOfSafety > low.factorOfSafety);
});

test('Ohne Kohäsion, Wasser und Nägel kürzt sich die Wichte heraus', () => {
  const first = calculateStability(inputWith({ cohesion: 0, unitWeight: 18, nails: [], waterLevel: null }));
  const second = calculateStability(inputWith({ cohesion: 0, unitWeight: 36, nails: [], waterLevel: null }));
  assert.ok(Math.abs(first.factorOfSafety - second.factorOfSafety) < 1e-9);
});

test('Grundwasser reduziert den effektiven Bodenwiderstand', () => {
  const dry = calculateStability(inputWith({ nails: [], waterLevel: null }));
  const wet = calculateStability(inputWith({ nails: [], waterLevel: 8 }));
  assert.ok(wet.soilResistanceMoment < dry.soilResistanceMoment);
  assert.ok(wet.factorOfSafety < dry.factorOfSafety);
});

test('Ein die Gleitfläche schneidender Nagel erhöht das Widerstandsmoment', () => {
  const withoutNail = calculateStability(inputWith({ nails: [] }));
  const withNail = calculateStability(inputWith({
    nails: [{ x: 0, y: 4, length: 20, angle: 0, force: 50 }]
  }));
  assert.equal(withNail.nails[0].crossesSlipSurface, true);
  assert.ok(Math.abs(withNail.nails[0].leverArm - 2) < 1e-6);
  assert.ok(Math.abs(withNail.nailResistanceMoment - 100) < 1e-6);
  assert.ok(withNail.factorOfSafety > withoutNail.factorOfSafety);
});

test('Ein entgegen der Widerstandsrichtung wirkender Nagel wird abmindernd angesetzt', () => {
  const result = calculateStability(inputWith({
    center: { x: 4, y: 4 },
    nails: [{ x: 0, y: 6, length: 12, angle: 0, force: 50 }]
  }));
  assert.equal(result.nails[0].crossesSlipSurface, true);
  assert.ok(result.nails[0].resistingMoment < 0);
  assert.ok(result.warnings.some((warning) => warning.includes('treibend')));
});

test('Ein Nagel ohne Gleitflächenschnitt erzeugt eine Warnung und keinen Widerstand', () => {
  const result = calculateStability(inputWith({
    nails: [{ x: 0, y: 6, length: 2, angle: 0, force: 50 }]
  }));
  assert.equal(result.nails[0].crossesSlipSurface, false);
  assert.equal(result.nailResistanceMoment, 0);
  assert.ok(result.warnings.some((warning) => warning.includes('schneidet die ausgewählte Gleitfläche nicht')));
});

test('Ungültige Eingaben werden mit verständlichen Meldungen abgelehnt', () => {
  assert.ok(validateInput(inputWith({ height: -1 })).some((error) => error.includes('Wandhöhe')));
  assert.ok(validateInput(inputWith({ sliceCount: 5 })).some((error) => error.includes('Lamellenanzahl')));
  assert.throws(() => calculateStability(inputWith({ center: { x: 0, y: 0 } })), /Wandfuß/);
});

test('Die Lamellenanzahl verändert das Ergebnis nur geringfügig', () => {
  const coarse = calculateStability(inputWith({ sliceCount: 20 }));
  const fine = calculateStability(inputWith({ sliceCount: 80 }));
  const relativeDifference = Math.abs(coarse.factorOfSafety - fine.factorOfSafety) / fine.factorOfSafety;
  assert.ok(relativeDifference < 0.02);
});
