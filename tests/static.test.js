import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

test('Alle vom JavaScript verwendeten statischen Element-IDs existieren im HTML', () => {
  const ids = [...app.matchAll(/byId\('([^']+)'\)/g)].map((match) => match[1]);
  assert.ok(ids.length > 20);
  for (const id of new Set(ids)) {
    assert.ok(html.includes(`id="${id}"`), `Fehlende Element-ID: ${id}`);
  }
});

test('Die referenzierten lokalen Einstiegsdateien existieren', () => {
  assert.ok(html.includes('<script type="module" src="./src/app.js"></script>'));
  assert.ok(html.includes('<link rel="stylesheet" href="./styles.css">'));
  assert.equal(existsSync(new URL('../src/app.js', import.meta.url)), true);
  assert.equal(existsSync(new URL('../styles.css', import.meta.url)), true);
});

test('Die Oberfläche enthält einen deutlich sichtbaren Ingenieurhinweis', () => {
  assert.ok(html.includes('Nicht für den verbindlichen Baunachweis verwenden.'));
  assert.ok(html.includes('Prototyp · nicht zertifiziert'));
});
