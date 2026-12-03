// Guard: Final-Buttons der Kooperationstabelle bleiben in der Spalte.
// nowrap plus width:100% (forms.css) zieht jede Variante auf 16rem, mehrere
// Formate laufen dann über Kunde-Feedback und die sticky Aktionen-Spalte.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const CSS_PATH = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../assets/styles/tabellen.css'
);

function rule(css, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = css.match(new RegExp(`${escaped}\\s*\\{([^}]+)\\}`));
  if (!match) throw new Error(`${selector} in tabellen.css nicht gefunden`);
  return match[1];
}

describe('Finale-Buttons in der Kooperationstabelle', () => {
  const css = readFileSync(CSS_PATH, 'utf8');

  it('bricht die Button-Zeile innerhalb der Zellenbreite um', () => {
    const block = rule(css, '.kooperation-video-grid .finale-cell-actions');
    expect(block).toMatch(/flex-wrap:\s*wrap/);
    expect(block).toMatch(/align-self:\s*stretch/);
    expect(block).toMatch(/width:\s*100%/);
    expect(block).toMatch(/max-width:\s*100%/);
    expect(block).not.toMatch(/nowrap/);
  });

  it('hält Pills und Upload so schmal wie Icon und Label', () => {
    const block = rule(css, '.kooperation-video-grid .finale-cell-actions .media-pill-btn,\n.kooperation-video-grid .finale-cell-actions .finale-upload-btn');
    expect(block).toMatch(/width:\s*auto/);
    expect(block).toMatch(/max-width:\s*100%/);
    expect(block).toMatch(/flex:\s*0\s+1\s+auto/);
  });
});
