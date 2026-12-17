import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  ladeMasterlisteAlsGast,
  masterlistenGastMitFeedback,
  renderMasterlisteGast
} from '../modules/creator/masterlisteGastAnsicht.js';
import { linkZugangTabelleHtml } from '../modules/share/linkZugangTabelle.js';
import { listeBereinigen } from '../../supabase/functions/share-view/leser/liste.ts';
import { aufraeumen, eintrag, setzeRolle } from './masterlisteFeedbackTestKit.js';

const ID_1 = '5b0c1f7e-3a41-4c52-9d77-0d2f6b1a8c01';
const ID_2 = '5b0c1f7e-3a41-4c52-9d77-0d2f6b1a8c02';

const rohdaten = {
  titel: 'Food',
  zeilen: [
    { id: ID_1, name: 'Lisa', email: 'geheim@x.de' },
    { id: ID_2, name: 'Max' }
  ]
};

/** Supabase-Fake mit RPC für die Liste und Tabelle für das Feedback. */
function supabaseFuerGast({ feedback = [], gesendet = null } = {}) {
  const aufrufe = [];
  const tabelle = {
    select: () => tabelle,
    eq: () => tabelle,
    order: () => Promise.resolve({ data: feedback, error: null }),
    insert: (zeile) => { aufrufe.push(['insert', zeile]); return tabelle; },
    single: () => Promise.resolve({ data: gesendet, error: null })
  };
  return {
    aufrufe,
    rpc: vi.fn(async () => ({ data: rohdaten, error: null })),
    from: vi.fn(() => tabelle)
  };
}

beforeEach(() => {
  document.body.innerHTML = '<div id="content"></div>';
  window.content = document.getElementById('content');
  window.setContentSafely = (el, html) => { el.innerHTML = html; };
  window.setHeadline = () => {};
});

afterEach(() => {
  aufraeumen();
  delete window.content;
  delete window.setContentSafely;
  delete window.setHeadline;
});

describe('Masterliste-Gast: Zeilen-IDs', () => {
  it('behält die Zeilen-ID, die die RPC nur mit Feedback-Recht liefert', async () => {
    const liste = await ladeMasterlisteAlsGast('l1', { rpc: async () => ({ data: rohdaten, error: null }) });
    expect(liste.zeilen.map((z) => z.id)).toEqual([ID_1, ID_2]);
    expect(JSON.stringify(liste)).not.toContain('geheim');
  });

  it('share-view (Link-Zugang) liefert nie IDs, der Gast-Leser nur gültige UUIDs', () => {
    expect(listeBereinigen('creator_list', rohdaten).zeilen.every((z) => !('id' in z))).toBe(true);
    const mitId = listeBereinigen('creator_list', { ...rohdaten, zeilen: [{ id: 'kein-uuid', name: 'X' }, { id: ID_1, name: 'Y' }] }, { mitZeilenId: true });
    expect(mitId.zeilen.map((z) => z.id)).toEqual([undefined, ID_1]);
  });

  it('die Tabelle des Link-Zugangs hat ohne Option keine Feedback-Spalte', () => {
    const html = linkZugangTabelleHtml(listeBereinigen('creator_list', rohdaten));
    expect(html).not.toContain('Kundenfeedback');
    expect(linkZugangTabelleHtml({ zeilen: [] })).toContain('colspan="6"');
  });

  it('die Tabelle mit Feedback-Spalte zählt sie in der Leerzeile mit', () => {
    const html = linkZugangTabelleHtml({ zeilen: [] }, { feedbackHtml: () => '' });
    expect(html).toContain('colspan="7"');
    expect(html).toContain('Kundenfeedback');
  });
});

