import { afterEach, describe, expect, it } from 'vitest';
import { MASTERLISTE_SPALTEN, DEFAULT_HIDDEN, visibleColumns, resolveHidden } from '../modules/creator/masterliste.js';
import { renderMasterlisteRow } from '../modules/creator/masterlisteTable.js';
import { MasterlisteFeedbackStore } from '../modules/creator/masterlisteFeedbackStore.js';
import { renderMasterlisteFeedbackZelle } from '../modules/creator/masterlisteFeedbackZelle.js';
import { aufraeumen, eintrag, setzeRolle, storeMit } from './masterlisteFeedbackTestKit.js';

afterEach(aufraeumen);

function zelle(store, memberId = 'm1') {
  const vorlage = document.createElement('template');
  vorlage.innerHTML = `<table><tbody><tr>${renderMasterlisteFeedbackZelle(store, memberId)}</tr></tbody></table>`;
  return vorlage.content.querySelector('td');
}

describe('Spalte Kundenfeedback in der Masterliste', () => {
  it('steht vor den Aktionen, ist standardmäßig sichtbar und kein Startset-Versteck', () => {
    const keys = MASTERLISTE_SPALTEN.map((col) => col.key);
    expect(keys.indexOf('ml-col-feedback')).toBe(keys.indexOf('ml-col-actions') - 1);
    expect(DEFAULT_HIDDEN).not.toContain('ml-col-feedback');
    expect(visibleColumns(resolveHidden(null)).map((col) => col.key)).toContain('ml-col-feedback');
  });

  it('kommt in der Zeile als eigene Zelle mit dem Verlauf des Eintrags', () => {
    setzeRolle('team');
    const member = { memberId: 'm1', creator: { id: 'c1', name: 'Ada', instagram: 'ada' }, hatDatensatz: true };
    const columns = visibleColumns(resolveHidden(null), { canManage: true });
    const html = renderMasterlisteRow(member, columns, 'liste-1', undefined, storeMit(eintrag(1, 'm1')));
    expect(html).toContain('class="ml-col-feedback"');
    expect(html).toContain('Text 1');
  });

  it('zeichnet die Zeile auch ohne Store (leerer Verlauf)', () => {
    setzeRolle('team');
    const member = { memberId: 'm1', creator: { id: 'c1', name: 'Ada', instagram: 'ada' }, hatDatensatz: true };
    const html = renderMasterlisteRow(member, visibleColumns([], { canManage: true }), 'liste-1');
    expect(html).toContain('Noch kein Feedback');
  });
});

describe('Feedback-Zelle: Inhalt', () => {
  it('zeigt ohne Einträge den Leerhinweis und kein Tag', () => {
    setzeRolle('team');
    const td = zelle(new MasterlisteFeedbackStore());
    expect(td.textContent).toContain('Noch kein Feedback');
    expect(td.querySelector('.konzept-feedback__tag')).toBeNull();
  });

  it('zeigt Name, Zeit und Text, aber keinen grauen Kopf mit „Feedback“ und Tag', () => {
    setzeRolle('team');
    const td = zelle(storeMit(
      eintrag(1, 'm1'),
      eintrag(2, 'm1', { ist_kunde: false, author_name: 'Anna Team' }),
      eintrag(3, 'm1')
    ));
    expect(td.querySelector('.konzept-feedback__kopf')).toBeNull();
    expect(td.querySelector('.konzept-feedback__tag')).toBeNull();
    expect(td.textContent).not.toContain('Kunden-Feedback');
    expect(td.querySelectorAll('.konzept-feedback__eintrag')).toHaveLength(3);
    expect(td.querySelectorAll('.konzept-feedback__eintrag.is-kunde')).toHaveLength(2);
    expect(td.textContent).toContain('Anna Team');
    expect(td.querySelector('.konzept-feedback__zeit').textContent).toMatch(/\d{2}\.\d{2}\.\d{4}/);
  });

  it('maskiert HTML in Text und Namen', () => {
    setzeRolle('team');
    const td = zelle(storeMit(eintrag(1, 'm1', { text: '<img src=x onerror=alert(1)>', author_name: '<b>X</b>' })));
    expect(td.querySelector('img')).toBeNull();
    expect(td.querySelector('.konzept-feedback__text').textContent).toBe('<img src=x onerror=alert(1)>');
    expect(td.querySelector('.konzept-feedback__name').textContent).toBe('<b>X</b>');
  });

  it('klappt ab vier Einträgen zu und mit „anzeigen“ wieder auf', () => {
    setzeRolle('team');
    const store = storeMit(...[1, 2, 3, 4, 5].map((nr) => eintrag(nr, 'm1')));
    let td = zelle(store);
    expect(td.querySelectorAll('.konzept-feedback__eintrag')).toHaveLength(3);
    expect(td.querySelector('.konzept-feedback__mehr').textContent).toBe('+2 frühere anzeigen');
    expect(td.textContent).not.toContain('Text 1');
    expect(td.textContent).toContain('Text 5');

    store.umschaltenOffen('m1');
    td = zelle(store);
    expect(td.querySelectorAll('.konzept-feedback__eintrag')).toHaveLength(5);
    expect(td.querySelector('.konzept-feedback__mehr')).toBeNull();
  });

  it('behält einen angefangenen Text beim Neuzeichnen', () => {
    setzeRolle('team');
    const store = new MasterlisteFeedbackStore();
    store.merkeEntwurf('m1', 'halb fertig "so"');
    expect(zelle(store).querySelector('.konzept-feedback-input').value).toBe('halb fertig "so"');
  });
});

