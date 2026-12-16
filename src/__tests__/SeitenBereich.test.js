import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bereichFuerSegment, setSeitenBereich } from '../core/navigation/seitenBereich.js';
import { ModuleRegistry } from '../core/ModuleRegistry.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');

describe('Bereich der Route', () => {
  it('kennt den Kampagnen-Flow: Liste, Kampagne, Produktion', () => {
    expect(bereichFuerSegment('kampagne')).toBe('kampagne');
    expect(bereichFuerSegment('produktion')).toBe('kampagne');
  });

  it('kennt die Masterlisten (Übersicht und Liste)', () => {
    expect(bereichFuerSegment('creator-lists')).toBe('masterliste');
  });

  it('lässt alle anderen Seiten außerhalb', () => {
    for (const segment of ['unternehmen', 'marke', 'auftrag', 'produktionen', 'creator', 'toString', '', undefined, null]) {
      expect(bereichFuerSegment(segment)).toBeNull();
    }
  });

  it('setzt und entfernt den Bereich am Seitenrahmen', () => {
    const root = document.createElement('main');
    setSeitenBereich('kampagne', root);
    expect(root.dataset.bereich).toBe('kampagne');
    setSeitenBereich('unternehmen', root);
    expect(root.hasAttribute('data-bereich')).toBe(false);
  });

  it('tut ohne Seitenrahmen nichts', () => {
    expect(() => setSeitenBereich('kampagne', null)).not.toThrow();
  });
});

describe('Bereich beim Navigieren', () => {
  let registry;
  let root;
  let gesehen;

  const modul = (name) => ({
    init: vi.fn(() => { gesehen.push(`${name}:init:${root.dataset.bereich ?? '-'}`); }),
    destroy: vi.fn(() => { gesehen.push(`${name}:destroy:${root.dataset.bereich ?? '-'}`); })
  });

  beforeEach(() => {
    document.body.innerHTML = '<main class="main-content"><div id="dashboard-content"></div></main>';
    root = document.querySelector('.main-content');
    window.currentUser = { rolle: 'admin' };
    window.content = document.getElementById('dashboard-content');
    gesehen = [];
    registry = new ModuleRegistry();
    registry.register('kampagne', modul('liste'));
    registry.register('kampagne-detail', modul('detail'));
    registry.register('unternehmen', modul('unternehmen'));
    registry.register('dashboard', modul('dashboard'));
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('steht vom Zerstören der alten bis zum Start der neuen Seite durchgehend', async () => {
    await registry.navigateTo('/kampagne');
    await registry.navigateTo('/kampagne/k1');
    await registry.navigateTo('/produktion/p1');

    expect(gesehen).toEqual([
      'liste:init:kampagne',
      'liste:destroy:kampagne',
      'detail:init:kampagne',
      'detail:destroy:kampagne',
      'detail:init:kampagne'
    ]);
  });

  it('fällt beim Verlassen des Kampagnen-Flows weg', async () => {
    await registry.navigateTo('/kampagne/k1');
    expect(root.dataset.bereich).toBe('kampagne');
    await registry.navigateTo('/unternehmen');

    expect(root.hasAttribute('data-bereich')).toBe(false);
    expect(gesehen.at(-1)).toBe('unternehmen:init:-');
  });

  it('fällt beim Wechsel aufs Dashboard weg', async () => {
    await registry.navigateTo('/kampagne/k1');
    expect(root.dataset.bereich).toBe('kampagne');
    await registry.loadDashboard();

    expect(root.hasAttribute('data-bereich')).toBe(false);
    expect(gesehen.at(-1)).toBe('dashboard:init:-');
  });
});

describe('Seitenrand im CSS', () => {
  const styles = join(ROOT, 'assets/styles');
  const css = (datei) => readFileSync(join(styles, datei), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

  it('benutzt nur Bereiche, die das Routing auch setzt', () => {
    const erlaubt = new Set(['kampagne', 'masterliste']);
    const unbekannt = readdirSync(styles)
      .filter(datei => datei.endsWith('.css'))
      .flatMap(datei => [...css(datei).matchAll(/\[data-bereich="([^"]*)"\]/g)].map(m => m[1]))
      .filter(wert => !erlaubt.has(wert));
    expect(unbekannt).toEqual([]);
  });

  it('hängt die Topbar der Kampagnen-Seiten an die Route statt an den Inhalt', () => {
    const zonen = css('produktion-zonen.css');
    expect(zonen).toMatch(/\.main-content\[data-bereich="kampagne"\] > \.main-header \{/);
    expect(zonen).not.toMatch(/\.main-content:has\([^)]*kampagne-detail-body[^)]*\) > \.main-header/);
  });

  it('lädt das Seitenrand-Blatt der Liste nach den Tabellenregeln', () => {
    const main = readFileSync(join(ROOT, 'src/main.js'), 'utf8');
    const tabellen = main.indexOf("tabellen-seitenrand.css'");
    const liste = main.indexOf("kampagne-seitenrand.css'");
    expect(tabellen).toBeGreaterThan(-1);
    expect(liste).toBeGreaterThan(tabellen);
  });
});
