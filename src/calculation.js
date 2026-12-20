import {
  buildSlidingMass,
  clipArcSegmentsToStrip,
  clipPolygonToStrip,
  getBounds,
  measurePolygon,
  polygonArea,
  segmentIntersectionPoint,
  toRadians
} from './geometry.js';

export const WATER_UNIT_WEIGHT = 9.81;
export const METHOD_DESCRIPTION = 'Vereinfachtes Lamellenverfahren mit Momenten um den Kreismittelpunkt; homogene Bodenschicht, ebene Geländeoberkante und vorzeichenbehaftete Momente eingegebener Nagelzugkräfte.';

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

export function createExampleInput() {
  return {
    projectName: 'Beispielwand',
    height: 8,
    wallAngle: 90,
    unitWeight: 18,
    cohesion: 5,
    frictionAngle: 28,
    waterLevel: -1,
    center: { x: 2, y: 6 },
    sliceCount: 40,
    nails: [
      { x: 0, y: 4, length: 20, angle: 0, force: 50 },
      { x: 0, y: 6, length: 16, angle: -15, force: 40 }
    ]
  };
}

export function validateInput(input) {
  if (!input || typeof input !== 'object') {
    return ['Eingabedaten fehlen.'];
  }
  const errors = [];
  if (!isFiniteNumber(input.height) || input.height <= 0) {
    errors.push('Die Wandhöhe muss eine positive Zahl sein.');
  }
  if (!isFiniteNumber(input.wallAngle) || input.wallAngle < 30 || input.wallAngle > 90) {
    errors.push('Der Wandwinkel muss zwischen 30° und 90° liegen.');
  }
  if (!isFiniteNumber(input.unitWeight) || input.unitWeight <= 0) {
    errors.push('Die Wichte muss eine positive Zahl sein.');
  }
  if (!isFiniteNumber(input.cohesion) || input.cohesion < 0) {
    errors.push('Die Kohäsion darf nicht negativ sein.');
  }
  if (!isFiniteNumber(input.frictionAngle) || input.frictionAngle < 0 || input.frictionAngle > 60) {
    errors.push('Der Reibungswinkel muss zwischen 0° und 60° liegen.');
  }
  if (input.waterLevel !== null && !isFiniteNumber(input.waterLevel)) {
    errors.push('Der Grundwasserstand muss eine Zahl oder null sein.');
  }
  if (isFiniteNumber(input.waterLevel) && isFiniteNumber(input.height) && input.waterLevel > input.height) {
    errors.push('Der Grundwasserstand darf nicht über der Geländeoberkante liegen.');
  }
  if (!input.center || !isFiniteNumber(input.center.x) || !isFiniteNumber(input.center.y)) {
    errors.push('Der Kreismittelpunkt benötigt zwei endliche Koordinaten.');
  }
  if (!Number.isInteger(input.sliceCount) || input.sliceCount < 10 || input.sliceCount > 200) {
    errors.push('Die Lamellenanzahl muss eine ganze Zahl zwischen 10 und 200 sein.');
  }
  if (input.nails !== undefined && !Array.isArray(input.nails)) {
    errors.push('Nägel müssen als Liste übergeben werden.');
  }
  if (Array.isArray(input.nails) && input.nails.length > 50) {
    errors.push('Maximal 50 Nägel sind zulässig.');
  }
  if (Array.isArray(input.nails)) {
    input.nails.forEach((nail, index) => {
      const label = `Nagel ${index + 1}`;
      if (!nail || !isFiniteNumber(nail.x) || !isFiniteNumber(nail.y)) {
        errors.push(`${label}: ungültige Kopfdaten.`);
        return;
      }
      if (!isFiniteNumber(nail.length) || nail.length <= 0) {
        errors.push(`${label}: Die Länge muss positiv sein.`);
      }
      if (!isFiniteNumber(nail.angle) || nail.angle < -90 || nail.angle > 90) {
        errors.push(`${label}: Der Winkel muss zwischen -90° und 90° liegen.`);
      }
      if (!isFiniteNumber(nail.force) || nail.force < 0) {
        errors.push(`${label}: Die Zugkraft darf nicht negativ sein.`);
      }
    });
  }
  return errors;
}

function analyzeNail(nail, index, geometry, drivingDirection) {
  const angle = toRadians(nail.angle);
  const direction = { x: Math.cos(angle), y: Math.sin(angle) };
  const head = { x: nail.x, y: nail.y };
  const end = {
    x: head.x + nail.length * direction.x,
    y: head.y + nail.length * direction.y
  };
  let intersection = null;
  for (let arcIndex = 1; arcIndex < geometry.arc.length; arcIndex += 1) {
    const hit = segmentIntersectionPoint(
      head,
      end,
      geometry.arc[arcIndex - 1],
      geometry.arc[arcIndex]
    );
    if (hit && (!intersection || hit.t < intersection.t)) {
      intersection = hit;
    }
  }
  const point = intersection?.point ?? null;
  const signedLeverArm = point
    ? (point.x - geometry.center.x) * direction.y - (point.y - geometry.center.y) * direction.x
    : 0;
  const signedMoment = nail.force * signedLeverArm;
  return {
    index: index + 1,
    head,
    end,
    force: nail.force,
    crossesSlipSurface: point !== null,
    intersection: point,
    leverArm: Math.abs(signedLeverArm),
    signedMoment,
    resistingMoment: -drivingDirection * signedMoment
  };
}

