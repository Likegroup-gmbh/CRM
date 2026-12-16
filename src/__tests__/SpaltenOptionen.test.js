import { describe, expect, it, vi } from 'vitest';
import { optionenAbgleichen, sortierteOptionen } from '../core/customColumns/spaltenOptionen.js';

function api() {
  let n = 0;
  return {
    hinzufuegen: vi.fn(async (label) => ({ id: `n${++n}`, label, position: 99 })),
    loeschen: vi.fn(async () => {}),
    aendern: vi.fn(async () => {})
  };
}

const spalte = () => ({
  _dropdownOptions: [
    { id: 'b', label: 'Zwei', position: 1 },
    { id: 'a', label: 'Eins', position: 0 },
    { id: 'c', label: 'Drei', position: 2 }
  ]
});

describe('Dropdown-Optionen abgleichen', () => {
  it('sortiert nach Position', () => {
    expect(sortierteOptionen(spalte()).map(o => o.id)).toEqual(['a', 'b', 'c']);
    expect(sortierteOptionen(null)).toEqual([]);
  });

  it('löscht, legt an und zieht nur geänderte Texte und Positionen nach', async () => {
    const s = spalte();
    const a = api();
    await optionenAbgleichen(s, [{ id: 'c', label: 'Drei' }, { id: 'a', label: 'Eins!' }, { label: 'Neu' }], a);

    expect(a.loeschen.mock.calls).toEqual([['b']]);
    expect(a.hinzufuegen.mock.calls).toEqual([['Neu']]);
    expect(a.aendern.mock.calls).toEqual([
      ['c', { position: 0 }],
      ['a', { label: 'Eins!', position: 1 }],
      ['n1', { position: 2 }]
    ]);
    expect(s._dropdownOptions.map(o => [o.id, o.label, o.position])).toEqual([
      ['c', 'Drei', 0], ['a', 'Eins!', 1], ['n1', 'Neu', 2]
    ]);
  });

  it('schreibt nichts, wenn der Entwurf dem Stand entspricht', async () => {
    const a = api();
    await optionenAbgleichen(spalte(), [{ id: 'a', label: 'Eins' }, { id: 'b', label: 'Zwei' }, { id: 'c', label: 'Drei' }], a);
    expect(a.loeschen).not.toHaveBeenCalled();
    expect(a.hinzufuegen).not.toHaveBeenCalled();
    expect(a.aendern).not.toHaveBeenCalled();
  });

  it('hält den bereits geschriebenen Stand an der Spalte, wenn ein Schritt scheitert', async () => {
    const s = spalte();
    const a = api();
    a.hinzufuegen.mockRejectedValueOnce(new Error('Netz'));
    await expect(optionenAbgleichen(s, [{ id: 'a', label: 'Eins' }, { label: 'Neu' }], a)).rejects.toThrow('Netz');
    expect(s._dropdownOptions.map(o => o.id)).toEqual(['a']);
  });
});
