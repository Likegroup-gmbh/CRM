import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import {
  ohneEigeneLeiste,
  griffGeometrie,
  leisteBottom,
  schwebendeLeisteNoetig,
  unterkanteAus,
  waehleScroller,
} from '../core/tabellenScrollleiste.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const text = (pfad) => readFileSync(join(root, pfad), 'utf8');

describe('Waagerechte Tabellenleiste bleibt sichtbar', () => {
  const leiste = text('assets/styles/tabellen-scrollleiste.css');

  it('hält fest, die Leiste nicht unbedacht zurückzunehmen', () => {
    const adr = text('docs/adr/0098-waagerechte-tabellenleiste-immer-sichtbar.md');
    const hinweis = 'bei Gelegenheit kurz gegenüber Philip Mayer begründen, warum';
    expect(leiste).toContain(hinweis);
    expect(leiste).toContain('Nicht unbedacht');
    expect(leiste).not.toContain('fragen');
    expect(adr).toContain(hinweis);
    expect(adr).toContain('Nicht unbedacht rückgängig machen');
    expect(adr).not.toContain('fragt zuerst');
    expect(text('src/core/tabellenScrollleiste.js')).toContain(hinweis);
    expect(text('src/core/tabellenScrollleiste.js')).not.toContain('zu fragen');
    expect(leiste).toContain('0098-waagerechte-tabellenleiste-immer-sichtbar.md');
    expect(leiste).toContain('immer sichtbar');
    expect(text('src/main.js')).toContain("import '../assets/styles/tabellen-scrollleiste.css'");
    expect(text('src/main.js')).toContain('initTabellenScrollleiste()');
  });

  it('blendet die Leiste an Drag-to-Scroll und der Kooperationstabelle nicht aus', () => {
    const tables = text('assets/styles/tables.css');
    const tabellen = text('assets/styles/tabellen.css');
    expect(tables).not.toMatch(/drag-scroll-enabled\s*\{[^}]*scrollbar-width:\s*none/);
    expect(tables).not.toMatch(/drag-scroll-enabled::-webkit-scrollbar\s*\{[^}]*display:\s*none/);
    expect(tabellen).not.toMatch(/\.grid-wrapper\s*\{[^}]*scrollbar-width:\s*none/);
    expect(tabellen).not.toMatch(/\.grid-wrapper::-webkit-scrollbar\s*\{[^}]*display:\s*none/);
    expect(leiste).toContain('height: 8px');
  });
});

describe('Eine Scrollleiste für die ganze App', () => {
  const styles = readdirSync(join(root, 'assets/styles')).filter((datei) => datei.endsWith('.css'));

  it('Griff und Spur stehen nur in base.css', () => {
    for (const datei of styles.filter((d) => d !== 'base.css')) {
      expect(text(`assets/styles/${datei}`), datei).not.toMatch(/::-webkit-scrollbar-(thumb|track)/);
    }
  });

  it('scrollbar-color nur für Firefox, sonst ignoriert Chrome die Leiste aus base.css', () => {
    const erlaubt = ['base.css', 'tabellen-scrollleiste.css'];
    for (const datei of styles.filter((d) => !erlaubt.includes(d))) {
      const css = text(`assets/styles/${datei}`);
      expect(css, datei).not.toMatch(/scrollbar-color:/);
      expect(css, datei).not.toMatch(/scrollbar-width:\s*thin/);
    }
  });
});

describe('Schwebende Leiste nur wenn die native nicht im Bild ist', () => {
  const rect = (top, bottom, width = 800) => ({ top, bottom, left: 0, width, height: bottom - top });

  it('bleibt aus, solange die Unterkante der Tabelle im Bild liegt', () => {
    expect(schwebendeLeisteNoetig({
      rect: rect(40, 500),
      unterkante: 700,
      ueberbreit: true,
    })).toBe(false);
  });

  it('springt ein, wenn die Tabelle überbreit ist und ihre Leiste unter dem Rand liegt', () => {
    expect(schwebendeLeisteNoetig({
      rect: rect(80, 1400),
      unterkante: 700,
      ueberbreit: true,
    })).toBe(true);
  });

  it('zeigt den Griff auch bei sichtbarer Unterkante, wenn die Systemleiste ausblendet', () => {
    expect(schwebendeLeisteNoetig({
      rect: rect(40, 500),
      unterkante: 700,
      ueberbreit: true,
      overlay: true,
    })).toBe(true);
  });

  it('setzt den Griff unter die Tabelle, und an den Bildschirmrand wenn sie darüber hinausragt', () => {
    expect(leisteBottom(rect(40, 500), 700, 800)).toBe(286);
    expect(leisteBottom(rect(80, 1400), 700, 800)).toBe(100);
  });

  it('rechnet Griffbreite und Position aus dem Scrollstand', () => {
    const geo = griffGeometrie({
      scrollLeft: 100,
      scrollWidth: 1000,
      clientWidth: 400,
      leistenBreite: 400,
    });
    expect(geo.breite).toBe(160);
    expect(geo.x).toBeCloseTo(40);
  });

  it('springt nicht ein, wenn nichts übersteht oder die Tabelle ausserhalb liegt', () => {
    expect(schwebendeLeisteNoetig({
      rect: rect(80, 1400),
      unterkante: 700,
      ueberbreit: false,
    })).toBe(false);
    expect(schwebendeLeisteNoetig({
      rect: rect(900, 1600),
      unterkante: 700,
      ueberbreit: true,
    })).toBe(false);
  });

  it('hebt die Unterkante über eine Fußleiste, ignoriert Leisten weiter oben', () => {
    expect(unterkanteAus(800, [
      { top: 0, bottom: 48, height: 48, width: 800 },
      { top: 760, bottom: 800, height: 40, width: 800 },
    ])).toBe(760);
  });

  it('nimmt die Tabelle mit der größten sichtbaren Fläche', () => {
    const unterkante = 700;
    const klein = { el: 'klein', rect: rect(600, 1200, 200), unterkante, ueberbreit: true };
    const gross = { el: 'gross', rect: rect(100, 2000, 900), unterkante, ueberbreit: true };
    const imBild = { el: 'imBild', rect: rect(100, 600, 900), unterkante, ueberbreit: true };
    expect(waehleScroller([klein, imBild, gross])?.el).toBe('gross');
  });

  it('überlässt Casting und Kooperationstabelle ihrer eigenen Leiste', () => {
    document.body.innerHTML = `
      <div class="casting-body"><div class="table-container"></div></div>
      <div class="konzept-body"><div class="table-container"></div></div>
      <div class="grid-wrapper"></div>
      <div class="table-container aussen"></div>`;
    expect(ohneEigeneLeiste(document.querySelector('.casting-body .table-container'))).toBe(true);
    expect(ohneEigeneLeiste(document.querySelector('.konzept-body .table-container'))).toBe(true);
    expect(ohneEigeneLeiste(document.querySelector('.grid-wrapper'))).toBe(true);
    expect(ohneEigeneLeiste(document.querySelector('.table-container.aussen'))).toBe(false);
    document.body.innerHTML = '';
  });
});