describe('Feedback-Zelle: wer schreiben darf', () => {
  it('Team mit Recht schreibt', () => {
    setzeRolle('team');
    const td = zelle(storeMit(eintrag(1, 'm1'), eintrag(2, 'm1', { author_id: 'u1' })));
    expect(td.querySelector('.konzept-feedback-input')).not.toBeNull();
  });

  it('kennt für niemanden ein Löschen, auch nicht für eigene Einträge', () => {
    for (const rolle of ['team', 'lesen', 'kunde', 'gast', 'gastLesen']) {
      setzeRolle(rolle, { userId: 'u2' });
      const td = zelle(storeMit(eintrag(1, 'm1'), eintrag(2, 'm1', { author_id: 'u2' })));
      expect(td.querySelector('.konzept-feedback__loeschen'), rolle).toBeNull();
      expect(td.querySelector('button[aria-label="Feedback löschen"]'), rolle).toBeNull();
    }
  });

  it('Team ohne Bearbeitungsrecht liest nur', () => {
    setzeRolle('lesen');
    const td = zelle(storeMit(eintrag(1, 'm1')));
    expect(td.querySelector('.konzept-feedback-input')).toBeNull();
    expect(td.textContent).toContain('Text 1');
  });

  it('Kunde schreibt', () => {
    setzeRolle('kunde', { userId: 'u2' });
    expect(zelle(storeMit(eintrag(1, 'm1'))).querySelector('.konzept-feedback-input')).not.toBeNull();
  });

  it('Gast mit Feedback-Recht schreibt, Gast mit „Ansehen“ nicht', () => {
    setzeRolle('gast');
    expect(zelle(new MasterlisteFeedbackStore()).querySelector('.konzept-feedback-input')).not.toBeNull();
    setzeRolle('gastLesen');
    expect(zelle(new MasterlisteFeedbackStore()).querySelector('.konzept-feedback-input')).toBeNull();
  });

  it('in der Vorschau schreibt auch ein Gast mit Feedback-Recht nicht', () => {
    setzeRolle('gast');
    window.guestShare.vorschau = true;
    expect(zelle(new MasterlisteFeedbackStore()).querySelector('.konzept-feedback-input')).toBeNull();
  });
});

describe('MasterlisteFeedbackStore', () => {
  it('sortiert nach Zeit, ignoriert Doppelte und fremde Einträge ohne Liste', () => {
    const store = new MasterlisteFeedbackStore();
    store.setze([eintrag(2, 'm1'), eintrag(1, 'm1')]);
    expect(store.eintraegeVon('m1').map((e) => e.id)).toEqual(['f1', 'f2']);
    expect(store.hinzufuegen(eintrag(2, 'm1'))).toBe(false);
    expect(store.hinzufuegen({ id: 'x', text: 'ohne Eintrag' })).toBe(false);
    expect(store.eintraegeVon('unbekannt')).toEqual([]);
  });

  it('hat keine Möglichkeit, einen Eintrag wieder zu entfernen', () => {
    expect(new MasterlisteFeedbackStore().entfernen).toBeUndefined();
  });
});
