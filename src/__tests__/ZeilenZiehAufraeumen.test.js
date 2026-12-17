import { afterEach, describe, expect, it, vi } from 'vitest';
import { gsap } from '../core/animation/gsap.js';
import { bindZeilenZiehen, verschiebeZeile } from '../core/list/zeilenZiehVorschau.js';

function baueTabelle(zeilen = 30, spalten = 20) {
  const table = document.createElement('table');
  const tbody = document.createElement('tbody');
  for (let z = 0; z < zeilen; z++) {
    const tr = document.createElement('tr');
    tr.className = 'item-row draggable';
    tr.dataset.itemId = `z${z}`;
    for (let s = 0; s < spalten; s++) tr.appendChild(document.createElement('td'));
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);
  document.body.appendChild(table);
  return table;
}

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('Zeilen-Ziehen räumt nur bewegte Zellen auf', () => {
  it('Aufräumen nach dem Neuzeichnen fasst ruhende Zellen nicht an', () => {
    const table = baueTabelle();
    const stop = bindZeilenZiehen(table, { rowSelector: 'tr.item-row.draggable' });
    const set = vi.spyOn(gsap, 'set');
    table.remove();
    stop();
    expect(set).not.toHaveBeenCalled();
  });

  it('Aufräumen entfernt Transforms, die noch an Zellen hängen', () => {
    const table = baueTabelle(3, 4);
    const stop = bindZeilenZiehen(table, { rowSelector: 'tr.item-row.draggable' });
    const zelle = table.querySelector('td');
    zelle.style.transform = 'translate(0px, 12px)';
    const set = vi.spyOn(gsap, 'set');
    stop();
    expect(set).toHaveBeenCalledTimes(1);
    expect(set.mock.calls[0][0]).toEqual([zelle]);
    expect(zelle.style.transform).toBe('');
  });

  it('Verschieben setzt nur Zellen mit laufendem Gleiten zurück', () => {
    const table = baueTabelle(5, 3);
    const [erste, , dritte] = table.querySelectorAll('tr');
    const set = vi.spyOn(gsap, 'set');
    verschiebeZeile(erste, dritte, 0);
    expect(set).not.toHaveBeenCalled();
  });
});
