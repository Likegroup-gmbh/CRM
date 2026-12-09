// Guard: Fassung und Upload in "Upload & Feedback" bleiben in ihrer Spalte.
// width:100% (forms.css) zieht die V1-Pill auf die volle Breite, "Neue Fassung"
// läuft dann zentriert über Datum und Feedback.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const CSS_PATH = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../assets/styles/kooperationstabelle-feedback.css'
);

function rule(css, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = css.match(new RegExp(`${escaped}\\s*\\{([^}]+)\\}`));
  if (!match) throw new Error(`${selector} in kooperationstabelle-feedback.css nicht gefunden`);
  return match[1];
}

describe('Upload & Feedback: Buttons links', () => {
  const css = readFileSync(CSS_PATH, 'utf8');

  it('bricht die Button-Zeile innerhalb der Spalte um', () => {
    const block = rule(css, '.kooperation-video-grid .upload-feedback__dateien');
    expect(block).toMatch(/flex-wrap:\s*wrap/);
    expect(block).toMatch(/min-width:\s*0/);
  });

  it('hält V1 und Neue Fassung so schmal wie Icon und Label', () => {
    const block = rule(css, '.kooperation-video-grid .upload-feedback__dateien > .media-pill-btn,\n.kooperation-video-grid .upload-feedback__dateien > .mdc-btn');
    expect(block).toMatch(/width:\s*auto/);
    expect(block).toMatch(/max-width:\s*100%/);
    expect(block).toMatch(/flex:\s*0\s+1\s+auto/);
  });
});
