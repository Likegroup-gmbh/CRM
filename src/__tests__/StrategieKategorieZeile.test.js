import { describe, it, expect } from 'vitest';
import { renderKategorieZeile } from '../modules/strategie/strategieKategorieZeile.js';

function zeile(optionen) {
  const html = `<table><tbody>${renderKategorieZeile({ colCount: 14, ...optionen })}</tbody></table>`;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return doc.querySelector('tr.category-header-row');
}

describe('Trenner der Konzepte-Tabelle (Kategorie-Zeile)', () => {
  it('zeigt Etikett mit Icon, Name und Anzahl, danach die Haarlinie', () => {
    const tr = zeile({ kategorie: 'Rückgabedeal', anzahl: 3 });
    const etikett = tr.querySelector('.category-etikett');

    expect(etikett.querySelector('.category-pill svg')).not.toBeNull();
    expect(tr.querySelector('.category-name').textContent).toBe('Rückgabedeal');
    expect(tr.querySelector('.category-count').textContent).toBe('3');
    expect(etikett.nextElementSibling.classList.contains('category-linie')).toBe(true);
  });

  it('bleibt Drop-Ziel mit Kategorie-Namen und colspan', () => {
    const tr = zeile({ kategorie: 'Referenzen', anzahl: 1 });

    expect(tr.dataset.kategorie).toBe('Referenzen');
    expect(tr.dataset.vorschlagGroup).toBeUndefined();
    expect(Number(tr.querySelector('.category-header-cell').getAttribute('colspan'))).toBe(14);
  });

  it('kennzeichnet eine leere Gruppe mit Hinweis', () => {
    const tr = zeile({ kategorie: 'Ohne Kategorie', anzahl: 0 });

    expect(tr.classList.contains('category-empty')).toBe(true);
    expect(tr.querySelector('.category-count').textContent).toBe('0');
    expect(tr.querySelector('.category-empty-hint').textContent).toBe('Videos hierher ziehen');
  });

  it('markiert KI-Vorschläge als eigene Gruppe, nie als leer', () => {
    const tr = zeile({ kategorie: 'KI-Vorschläge', anzahl: 0, vorschlag: true });

    expect(tr.dataset.vorschlagGroup).toBe('true');
    expect(tr.classList.contains('category-header-row--vorschlag')).toBe(true);
    expect(tr.classList.contains('category-empty')).toBe(false);
    expect(tr.querySelector('.category-empty-hint')).toBeNull();
  });

  it('nimmt Gruppen-Haken und die rote Variante für Nicht umsetzen', () => {
    const tr = zeile({
      kategorie: 'Nicht umsetzen',
      anzahl: 2,
      abgelehnt: true,
      groupKey: '__nicht_umsetzen__',
      zusatzKlasse: 'kategorie-header-row',
      checkboxHtml: '<input type="checkbox" class="sourcing-group-select">'
    });

    expect(tr.classList.contains('category-header-row--abgelehnt')).toBe(true);
    expect(tr.classList.contains('category-empty')).toBe(false);
    expect(tr.classList.contains('kategorie-header-row')).toBe(true);
    expect(tr.dataset.groupKey).toBe('__nicht_umsetzen__');
    expect(tr.querySelector('.sourcing-group-select')).not.toBeNull();
    expect(tr.querySelector('.category-empty-hint')).toBeNull();
  });

  it('zeigt einen eigenen Leerhinweis', () => {
    const tr = zeile({ kategorie: 'Food', anzahl: 0, leerHinweis: 'Creator hierher ziehen' });

    expect(tr.querySelector('.category-empty-hint').textContent).toBe('Creator hierher ziehen');
  });

  it('maskiert Namen mit Sonderzeichen', () => {
    const tr = zeile({ kategorie: 'A "B" <c>', anzahl: 2 });

    expect(tr.querySelector('.category-name').textContent).toBe('A "B" <c>');
    expect(tr.querySelector('.category-pill script, .category-pill c')).toBeNull();
  });
});
