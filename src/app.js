import { calculateStability, createExampleInput } from './calculation.js';
import { getBounds } from './geometry.js';

const byId = (id) => document.getElementById(id);
const numberFormatter = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 });
const fosFormatter = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
let current = null;

function parseNumber(raw) {
  return raw.trim() === '' ? Number.NaN : Number(raw);
}

function format(value, unit = '') {
  return `${numberFormatter.format(value)}${unit ? ` ${unit}` : ''}`;
}

function setText(id, value) {
  byId(id).textContent = value;
}

function addNailRow(nail = { x: 0, y: 0, length: 1, angle: 0, force: 0 }) {
  const row = document.createElement('tr');
  row.innerHTML = `
    <td><input type="number" step="0.1" data-field="x" aria-label="Nagel x-Koordinate"></td>
    <td><input type="number" step="0.1" data-field="y" aria-label="Nagel y-Koordinate"></td>
    <td><input type="number" min="0.01" step="0.1" data-field="length" aria-label="Nagellänge"></td>
    <td><input type="number" min="-90" max="90" step="0.1" data-field="angle" aria-label="Nagelwinkel"></td>
    <td><input type="number" min="0" step="0.1" data-field="force" aria-label="Nagelzugkraft"></td>
    <td><button class="remove-nail" type="button" aria-label="Nagel entfernen">×</button></td>
  `;
  row.querySelectorAll('input[data-field]').forEach((input) => {
    input.value = nail[input.dataset.field];
  });
  row.querySelector('.remove-nail').addEventListener('click', () => row.remove());
  byId('nail-rows').append(row);
}

function setForm(input) {
  const values = {
    'project-name': input.projectName,
    height: input.height,
    'wall-angle': input.wallAngle,
    'slice-count': input.sliceCount,
    'unit-weight': input.unitWeight,
    cohesion: input.cohesion,
    'friction-angle': input.frictionAngle,
    'water-level': input.waterLevel,
    'center-x': input.center.x,
    'center-y': input.center.y
  };
  Object.entries(values).forEach(([id, value]) => {
    byId(id).value = value ?? '';
  });
  byId('nail-rows').replaceChildren();
  input.nails.forEach((nail) => addNailRow(nail));
}

function readInput() {
  const nails = [...byId('nail-rows').querySelectorAll('tr')].map((row) => {
    const nail = {};
    row.querySelectorAll('input[data-field]').forEach((input) => {
      nail[input.dataset.field] = parseNumber(input.value);
    });
    return nail;
  });
  return {
    projectName: byId('project-name').value.trim(),
    height: parseNumber(byId('height').value),
    wallAngle: parseNumber(byId('wall-angle').value),
    unitWeight: parseNumber(byId('unit-weight').value),
    cohesion: parseNumber(byId('cohesion').value),
    frictionAngle: parseNumber(byId('friction-angle').value),
    waterLevel: byId('water-level').value.trim() === '' ? null : parseNumber(byId('water-level').value),
    center: {
      x: parseNumber(byId('center-x').value),
      y: parseNumber(byId('center-y').value)
    },
    sliceCount: parseNumber(byId('slice-count').value),
    nails
  };
}

function renderWarnings(warnings) {
  const list = byId('warnings');
  list.replaceChildren();
  const entries = warnings.length > 0 ? warnings : ['Keine zusätzlichen geometrischen Warnungen.'];
  entries.forEach((warning) => {
    const item = document.createElement('li');
    item.textContent = warning;
    list.append(item);
  });
}

