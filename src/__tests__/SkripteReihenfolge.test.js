import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../modules/skripte/SkripteService.js', () => ({
  skripteService: { updateSkripteSortierung: vi.fn(async () => {}) }
}));

import { skripteService } from '../modules/skripte/SkripteService.js';
import { renderSkripteTabelle } from '../modules/kampagne/KampagneDetailSkripte.js';
import { bindSkripteReihenfolge, loeseSkripteReihenfolge } from '../modules/kampagne/skripteTabelleDrag.js';
import { gsap } from '../core/animation/gsap.js';

function detailMit(skripte) {
  return {
    isKunde: false,
    kampagneId: 'k1',
    produktionId: 'p1',
    linien: [],
    _workflowData: { skripte }
  };
}

const skripte = [
  { id: 'a', titel: 'Alpha', status: 'entwurf', created_at: '2026-02-02T00:00:00Z' },
  { id: 'b', titel: 'Beta', status: 'entwurf', created_at: '2026-02-01T00:00:00Z' }
];

function dragEvent(type) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  event.dataTransfer = { effectAllowed: 'move', setData() {} };
  return event;
}

describe('Skripte-Tabelle Reihenfolge', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    window.canEdit = () => true;
    window.toastSystem = { show: vi.fn() };
    skripteService.updateSkripteSortierung.mockClear();
  });

  afterEach(() => {
    document.body.innerHTML = '';
    delete window.canEdit;
    delete window.toastSystem;
  });

  it('zeigt den Ziehgriff, wenn Skripte bearbeitet werden dürfen', async () => {
    const html = await renderSkripteTabelle(detailMit(skripte));
    expect(html).toContain('drag-handle');
    expect(html).toContain('Reihenfolge ändern');
  });

  it('nummeriert von oben nach unten, nicht nach der Konzept-Nummer', async () => {
    const html = await renderSkripteTabelle(detailMit([
      { ...skripte[0], skript_nr: 7 },
      { ...skripte[1], skript_nr: null }
    ]));
    document.body.innerHTML = html;
    expect([...document.querySelectorAll('td.col-nr')].map((td) => td.textContent)).toEqual(['1', '2']);
  });

  it('zeigt keinen Ziehgriff für Kunden', async () => {
    window.canEdit = () => true;
    const detail = detailMit(skripte);
    detail.isKunde = true;
    const html = await renderSkripteTabelle(detail);
    expect(html).not.toContain('drag-handle');
  });

  it('speichert die neue Reihenfolge nach dem Ziehen', async () => {
    const detail = detailMit(skripte.map((s) => ({ ...s })));
    document.body.innerHTML = `<div id="workflow-pane-skripte">${await renderSkripteTabelle(detail)}</div>`;
    bindSkripteReihenfolge(detail);

    const [erste, zweite] = document.querySelectorAll('tr.skripte-row');
    zweite.querySelector('.drag-handle').dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    zweite.dispatchEvent(dragEvent('dragstart'));
    erste.dispatchEvent(dragEvent('dragover'));
    zweite.dispatchEvent(dragEvent('dragend'));

    expect([...document.querySelectorAll('tr.skripte-row')].map((row) => row.dataset.id)).toEqual(['b', 'a']);
    await vi.waitFor(() => {
      expect(skripteService.updateSkripteSortierung).toHaveBeenCalledWith(['b', 'a']);
    });
    expect(detail._workflowData.skripte.map((s) => s.id)).toEqual(['b', 'a']);
    expect(detail._workflowData.skripte.map((s) => s.skript_nr)).toEqual([1, 2]);
    expect([...document.querySelectorAll('td.col-nr')].map((td) => td.textContent)).toEqual(['1', '2']);
    loeseSkripteReihenfolge(detail);
  });

  it('rastet die Vorschau in die neue Lücke ein, nicht an der Startzeile', async () => {
    window.matchMedia = () => ({ matches: false });
    const gerastet = [];
    const tween = vi.spyOn(gsap, 'to').mockImplementation((el, vars) => {
      gerastet.push(vars.top);
      vars.onComplete?.();
      return { kill() {} };
    });
    const detail = detailMit(skripte.map((s) => ({ ...s })));
    document.body.innerHTML = `<div id="workflow-pane-skripte">${await renderSkripteTabelle(detail)}</div>`;
    bindSkripteReihenfolge(detail);

    const kasten = (row) => {
      const i = [...row.parentNode.children].indexOf(row);
      return { top: i * 40, left: 8, width: 400, height: 40, bottom: i * 40 + 40, right: 408, x: 8, y: i * 40 };
    };
    document.querySelectorAll('#workflow-pane-skripte tr.skripte-row').forEach((row) => {
      row.getBoundingClientRect = () => kasten(row);
      [...row.children].forEach((cell) => { cell.getBoundingClientRect = () => kasten(row); });
    });

    const [erste, zweite] = document.querySelectorAll('tr.skripte-row');
    const start = dragEvent('dragstart');
    start.clientX = 20;
    start.clientY = 55;
    start.dataTransfer.setDragImage = vi.fn();
    zweite.querySelector('.drag-handle').dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    zweite.dispatchEvent(start);

    expect(start.dataTransfer.setDragImage).toHaveBeenCalled();
    const vorschau = document.querySelector('.skripte-drag-vorschau');
    expect(vorschau).not.toBeNull();
    vorschau.getBoundingClientRect = () => ({ top: 70, left: 8, width: 400, height: 40, bottom: 110, right: 408 });

    const over = dragEvent('dragover');
    over.clientX = 20;
    over.clientY = 10;
    erste.dispatchEvent(over);
    zweite.dispatchEvent(dragEvent('dragend'));

    expect([...document.querySelectorAll('#workflow-pane-skripte tr.skripte-row')].map((row) => row.dataset.id)).toEqual(['b', 'a']);
    expect(gerastet).toEqual([0]);
    expect(document.querySelector('.skripte-drag-vorschau')).toBeNull();
    expect(zweite.classList.contains('is-drag-placeholder')).toBe(false);
    tween.mockRestore();
    loeseSkripteReihenfolge(detail);
  });
});