export function calculateStability(input) {
  const errors = validateInput(input);
  if (errors.length > 0) {
    throw new Error(errors.join(' '));
  }
  const geometry = buildSlidingMass(input);
  const nails = input.nails ?? [];
  const waterLevel = input.waterLevel === null ? Number.NEGATIVE_INFINITY : input.waterLevel;
  const frictionTangent = Math.tan(toRadians(input.frictionAngle));
  const bounds = getBounds(geometry.polygon);
  const sliceWidth = (bounds.maxX - bounds.minX) / input.sliceCount;
  const slices = [];
  const warnings = [];
  let signedDrivingMoment = 0;
  let soilResistanceMoment = 0;
  let slidingArea = 0;

  for (let index = 0; index < input.sliceCount; index += 1) {
    const xMin = bounds.minX + index * sliceWidth;
    const xMax = index === input.sliceCount - 1 ? bounds.maxX : xMin + sliceWidth;
    const polygon = clipPolygonToStrip(geometry.polygon, xMin, xMax);
    const measured = measurePolygon(polygon);
    if (measured.area <= 1e-9) continue;
    const baseSegments = clipArcSegmentsToStrip(geometry.arc, xMin, xMax);
    const baseLength = baseSegments.reduce((sum, segment) => sum + segment.length, 0);
    if (baseLength <= 1e-9) {
      warnings.push(`Lamelle ${index + 1} hat keine erkennbare Gleitflächenbasis.`);
      continue;
    }
    const weightedMidpoint = baseSegments.reduce((sum, segment) => ({
      x: sum.x + segment.midpoint.x * segment.length,
      y: sum.y + segment.midpoint.y * segment.length
    }), { x: 0, y: 0 });
    const baseMidpoint = {
      x: weightedMidpoint.x / baseLength,
      y: weightedMidpoint.y / baseLength
    };
    const horizontalProjection = baseSegments.reduce(
      (sum, segment) => sum + Math.abs(segment.end.x - segment.start.x),
      0
    );
    const cosAlpha = Math.min(1, horizontalProjection / baseLength);
    const weight = measured.area * input.unitWeight;
    const porePressure = Math.max(0, waterLevel - baseMidpoint.y) * WATER_UNIT_WEIGHT;
    const effectiveNormal = Math.max(0, weight * cosAlpha - porePressure * baseLength);
    const baseResistance = input.cohesion * baseLength + effectiveNormal * frictionTangent;
    const resistingMoment = geometry.radius * baseResistance;
    const drivingMoment = -weight * (measured.centroid.x - geometry.center.x);
    signedDrivingMoment += drivingMoment;
    soilResistanceMoment += resistingMoment;
    slidingArea += measured.area;
    slices.push({
      index: index + 1,
      xMin,
      xMax,
      area: measured.area,
      weight,
      baseLength,
      baseMidpoint,
      cosAlpha,
      porePressure,
      drivingMoment,
      resistingMoment
    });
  }

  const drivingMoment = Math.abs(signedDrivingMoment);
  if (drivingMoment <= 1e-9) {
    throw new Error('Das treibende Moment ist null; bitte einen anderen Kreismittelpunkt wählen.');
  }
  const drivingDirection = Math.sign(signedDrivingMoment);
  const nailResults = nails.map((nail, index) => analyzeNail(nail, index, geometry, drivingDirection));
  nailResults.forEach((nail) => {
    if (!nail.crossesSlipSurface && nail.force > 0) {
      warnings.push(`Nagel ${nail.index} schneidet die ausgewählte Gleitfläche nicht und trägt nicht bei.`);
    }
    if (nail.crossesSlipSurface && nail.resistingMoment < -1e-9) {
      warnings.push(`Nagel ${nail.index} wirkt mit der angenommenen Kraftrichtung treibend und vermindert den Widerstand.`);
    }
    if (nail.crossesSlipSurface && nail.force > 0 && Math.abs(nail.signedMoment) <= 1e-9) {
      warnings.push(`Nagel ${nail.index} verläuft durch den Kreismittelpunkt und erzeugt kein Moment.`);
    }
  });
  const nailResistanceMoment = nailResults.reduce((sum, nail) => sum + nail.resistingMoment, 0);
  const totalResistanceMoment = soilResistanceMoment + nailResistanceMoment;
  if (totalResistanceMoment <= 0) {
    throw new Error('Die resultierenden Widerstandsmomente sind nicht positiv; Gleitkreis und Nagelrichtungen prüfen.');
  }
  const factorOfSafety = totalResistanceMoment / drivingMoment;
  if (!Number.isFinite(factorOfSafety)) {
    throw new Error('Die Berechnung lieferte keinen endlichen Sicherheitsbeiwert.');
  }
  if (factorOfSafety < 1) {
    warnings.push('Der rechnerische Sicherheitsbeiwert ist kleiner als 1,0.');
  }
  const expectedArea = polygonArea(geometry.polygon);
  if (Math.abs(slidingArea - expectedArea) > Math.max(1e-6, expectedArea * 1e-6)) {
    warnings.push('Die Lamellenfläche weicht von der Geometrie ab; Geometrie und Lamellenanzahl prüfen.');
  }

  return {
    factorOfSafety,
    drivingMoment,
    soilResistanceMoment,
    nailResistanceMoment,
    totalResistanceMoment,
    slidingArea,
    slidingWeight: slidingArea * input.unitWeight,
    radius: geometry.radius,
    arcLength: geometry.arcLength,
    exitX: geometry.exit.x,
    center: geometry.center,
    geometry,
    slices,
    nails: nailResults,
    warnings,
    method: METHOD_DESCRIPTION
  };
}
