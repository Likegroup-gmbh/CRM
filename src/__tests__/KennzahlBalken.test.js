// Balken der Kennzahl-Gruppen: weißer Abstand zwischen den Pillen, der Rest eine graue Pille (Paper „Kennzahlen
// Entwurf 2“). Dazu die Farben des Verbrauch-Balkens in den Listen: grün, orange, rot.

import { describe, expect, it } from 'vitest';
import { renderKennzahlGruppen } from '../core/components/KennzahlGruppen.js';
import { renderVerbrauchBalken, verbrauchFuellKlasse } from '../core/budget/verbrauchBalken.js';

const teile = (segmente) => {
  const gruppe = { key: 'g', titel: 'G', haupt: { label: 'Wert', wert: '1', balken: { segmente } } };
  const d = new DOMParser().parseFromString(renderKennzahlGruppen([gruppe]), 'text/html');
  return [...d.querySelectorAll('.kennzahl-balken__teil')];
};

describe('Kennzahl-Balken', () => {
  it('füllt den Rest mit einer grauen Pille', () => {
    const t = teile([{ farbe: 'var(--green-500)', anteil: 40 }]);
    expect(t).toHaveLength(2);
    expect(t[1].classList.contains('kennzahl-balken__teil--rest')).toBe(true);
    expect(t[1].style.flexBasis).toBe('60%');
    expect(t[1].getAttribute('style')).toContain('--kz-farbe:var(--gray-200)');
  });

  it('hängt nichts an, wenn die Segmente den Balken schon füllen', () => {
    expect(teile([{ farbe: 'a', anteil: 70.42 }, { farbe: 'b', anteil: 29.58 }])).toHaveLength(2);
    expect(teile([{ farbe: 'a', anteil: 100 }])).toHaveLength(1);
    expect(teile([{ farbe: 'a', anteil: 130 }])).toHaveLength(1);
  });

  it('ohne Anteile ist der ganze Balken grau', () => {
    const t = teile([{ farbe: 'a', anteil: 0 }]);
    expect(t).toHaveLength(1);
    expect(t[0].classList.contains('kennzahl-balken__teil--rest')).toBe(true);
  });
});

describe('Verbrauch-Balken in den Listen', () => {
  it('grün unter 75 %, orange ab 75 %, rot ab 90 %', () => {
    expect(verbrauchFuellKlasse(0)).toBe('summary-progress-fill--success');
    expect(verbrauchFuellKlasse(74)).toBe('summary-progress-fill--success');
    expect(verbrauchFuellKlasse(75)).toBe('summary-progress-fill--warning');
    expect(verbrauchFuellKlasse(89)).toBe('summary-progress-fill--warning');
    expect(verbrauchFuellKlasse(90)).toBe('summary-progress-fill--danger');
    expect(verbrauchFuellKlasse(100)).toBe('summary-progress-fill--danger');
  });

  it('baut Zelle mit Füllung und Text', () => {
    const d = new DOMParser().parseFromString(renderVerbrauchBalken(60, '54.000 € · 60 %'), 'text/html');
    const fill = d.querySelector('.budget-progress-cell .summary-progress-fill');
    expect(fill.classList.contains('summary-progress-fill--success')).toBe(true);
    expect(fill.style.width).toBe('60%');
    expect(d.querySelector('.budget-progress-label').textContent).toBe('54.000 € · 60 %');
  });
});
