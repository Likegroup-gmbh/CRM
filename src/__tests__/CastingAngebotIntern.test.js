// Casting: Einladung ist abgeschaltet, Creator-Angebot (intern) ist neu.
// Die Folge dahinter (Warum passend?, Angebot, Kundenentscheidung, Buchungsstatus,
// Rückmeldung Kunde) prüft SourcingSpalten.test.js.

import { describe, expect, it, vi } from 'vitest';

vi.mock('../modules/creator-auswahl/CreatorAuswahlService.js', () => ({
  creatorAuswahlService: { updateItem: vi.fn(async () => ({})) }
}));

const { creatorAuswahlService } = await import('../modules/creator-auswahl/CreatorAuswahlService.js');
const { castingDetailRowActionsMethods } = await import('../modules/creator-auswahl/CastingDetailRowActions.js');
const { renderItemRow } = await import('../modules/creator-auswahl/castingItemRow.js');
const { castingSpaltenEintraege } = await import('../modules/creator-auswahl/castingSpaltenMenue.js');
const { isColumnVisibleForCustomer, getVisibleColumnCount } = await import('../modules/creator-auswahl/sourcingSpaltenSichtbarkeit.js');
const { baueBeweglicheSpalten } = await import('../modules/creator-auswahl/sourcingSpaltenfolge.js');
const { baseCtx, cell, tableDoc } = await import('./sourcingTabelleTestKit.js');

describe('Casting: Einladung abgeschaltet', () => {
  it('ist für niemanden sichtbar, auch nicht mit ausdrücklichem Einblenden', () => {
    expect(isColumnVisibleForCustomer('cp-col-einladung', false, [])).toBe(false);
    expect(isColumnVisibleForCustomer('cp-col-einladung', false, ['show:cp-col-einladung'])).toBe(false);
    expect(isColumnVisibleForCustomer('cp-col-einladung', true, [])).toBe(false);
  });

  it('steht weder im Spalten-Menü noch in der beweglichen Folge', () => {
    expect(castingSpaltenEintraege({ liste: {} }).map(e => e.id)).not.toContain('cp-col-einladung');
    expect(baueBeweglicheSpalten()).not.toContain('cp-col-einladung');
    expect(baueBeweglicheSpalten({ columnOrder: ['cp-col-einladung', 'cp-col-status'] })).not.toContain('cp-col-einladung');
  });

  it('bleibt im Markup, nur verborgen', () => {
    const doc = tableDoc([{ id: 'i1' }]);

    expect(doc.querySelector('thead th.cp-col-einladung').getAttribute('style')).toContain('display:none');
    expect(cell('cp-col-einladung').getAttribute('style')).toContain('display:none');
  });

  it('zählt nicht mit zur Spaltenanzahl', () => {
    const mit = getVisibleColumnCount(false, []);
    const ohneNeu = getVisibleColumnCount(false, ['cp-col-angebot-intern']);

    expect(ohneNeu).toBe(mit - 1);
  });
});

describe('Casting: Creator-Angebot (intern)', () => {
  it('ist ein Eurofeld im Kopf und in der Zeile', () => {
    const doc = tableDoc([{ id: 'i1', creator_angebot: 450 }]);
    const zelle = doc.querySelector('tbody td.cp-col-angebot-intern');
    const eingabe = zelle.querySelector('input[data-field="creator_angebot"]');

    expect(doc.querySelector('thead th.cp-col-angebot-intern').textContent.trim()).toBe('Creator-Angebot (intern)');
    expect(eingabe.type).toBe('number');
    expect(eingabe.value).toBe('450');
    expect(eingabe.dataset.itemId).toBe('i1');
    expect(zelle.querySelector('.cell-euro__suffix').textContent.trim()).toBe('€');
  });

  it('zeigt das Euro-Zeichen auch bei leerem Feld', () => {
    const zelle = cell('cp-col-angebot-intern');

    expect(zelle.querySelector('input[data-field="creator_angebot"]').value).toBe('');
    expect(zelle.querySelector('.cell-euro__suffix')).not.toBeNull();
  });

  it('ist standardmäßig sichtbar und über das Spalten-Menü abschaltbar', () => {
    expect(isColumnVisibleForCustomer('cp-col-angebot-intern', false, [])).toBe(true);
    expect(isColumnVisibleForCustomer('cp-col-angebot-intern', false, ['cp-col-angebot-intern'])).toBe(false);

    const eintrag = castingSpaltenEintraege({ liste: {} }).find(e => e.id === 'cp-col-angebot-intern');
    expect(eintrag.label).toBe('Creator-Angebot (intern)');
  });

  it('bleibt Kunden und Gästen verborgen und bringt keinen Wert ins Markup', () => {
    const html = renderItemRow(baseCtx({ isKunde: true }), { id: 'i1', creator_angebot: 12345 }, 0);
    const doc = new DOMParser().parseFromString(`<table><tbody>${html}</tbody></table>`, 'text/html');
    const zelle = doc.querySelector('td.cp-col-angebot-intern');

    expect(isColumnVisibleForCustomer('cp-col-angebot-intern', true, [])).toBe(false);
    expect(zelle.getAttribute('style')).toContain('display:none');
    expect(zelle.querySelector('input')).toBeNull();
    expect(html).not.toContain('12345');
    expect(html).not.toContain('creator_angebot');
  });

  it('zeigt Investoren (nur lesen) den Betrag ohne Eingabefeld', () => {
    const zelle = cell('cp-col-angebot-intern', { creator_angebot: 1200 }, { canEdit: false });

    expect(zelle.querySelector('input')).toBeNull();
    expect(zelle.textContent.replace(/\s/g, ' ').trim()).toBe('1.200 €');
  });

  it('verwischt den Betrag im Kunden-Call', () => {
    const offen = cell('cp-col-angebot-intern', { creator_angebot: 300 }, { kundenCallActive: false });
    const call = cell('cp-col-angebot-intern', { creator_angebot: 300 }, { kundenCallActive: true });

    expect(offen.querySelector('input').classList.contains('kunden-call-blur')).toBe(false);
    expect(call.querySelector('input').classList.contains('kunden-call-blur')).toBe(true);
    expect(call.querySelector('input').hasAttribute('data-blur-target')).toBe(true);
  });

  it('speichert den Betrag als Zahl, eine Leerung als null', async () => {
    creatorAuswahlService.updateItem.mockClear();
    const detail = {
      isKunde: false,
      items: [{ id: 'i1', creator_angebot: null }],
      _canSourcing: () => true,
      handleFieldUpdate: castingDetailRowActionsMethods.handleFieldUpdate
    };
    const feld = (wert, vorher) => {
      const el = document.createElement('input');
      el.type = 'number';
      el.dataset.field = 'creator_angebot';
      el.dataset.itemId = 'i1';
      el.dataset.fieldBaseline = vorher;
      el.value = wert;
      return el;
    };

    await detail.handleFieldUpdate(feld('450.5', ''));
    expect(creatorAuswahlService.updateItem).toHaveBeenLastCalledWith('i1', { creator_angebot: 450.5 });
    expect(detail.items[0].creator_angebot).toBe(450.5);

    await detail.handleFieldUpdate(feld('', '450.5'));
    expect(creatorAuswahlService.updateItem).toHaveBeenLastCalledWith('i1', { creator_angebot: null });
    expect(detail.items[0].creator_angebot).toBeNull();
  });
});
