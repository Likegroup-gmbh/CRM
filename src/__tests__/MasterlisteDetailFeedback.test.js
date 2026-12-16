import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installMasterlisteFeedback } from '../modules/creator/masterlisteDetailFeedback.js';
import { MasterlisteFeedbackStore } from '../modules/creator/masterlisteFeedbackStore.js';
import { renderMasterlisteFeedbackZelle } from '../modules/creator/masterlisteFeedbackZelle.js';
import { aufraeumen, eintrag, fakeSupabase, setzeRolle } from './masterlisteFeedbackTestKit.js';

const proto = {};
installMasterlisteFeedback(proto);

function detail() {
  const host = Object.create(proto);
  host.listId = 'liste-1';
  host.feedback = new MasterlisteFeedbackStore();
  return host;
}

function tabelle(host, memberIds) {
  document.body.innerHTML = `<table><tbody id="masterliste-body">${memberIds.map((id) =>
    `<tr data-member-id="${id}"><td>Name ${id}</td>${renderMasterlisteFeedbackZelle(host.feedback, id)}</tr>`).join('')}</tbody></table>`;
}

const warten = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => setzeRolle('team'));
afterEach(() => {
  aufraeumen();
  vi.restoreAllMocks();
});

describe('Masterlisten-Detail: Kundenfeedback', () => {
  it('lädt das Feedback der Liste in den Store, je Creator-Eintrag gruppiert', async () => {
    window.supabase = fakeSupabase({ data: [eintrag(1, 'm1'), eintrag(2, 'm2'), eintrag(3, 'm1')], error: null });
    const host = detail();
    await host.ladeFeedback();
    expect(host.feedback.eintraegeVon('m1').map((e) => e.id)).toEqual(['f1', 'f3']);
    expect(host.feedback.eintraegeVon('m2').map((e) => e.id)).toEqual(['f2']);
    expect(window.supabase.aufrufe).toContainEqual(['creator_list_member_feedback', 'eq', 'list_id', 'liste-1']);
  });

  it('zeichnet nur die Feedback-Zelle der betroffenen Zeile neu', () => {
    const host = detail();
    tabelle(host, ['m1', 'm2']);
    const zweiteEingabe = document.querySelector('tr[data-member-id="m2"] .konzept-feedback-input');
    zweiteEingabe.value = 'noch nicht gesendet';

    host.feedback.hinzufuegen(eintrag(1, 'm1', { text: 'Neu hier' }));
    host.aktualisiereFeedbackZelle('m1');

    expect(document.querySelector('tr[data-member-id="m1"] td.ml-col-feedback').textContent).toContain('Neu hier');
    expect(document.querySelector('tr[data-member-id="m1"]').textContent).toContain('Name m1');
    expect(document.querySelector('tr[data-member-id="m2"] .konzept-feedback-input')).toBe(zweiteEingabe);
    expect(zweiteEingabe.value).toBe('noch nicht gesendet');
  });

  it('tut nichts für einen Eintrag, der nicht in der Tabelle steht', () => {
    const host = detail();
    tabelle(host, ['m1']);
    expect(() => host.aktualisiereFeedbackZelle('gibt-es-nicht')).not.toThrow();
  });

  it('sendet per Enter aus der Tabelle und löst die Events über das Signal wieder', async () => {
    window.supabase = fakeSupabase({ data: eintrag(9, 'm2', { author_id: 'u1', ist_kunde: false }), error: null });
    const host = detail();
    tabelle(host, ['m1', 'm2']);
    const abbruch = new AbortController();
    host.bindFeedbackEvents(abbruch.signal);

    const eingabe = () => document.querySelector('tr[data-member-id="m2"] .konzept-feedback-input');
    eingabe().value = 'Passt';
    eingabe().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    await warten();

    expect(document.querySelector('tr[data-member-id="m2"] td.ml-col-feedback').textContent).toContain('Text 9');
    expect(document.querySelector('tr[data-member-id="m1"] td.ml-col-feedback').textContent).toContain('Noch kein Feedback');

    abbruch.abort();
    window.supabase = fakeSupabase();
    eingabe().value = 'Nach dem Verlassen';
    eingabe().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    await warten();
    expect(window.supabase.aufrufe).toEqual([]);
  });
});