describe('Masterliste-Gast: Spalte Kundenfeedback', () => {
  it('nur der Gast mit Feedback-Recht, nie in der Vorschau', () => {
    setzeRolle('gast');
    expect(masterlistenGastMitFeedback()).toBe(true);
    window.guestShare.vorschau = true;
    expect(masterlistenGastMitFeedback()).toBe(false);
    setzeRolle('gastLesen');
    expect(masterlistenGastMitFeedback()).toBe(false);
  });

  it('zeigt mit Feedback-Recht Spalte, Verlauf und Eingabe je Creator', async () => {
    setzeRolle('gast');
    window.supabase = supabaseFuerGast({ feedback: [eintrag(1, ID_1, { text: 'Top Match' })] });
    await renderMasterlisteGast('l1');

    expect(window.content.textContent).toContain('Kundenfeedback');
    expect(window.content.querySelectorAll('[data-feedback-zelle]')).toHaveLength(2);
    expect(window.content.querySelector(`[data-feedback-zelle="${ID_1}"]`).textContent).toContain('Top Match');
    expect(window.content.querySelector(`[data-feedback-zelle="${ID_2}"]`).textContent).toContain('Noch kein Feedback');
    expect(window.content.querySelectorAll('.konzept-feedback-input')).toHaveLength(2);
  });

  it('schreibt per Enter und zeichnet nur die Zelle dieses Creators neu', async () => {
    setzeRolle('gast', { name: 'Kai' });
    window.supabase = supabaseFuerGast({ gesendet: eintrag(5, ID_2, { text: 'Gerne Max' }) });
    await renderMasterlisteGast('l1');

    const zelle = window.content.querySelector(`[data-feedback-zelle="${ID_2}"]`);
    const input = zelle.querySelector('.konzept-feedback-input');
    input.value = 'Gerne Max';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(window.supabase.aufrufe[0][1]).toMatchObject({ list_member_id: ID_2, text: 'Gerne Max', author_name: 'Kai (Gast)', ist_kunde: true });
    expect(window.content.querySelector(`[data-feedback-zelle="${ID_2}"]`).textContent).toContain('Gerne Max');
    expect(window.content.querySelector(`[data-feedback-zelle="${ID_1}"]`).textContent).toContain('Noch kein Feedback');
  });

  it('zeigt Gästen mit „Ansehen“ weder Spalte noch lädt es Feedback', async () => {
    setzeRolle('gastLesen');
    window.supabase = supabaseFuerGast({ feedback: [eintrag(1, ID_1)] });
    await renderMasterlisteGast('l1');

    expect(window.content.textContent).not.toContain('Kundenfeedback');
    expect(window.content.textContent).not.toContain('Text 1');
    expect(window.supabase.from).not.toHaveBeenCalled();
  });
});

describe('Migrationen Masterliste-Kundenfeedback', () => {
  const lies = (datei) => readFileSync(resolve(__dirname, `../../supabase/migrations/${datei}`), 'utf8');
  const feedback = lies('20270119_masterliste_kundenfeedback.sql');
  const zeilenId = lies('20270120_masterliste_gast_zeilen_id.sql');

  it('sichert die Tabelle: RLS an, nur Lesen und Schreiben, Agent und Archiv gesperrt', () => {
    expect(feedback).toMatch(/ENABLE ROW LEVEL SECURITY/);
    expect(feedback).toMatch(/GRANT SELECT, INSERT ON public\.creator_list_member_feedback TO authenticated;/);
    expect(feedback).not.toMatch(/GRANT[^;]*(UPDATE|DELETE)[^;]*creator_list_member_feedback/);
    expect(feedback).toMatch(/agent_nur_lesen_insert/);
    expect(feedback).toMatch(/archiv_kein_zugriff_select/);
    expect(feedback).toMatch(/testunternehmen_hide/);
  });

  it('lässt Einträge stehen: keine Policy für Löschen oder Bearbeiten, DELETE-Recht entzogen', () => {
    expect(feedback).not.toMatch(/FOR (DELETE|UPDATE)/);
    expect(feedback).toMatch(/REVOKE DELETE ON public\.creator_list_member_feedback FROM anon, authenticated;/);
  });

  it('lässt Gäste nur mit Feedback-Recht lesen und schreiben, Schreiben nur als sie selbst', () => {
    expect(feedback).toMatch(/ls\.rechte = 'feedback'/);
    expect(feedback).toMatch(/author_id IS NOT DISTINCT FROM auth\.uid\(\)/);
    expect(feedback).toMatch(/gast_has_share\('creator_list', list_id, true\)/);
  });

  it('liefert Zeilen-IDs nur auf Anforderung und nur an Gäste mit Feedback-Recht', () => {
    expect(zeilenId).toMatch(/p_mit_zeilen_id boolean DEFAULT false/);
    expect(zeilenId).toMatch(/GRANT EXECUTE ON FUNCTION public\.share_liste_lesen\(text, uuid, boolean\) TO service_role;/);
    expect(zeilenId).toMatch(/REVOKE ALL ON FUNCTION public\.share_liste_lesen\(text, uuid, boolean\) FROM PUBLIC, anon, authenticated;/);
    expect(zeilenId).toMatch(/masterliste_feedback_gast_lesen\(p_list_id\)/);
  });
});
