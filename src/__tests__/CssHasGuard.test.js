// Guard: kein style-Attribut innerhalb von :has(). Inline-Styles aendern sich
// staendig (Tabellenzellen mit display:none, Animationen). Chrome prueft eine
// solche Regel dann bei jeder DOM-Aenderung dokumentweit neu: der Casting-Tab
// stand dadurch mehrere Sekunden pro Render.

import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const STYLES = join(dirname(fileURLToPath(import.meta.url)), '../../assets/styles');

function selektorenMitHas(css) {
  const ohneKommentare = css.replace(/\/\*[\s\S]*?\*\//g, '');
  return [...ohneKommentare.matchAll(/([^{}]*:has\([^{]*)\{/g)].map(m => m[1].trim());
}

describe('CSS :has()', () => {
  it('liest kein style-Attribut', () => {
    const treffer = readdirSync(STYLES)
      .filter(datei => datei.endsWith('.css'))
      .flatMap(datei => selektorenMitHas(readFileSync(join(STYLES, datei), 'utf8'))
        .filter(sel => /\[style/.test(sel))
        .map(sel => `${datei}: ${sel}`));
    expect(treffer).toEqual([]);
  });

  it('erkennt den Rueckfall', () => {
    expect(selektorenMitHas('.a:has(.b:not([style*="none"] *)) > .c { display: none; }'))
      .toHaveLength(1);
  });
});
