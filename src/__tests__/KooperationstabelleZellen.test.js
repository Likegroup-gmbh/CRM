import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { renderContentFormatInner, renderAnzahlStepper } from '../modules/kampagne/videoTableFormatZellen.js';
import { renderKonzeptZelle, kannKonzeptFreigeben } from '../modules/kampagne/videoTableKonzeptSkriptZellen.js';
import { renderFreigabeZelle, freigabeRecht } from '../modules/kampagne/videoTableFreigabeZelle.js';

const ctx = (editierbar = true) => ({
  koop: { id: 'k1', videoanzahl: 2 },
  videos: [{ id: 'v1' }, { id: 'v2' }],
  t: { isFieldEditableForUser: () => editierbar }
});

function dom(html) {
  const el = document.createElement('div');
  el.innerHTML = html;
  return el;
}

let vorher;
beforeEach(() => { vorher = window.permissionSystem; });
afterEach(() => { window.permissionSystem = vorher; });

describe('Content-Format-Zelle', () => {
  it('Standard-Dropdown mit Checkboxen, Altwert als Platzhalter mit Hinweis im Panel', () => {
    const el = dom(renderContentFormatInner(ctx(), { id: 'v1', content_art: 'Paid', content_format: [] }));
    const select = el.querySelector('.table-select[data-multiple][data-field="content_format"]');
    expect(select.dataset.itemId).toBe('v1');
    expect(el.querySelector('.table-select__label').textContent).toBe('Paid (alt)');
    expect(el.querySelector('.table-select__hinweis').textContent).toMatch(/Ab jetzt gelten/);
    expect(el.querySelectorAll('.table-select__panel input[type="checkbox"]').length).toBeGreaterThan(1);
  });

  it('zeigt die gewählten Formate, ohne Schreibrecht nicht klickbar', () => {
    const el = dom(renderContentFormatInner(ctx(false), { id: 'v1', content_format: ['TikTok', 'UGC'] }));
    expect(el.querySelector('.table-select__label').textContent).toBe('TikTok, UGC');
    expect(el.querySelector('button')).toBeNull();
    expect(el.querySelector('.table-select__panel')).toBeNull();
  });
});

describe('Anzahl-Stepper', () => {
  it('mit Recht Plus und Minus, ohne Recht nur die Zahl', () => {
    window.permissionSystem = { canEditField: () => true, isInvestor: false };
    let el = dom(renderAnzahlStepper(ctx()));
    expect(el.querySelector('[data-action="anzahl-minus"]').disabled).toBe(false);
    expect(el.querySelector('[data-action="anzahl-plus"]')).not.toBeNull();
    expect(el.querySelector('.anzahl-stepper__wert').textContent).toBe('2');

    window.permissionSystem = { canEditField: () => false, isInvestor: false };
    el = dom(renderAnzahlStepper(ctx()));
    expect(el.querySelector('button')).toBeNull();
  });

  it('Minus ist bei einem Video gesperrt', () => {
    window.permissionSystem = { canEditField: () => true, isInvestor: false };
    const el = dom(renderAnzahlStepper({ ...ctx(), koop: { id: 'k1', videoanzahl: 1 } }));
    expect(el.querySelector('[data-action="anzahl-minus"]').disabled).toBe(true);
  });
});

describe('Konzept-Zelle', () => {
  it('ohne Videoidee: Verknüpfen-Pill', () => {
    const el = dom(renderKonzeptZelle(ctx(), { id: 'v1' }));
    expect(el.querySelector('[data-action="link-videoidee"]')).not.toBeNull();
  });

  it('Kunde darf das Konzept freigeben, Investor nicht', () => {
    window.permissionSystem = { isKunde: true, isInvestor: false };
    expect(kannKonzeptFreigeben()).toBe(true);
    window.permissionSystem = { isKunde: false, isInvestor: true, canEdit: () => true };
    expect(kannKonzeptFreigeben()).toBe(false);
  });

  it('Schalter spiegelt strategie_items.skript_freigabe', () => {
    window.permissionSystem = { isKunde: false, canEdit: () => true };
    const video = { id: 'v1', strategie_item: { id: 'i1', skript_freigabe: true, beschreibung: 'Hook' } };
    const input = dom(renderKonzeptZelle(ctx(), video)).querySelector('[data-action="konzept-freigabe"]');
    expect(input.checked).toBe(true);
    expect(input.dataset.ideeId).toBe('i1');
    expect(input.disabled).toBe(false);
  });
});

describe('Finale Content-Freigabe', () => {
  it('Kunde schaltet an, zurücknehmen nur das Team', () => {
    window.permissionSystem = { isKunde: true };
    expect(freigabeRecht({ freigabe: false }).darf).toBe(true);
    expect(freigabeRecht({ freigabe: true })).toEqual({ darf: false, grund: 'Zurücknehmen kann nur das Team' });
    window.permissionSystem = { isKunde: false, canEdit: () => true };
    expect(freigabeRecht({ freigabe: true }).darf).toBe(true);
  });

  it('zeigt die Formate der Finalen Versionen', () => {
    window.permissionSystem = { isKunde: false, canEdit: () => true };
    const el = dom(renderFreigabeZelle(ctx(), {
      id: 'v1', freigabe: true,
      finalAssets: [{ variant_name: '9:16' }, { variant_name: '4:5' }, { variant_name: '9:16' }]
    }));
    expect(el.querySelector('[data-action="finale-freigabe"]').checked).toBe(true);
    expect(el.querySelector('.freigabe-zelle__formate').textContent).toBe('9:16 · 4:5');
  });
});
