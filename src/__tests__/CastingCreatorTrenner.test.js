// Casting: Ende eines Creators trägt eine 2-px-Linie, damit die eng stehenden Spalten
// (Format- und Plattformzeilen je Creator) von Creator zu Creator unterscheidbar sind.

import { readFileSync } from 'fs';
import { resolve } from 'path';
import { describe, expect, it } from 'vitest';

const css = (datei) => readFileSync(resolve(__dirname, `../../assets/styles/${datei}`), 'utf8');
const formate = css('casting-formate.css');
const variablen = css('variables.css');

/** Rumpf der ersten Regel, deren Selektor genau so im CSS steht. */
function regel(quelle, selektor) {
  const start = quelle.indexOf(`${selektor} {`);
  if (start === -1) return null;
  return quelle.slice(start, quelle.indexOf('}', start));
}

const CREATOR_ENDE = '.creator-pool-table tbody tr.item-row:not(.item-row--vorschlag) > td';

describe('Casting: Linie am Ende eines Creators', () => {
  it('setzt eine 2-px-Unterkante an jede Zelle der Creator-Zeile', () => {
    const rumpf = regel(formate, CREATOR_ENDE);
    expect(rumpf).not.toBeNull();
    expect(rumpf).toMatch(/border-bottom:\s*2px solid var\(--border-secondary\)/);
  });

  it('ist nie heller als die Linien innerhalb eines Creators', () => {
    // Plattform-Blöcke im Creator: 1 px in gray-300. Die Creator-Linie nutzt denselben Ton, nur dicker.
    expect(regel(formate, '.creator-pool-table .format-zeile--block-start')).toMatch(/border-top-color:\s*var\(--gray-300\)/);
    expect(variablen).toMatch(/--border-secondary:\s*var\(--gray-300\)/);
  });

  it('lässt KI-Vorschläge mit ihrer orangen Unterkante in Ruhe', () => {
    expect(CREATOR_ENDE).toContain(':not(.item-row--vorschlag)');
  });

  it('trifft nur Creator-Zeilen, nicht die Kategorie-Köpfe der Tabelle', () => {
    expect(CREATOR_ENDE).toContain('tr.item-row');
    expect(CREATOR_ENDE).not.toContain('kategorie');
  });
});
