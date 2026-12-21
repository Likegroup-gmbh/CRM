// Tabellenkopf: Konzepte und Kooperationen haben dieselbe Kopfhöhe wie die anderen Tabs
// (.data-table th: 48 px, 13 px Schrift) und den grauen Grund (gray-50).

import { readFileSync } from 'fs';
import { resolve } from 'path';
import { describe, expect, it } from 'vitest';

const css = (datei) => readFileSync(resolve(__dirname, `../../assets/styles/${datei}`), 'utf8');

/** Rumpf der ersten Regel, deren Selektor genau so im CSS steht. */
function regel(quelle, selektor) {
  const start = quelle.indexOf(`${selektor} {`);
  if (start === -1) return null;
  return quelle.slice(start, quelle.indexOf('}', start));
}

const variablen = css('variables.css');
const standard = regel(css('tables.css'), '.data-table th,\n.data-table td');

describe('Standard-Tabellenkopf als Maßstab', () => {
  it('ist 48 px hoch und 13 px groß', () => {
    expect(standard).toMatch(/height:\s*var\(--space-xxl\)/);
    expect(standard).toMatch(/font-size:\s*var\(--text-xsm\)/);
    expect(variablen).toMatch(/--space-xxl:\s*3rem/);
    expect(variablen).toMatch(/--text-xsm:\s*0\.8rem/);
  });
});

describe('Konzepte: Tabellenkopf', () => {
  const kopf = regel(css('konzept-tabelle.css'), '.konzept-o4.konzept-o4.konzept-o4 thead th');

  it('hat Standardhöhe und Standardschrift', () => {
    expect(kopf).toMatch(/height:\s*var\(--space-xxl\)/);
    expect(kopf).toMatch(/font-size:\s*var\(--text-xsm\)/);
  });

  it('liegt auf grauem Grund', () => {
    expect(kopf).toMatch(/background:\s*var\(--gray-50\)/);
  });
});

describe('Kooperationen: Tabellenkopf', () => {
  const kopf = regel(css('tabellen.css'), '.kooperation-video-grid .col-header');

  it('hat Standardhöhe statt der 32 px von .col-header', () => {
    expect(kopf).toMatch(/height:\s*var\(--space-xxl\)/);
  });

  it('hat Standardschrift und grauen Grund', () => {
    expect(css('tabellen.css')).toMatch(/\.kooperation-video-grid th,\s*\.kooperation-video-grid td\s*\{\s*font-size:\s*var\(--text-xsm\)/);
    expect(kopf).toMatch(/background:\s*var\(--gray-50\)/);
  });
});
