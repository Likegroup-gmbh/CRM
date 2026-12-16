import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as service from '../modules/creator/masterlisteFeedbackService.js';
import { addMasterlisteFeedback, ladeMasterlisteFeedback } from '../modules/creator/masterlisteFeedbackService.js';
import { bindMasterlisteFeedbackEvents } from '../modules/creator/masterlisteFeedbackEvents.js';
import { renderMasterlisteFeedbackInhalt } from '../modules/creator/masterlisteFeedbackZelle.js';
import { aufraeumen, eintrag, fakeSupabase, setzeRolle, storeMit } from './masterlisteFeedbackTestKit.js';

afterEach(() => {
  aufraeumen();
  vi.restoreAllMocks();
});

describe('Service Kundenfeedback der Masterliste', () => {
  it('lädt alle Einträge einer Liste, älteste zuerst', async () => {
    const supabase = fakeSupabase({ data: [eintrag(1, 'm1')], error: null });
    expect(await ladeMasterlisteFeedback('l1', supabase)).toHaveLength(1);
    expect(supabase.aufrufe).toEqual([
      ['creator_list_member_feedback', 'select', expect.stringContaining('list_member_id')],
      ['creator_list_member_feedback', 'eq', 'list_id', 'l1'],
      ['creator_list_member_feedback', 'order', 'created_at', { ascending: true }]
    ]);
  });

  it('bleibt bei einem Fehler leer, statt die Seite zu sprengen', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await ladeMasterlisteFeedback('l1', fakeSupabase({ data: null, error: { message: 'kein Recht' } }))).toEqual([]);
    expect(await ladeMasterlisteFeedback('', fakeSupabase())).toEqual([]);
  });

  it('schickt Eintrag, Namen, Kundenflag und gekürzten Text; die Liste setzt der Trigger', async () => {
    setzeRolle('team');
    const supabase = fakeSupabase({ data: eintrag(1, 'm1'), error: null });
    await addMasterlisteFeedback('m1', '  Gefällt mir  ', supabase);
    expect(supabase.aufrufe.find((a) => a[1] === 'insert')[2]).toEqual({
      list_member_id: 'm1',
      author_name: 'Anna Team',
      ist_kunde: false,
      text: 'Gefällt mir'
    });
  });

  it('kennzeichnet Gäste als Kunde und im Namen', async () => {
    setzeRolle('gast', { name: 'Kai' });
    const supabase = fakeSupabase({ data: eintrag(1, 'm1'), error: null });
    await addMasterlisteFeedback('m1', 'Ok', supabase);
    expect(supabase.aufrufe.find((a) => a[1] === 'insert')[2]).toMatchObject({ author_name: 'Kai (Gast)', ist_kunde: true });
  });

  it('lehnt leeren Text ab und gibt Datenbankfehler weiter', async () => {
    setzeRolle('team');
    await expect(addMasterlisteFeedback('m1', '   ', fakeSupabase())).rejects.toThrow(/Kein Feedback/);
    await expect(addMasterlisteFeedback('m1', 'x', fakeSupabase({ data: null, error: { message: 'RLS' } }))).rejects.toThrow('RLS');
  });

  it('bietet weder Löschen noch Bearbeiten an', () => {
    expect(Object.keys(service).sort()).toEqual(['addMasterlisteFeedback', 'ladeMasterlisteFeedback']);
  });
});

describe('Bedienung des Kundenfeedbacks', () => {
  let store;
  let aktualisiere;
  let wurzel;

  function binden(eintraege = []) {
    store = storeMit(...eintraege);
    aktualisiere = vi.fn((memberId) => {
      wurzel.querySelector(`[data-zelle="${memberId}"]`).innerHTML = renderMasterlisteFeedbackInhalt(store, memberId);
    });
    wurzel = document.createElement('div');
    wurzel.innerHTML = `<div data-zelle="m1">${renderMasterlisteFeedbackInhalt(store, 'm1')}</div>`;
    document.body.appendChild(wurzel);
    bindMasterlisteFeedbackEvents(wurzel, undefined, { store, aktualisiere });
  }

  const eingabe = () => wurzel.querySelector('.konzept-feedback-input');
  const taste = (key) => eingabe().dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  const warten = () => new Promise((resolve) => setTimeout(resolve, 0));

  beforeEach(() => {
    setzeRolle('team');
    window.toastSystem = { show: vi.fn() };
  });

  it('Enter sendet, nimmt den Eintrag in den Verlauf und zeichnet die Zelle neu', async () => {
    window.supabase = fakeSupabase({ data: eintrag(7, 'm1', { author_id: 'u1', ist_kunde: false }), error: null });
    binden();
    eingabe().value = 'Bitte Hook ändern';
    eingabe().dispatchEvent(new Event('input', { bubbles: true }));
    expect(store.entwuerfe.get('m1')).toBe('Bitte Hook ändern');

    taste('Enter');
    await warten();

    expect(aktualisiere).toHaveBeenCalledWith('m1');
    expect(store.eintraegeVon('m1').map((e) => e.id)).toEqual(['f7']);
    expect(store.entwuerfe.has('m1')).toBe(false);
    expect(wurzel.textContent).toContain('Text 7');
    expect(eingabe().value).toBe('');
  });

  it('sendet nichts bei leerem Feld und behält bei einem Fehler den Text', async () => {
    window.supabase = fakeSupabase({ data: null, error: { message: 'Keine Berechtigung' } });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    binden();
    taste('Enter');
    await warten();
    expect(window.supabase.aufrufe).toEqual([]);

    eingabe().value = 'Wichtig';
    taste('Enter');
    await warten();
    expect(window.toastSystem.show).toHaveBeenCalledWith('Keine Berechtigung', 'error');
    expect(eingabe().value).toBe('Wichtig');
    expect(eingabe().disabled).toBe(false);
    expect(store.eintraegeVon('m1')).toEqual([]);
  });

  it('Escape verwirft den angefangenen Text', () => {
    binden();
    eingabe().value = 'Doch nicht';
    eingabe().dispatchEvent(new Event('input', { bubbles: true }));
    taste('Escape');
    expect(eingabe().value).toBe('');
    expect(store.entwuerfe.has('m1')).toBe(false);
  });

  it('„frühere anzeigen“ klappt den Verlauf auf', () => {
    binden([1, 2, 3, 4].map((nr) => eintrag(nr, 'm1')));
    wurzel.querySelector('.konzept-feedback__mehr').click();
    expect(store.offen.has('m1')).toBe(true);
    expect(aktualisiere).toHaveBeenCalledWith('m1');
    expect(wurzel.querySelectorAll('.konzept-feedback__eintrag')).toHaveLength(4);
  });

  it('hat im Verlauf kein Löschen; ein untergeschobener Löschknopf tut nichts', async () => {
    window.supabase = fakeSupabase({ error: null });
    window.confirmationModal = { open: vi.fn(async () => ({ confirmed: true })) };
    binden([eintrag(1, 'm1')]);
    expect(wurzel.querySelector('.konzept-feedback__loeschen')).toBeNull();

    const knopf = document.createElement('button');
    knopf.className = 'konzept-feedback__loeschen';
    knopf.dataset.feedbackId = 'f1';
    wurzel.appendChild(knopf);
    knopf.click();
    await warten();

    expect(window.confirmationModal.open).not.toHaveBeenCalled();
    expect(window.supabase.aufrufe).toEqual([]);
    expect(store.eintraegeVon('m1')).toHaveLength(1);
  });
});