function renderDiagram(result) {
  const { geometry, nails } = result;
  const nailPoints = nails.flatMap((nail) => [nail.head, nail.end]);
  const bounds = getBounds([...geometry.polygon, geometry.center, ...nailPoints]);
  const width = 900;
  const height = 520;
  const padding = 50;
  const spanX = Math.max(bounds.maxX - bounds.minX, 1);
  const spanY = Math.max(bounds.maxY - bounds.minY, 1);
  const scale = Math.min((width - 2 * padding) / spanX, (height - 2 * padding) / spanY);
  const offsetX = (width - spanX * scale) / 2;
  const offsetY = (height - spanY * scale) / 2;
  const project = (point) => ({
    x: offsetX + (point.x - bounds.minX) * scale,
    y: height - offsetY - (point.y - bounds.minY) * scale
  });
  const pointsAttribute = (points) => points.map((point) => {
    const projected = project(point);
    return `${projected.x.toFixed(2)},${projected.y.toFixed(2)}`;
  }).join(' ');
  const line = (start, end, className) => {
    const a = project(start);
    const b = project(end);
    return `<line class="${className}" x1="${a.x.toFixed(2)}" y1="${a.y.toFixed(2)}" x2="${b.x.toFixed(2)}" y2="${b.y.toFixed(2)}"></line>`;
  };
  const label = (point, text, dx = 8, dy = -8) => {
    const projected = project(point);
    return `<text class="diagram-label" x="${(projected.x + dx).toFixed(2)}" y="${(projected.y + dy).toFixed(2)}">${text}</text>`;
  };
  const center = project(geometry.center);
  const nailMarkup = nails.map((nail) => {
    const intersection = nail.intersection ? project(nail.intersection) : null;
    return `${line(nail.head, nail.end, 'nail')}${intersection ? `<circle class="nail-point" cx="${intersection.x.toFixed(2)}" cy="${intersection.y.toFixed(2)}" r="4"></circle>` : ''}`;
  }).join('');
  byId('diagram').innerHTML = `
    <polygon class="sliding-mass" points="${pointsAttribute(geometry.polygon)}"></polygon>
    ${line(geometry.toe, geometry.crest, 'wall')}
    ${line(geometry.crest, geometry.exit, 'ground')}
    <polyline class="slip" points="${pointsAttribute(geometry.arc)}"></polyline>
    ${nailMarkup}
    <circle class="center-point" cx="${center.x.toFixed(2)}" cy="${center.y.toFixed(2)}" r="5"></circle>
    ${label(geometry.toe, 'Fuß', -35, 20)}
    ${label(geometry.crest, 'Krone', -45, -10)}
    ${label(geometry.exit, 'Austritt', 8, -10)}
    ${label(geometry.center, 'M', 8, 18)}
  `;
}

function renderResult(input, result) {
  setText('result-project', input.projectName || 'Ohne Projektname');
  setText('result-fos', fosFormatter.format(result.factorOfSafety));
  setText('result-radius', format(result.radius, 'm'));
  setText('result-exit', format(result.exitX, 'm'));
  setText('result-area', format(result.slidingArea, 'm²'));
  setText('result-weight', format(result.slidingWeight, 'kN/m'));
  setText('result-driving', format(result.drivingMoment, 'kNm/m'));
  setText('result-soil', format(result.soilResistanceMoment, 'kNm/m'));
  setText('result-nails', format(result.nailResistanceMoment, 'kNm/m'));
  setText('result-slices', String(result.slices.length));
  renderWarnings(result.warnings);
  renderDiagram(result);
}

function calculate() {
  try {
    const input = readInput();
    const result = calculateStability(input);
    current = { input, result };
    byId('error').hidden = true;
    byId('results-content').hidden = false;
    renderResult(input, result);
  } catch (error) {
    current = null;
    byId('error').textContent = error instanceof Error ? error.message : String(error);
    byId('error').hidden = false;
    byId('results-content').hidden = true;
    byId('diagram').replaceChildren();
  }
}

function exportReport() {
  if (!current) return;
  const { input, result } = current;
  const report = {
    application: 'Nagelwand Clean-Room-Prototyp',
    version: '0.1.0',
    disclaimer: 'Nicht zertifiziert und nicht für den verbindlichen Baunachweis geeignet.',
    method: result.method,
    input,
    results: {
      factorOfSafety: result.factorOfSafety,
      drivingMoment: result.drivingMoment,
      soilResistanceMoment: result.soilResistanceMoment,
      nailResistanceMoment: result.nailResistanceMoment,
      totalResistanceMoment: result.totalResistanceMoment,
      slidingArea: result.slidingArea,
      slidingWeight: result.slidingWeight,
      radius: result.radius,
      arcLength: result.arcLength,
      exitX: result.exitX,
      warnings: result.warnings,
      nails: result.nails.map((nail) => ({
        index: nail.index,
        crossesSlipSurface: nail.crossesSlipSurface,
        intersection: nail.intersection,
        leverArm: nail.leverArm,
        signedMoment: nail.signedMoment,
        resistingMoment: nail.resistingMoment
      }))
    }
  };
  const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'nagelwand-bericht.json';
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

byId('input-form').addEventListener('submit', (event) => {
  event.preventDefault();
  calculate();
});
byId('add-nail').addEventListener('click', () => addNailRow());
byId('load-example').addEventListener('click', () => {
  setForm(createExampleInput());
  calculate();
});
byId('export-report').addEventListener('click', exportReport);
byId('print-report').addEventListener('click', () => window.print());

setForm(createExampleInput());
calculate();
