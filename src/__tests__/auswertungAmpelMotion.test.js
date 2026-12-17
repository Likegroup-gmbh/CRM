// Nach „Ampel anpassen“ stellt der Report an Ort und Stelle um (ADR 0099): Punkt, Wort, Segmente,
// Grenzen, Status-Tag und „Standard-Ampel“, ohne neu zu zeichnen.

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cpmStufen } from '../modules/auswertung/auswertungCpm.js';
import { punktLinks, renderCpmKennzahl, renderCpmStatus, renderCpmZelle } from '../modules/auswertung/auswertungCpmZelle.js';
import { renderAmpelLabel } from '../modules/auswertung/auswertungAmpelPopover.js';
import { spieleAmpel, stoppeAmpel } from '../modules/auswertung/auswertungAmpelMotion.js';

const EIGEN = cpmStufen([10, 25, 40, 45]);
const anteil = (cpm) => ({ cpm, video: { kosten: 250, aufrufe: 10000, posts: 1 } });

function report() {
  const root = document.createElement('div');
  root.innerHTML = `
    <section class="kennzahl-gruppe">
      <header class="kennzahl-gruppe__kopf">${renderCpmStatus(26.78)}</header>
      <div class="kennzahl__label">Kosten pro 1.000 Aufrufe${renderAmpelLabel(false)}</div>
      ${renderCpmKennzahl(26.78)}
    </section>
    <table><tbody>
      <tr data-post-id="p1"><td>${renderCpmZelle(anteil(26.78))}</td></tr>
      <tr data-post-id="p2"><td>${renderCpmZelle(anteil(11.09))}</td></tr>
      <tr data-post-id="p3"><td>${renderCpmZelle(null)}</td></tr>
    </tbody></table>`;
  document.body.appendChild(root);
  return root;
}

const zelle = (root, id) => root.querySelector(`tr[data-post-id="${id}"] .auswertung-cpm`);
const aktiv = (el) => [...el.querySelectorAll('.auswertung-cpm__segment')].findIndex(s => s.classList.contains('auswertung-cpm__segment--aktiv'));

function erwarteEigeneAmpel(root) {
  const p1 = zelle(root, 'p1');
  expect(p1.querySelector('[data-cpm-wort]').textContent).toBe('Üblich');
  expect(p1.querySelector('[data-cpm-wort]').classList.contains('auswertung-cpm__wort--ueblich')).toBe(true);
  expect(p1.querySelector('[data-cpm-wort]').classList.contains('auswertung-cpm__wort--guenstig')).toBe(false);
  expect(aktiv(p1)).toBe(2);
  expect(parseFloat(p1.querySelector('[data-cpm-punkt]').style.left)).toBeCloseTo(punktLinks(26.78, EIGEN), 1);
  expect(p1.getAttribute('aria-label').replace(/\u00a0/g, ' ')).toBe('Ist-CPM 26,78 €, Üblich');

  expect(zelle(root, 'p2').querySelector('[data-cpm-wort]').textContent).toBe('Günstig');

  const status = root.querySelector('.kennzahl-gruppe__status');
  expect(status.textContent).toBe('Üblich');
  expect(status.classList.contains('kennzahl-gruppe__status--warnung')).toBe(true);
  expect(status.classList.contains('kennzahl-gruppe__status--erfolg')).toBe(false);

  const kennzahl = root.querySelector('.auswertung-cpm-kennzahl');
  expect(aktiv(kennzahl)).toBe(2);
  expect([...kennzahl.querySelectorAll('.auswertung-cpm__grenze--aktiv')].map(g => g.dataset.cpmGrenze)).toEqual(['1', '2']);
  expect(root.querySelector('[data-cpm-ampel-label]').textContent).toBe('Eigene Ampel');
}

describe('Ampel: Bewegung im Report', () => {
  let root;
  let reduziert;

  beforeEach(() => {
    reduziert = true;
    window.matchMedia = () => ({ matches: reduziert });
    root = report();
  });

  afterEach(() => {
    stoppeAmpel(root);
    root.remove();
    delete window.matchMedia;
  });

  it('reduzierte Bewegung: alles steht sofort auf den neuen Stufen', () => {
    spieleAmpel(root, EIGEN, { eigen: true });
    erwarteEigeneAmpel(root);
    const kennzahl = root.querySelector('.auswertung-cpm-kennzahl');
    expect([...kennzahl.querySelectorAll('[data-cpm-grenze-zahl]')].map(z => z.textContent)).toEqual(['10', '25', '40', '45']);
    expect(kennzahl.querySelector('[data-cpm-punkt]').style.getPropertyValue('--cpm-lage')).toBe('0.4237');
  });

  it('mit Bewegung: dieselben Knoten bleiben, abgebrochen steht der Endstand', () => {
    reduziert = false;
    const punktVorher = zelle(root, 'p1').querySelector('[data-cpm-punkt]');
    spieleAmpel(root, EIGEN, { eigen: true });
    expect(zelle(root, 'p1').querySelector('[data-cpm-punkt]')).toBe(punktVorher);
    stoppeAmpel(root);
    erwarteEigeneAmpel(root);
  });

  it('zurück auf Standard und Zellen ohne Wert bleiben unberührt', () => {
    spieleAmpel(root, EIGEN, { eigen: true });
    spieleAmpel(root, cpmStufen(), { eigen: false });
    expect(zelle(root, 'p1').querySelector('[data-cpm-wort]').textContent).toBe('Günstig');
    expect(root.querySelector('.kennzahl-gruppe__status').textContent).toBe('Günstig');
    expect(root.querySelector('[data-cpm-ampel-label]').textContent).toBe('Standard-Ampel');
    expect(root.querySelector('tr[data-post-id="p3"] .auswertung-cpm--leer').textContent).toBe('–');
  });
});
