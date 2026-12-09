// Drawer „Creator anschreiben“: Vorauswahl, Filter, Suche, Shift-Bereich, Inline-Mail, Senden, Nachfassen.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { authorizedFetch } from '../core/auth/getAccessToken.js';
import { openCreatorAnfrage } from '../modules/creator-anfrage/creatorAnfrageDrawer.js';
import { makeDb } from './CreatorAnfrageTestKit.js';

vi.mock('../core/auth/getAccessToken.js', () => ({ authorizedFetch: vi.fn() }));

const VORLAGEN = [
  { id: 'v-c', name: 'Standard Creator', dokument_typ: 'creator_anfrage', empfaenger_typ: 'creator', is_standard: true, betreff: 'Hi {{vorname}}', body: 'Text an {{vorname}}' },
  { id: 'v-m', name: 'Standard Management', dokument_typ: 'creator_anfrage', empfaenger_typ: 'management', is_standard: true, betreff: 'Creator für {{casting}}', body: 'Hallo {{vorname}},\n{{creator_liste}}' },
  { id: 'v-n', name: 'Nachfassen', dokument_typ: 'creator_nachfassen', empfaenger_typ: null, is_standard: true, betreff: 'Kurz nachgefragt', body: 'Noch Interesse?' },
];

const LISTE = { id: 'cast-1', name: 'Sommer' };
const dbMitVorlagen = () => makeDb({ mailvorlage: VORLAGEN.map((v) => ({ ...v })) });

async function oeffnen(db = dbMitVorlagen(), extra = {}) {
  const drawer = await openCreatorAnfrage({ liste: LISTE, db, ...extra });
  return { db, drawer, panel: document.getElementById('creator-anfrage-drawer') };
}

const sendBtn = (panel) => panel.querySelector('[data-action="send"]');
const sichtbar = (panel) => [...panel.querySelectorAll('[data-zeile]')].map((box) => box.dataset.zeile);
const checked = (panel) => [...panel.querySelectorAll('[data-zeile]:checked')].map((box) => box.dataset.zeile).sort();
const item = (db, id) => db.tables.creator_auswahl_items.find((row) => row.id === id);

function change(el, value) {
  if (typeof value === 'boolean') el.checked = value; else if (value !== undefined) el.value = value;
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

function klick(panel, id, { shift = false } = {}) {
  const box = panel.querySelector(`[data-zeile="${id}"]`);
  box.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, shiftKey: shift }));
  change(box, !box.checked);
}

describe('Creator-Anfrage-Drawer', () => {
  afterEach(() => {
    document.getElementById('creator-anfrage-drawer')?.remove();
    document.getElementById('creator-anfrage-drawer-overlay')?.remove();
    delete window.toastSystem;
    authorizedFetch.mockReset();
  });

  it('zeigt links die offenen Empfänger vorausgewählt und rechts den Text', async () => {
    const { panel } = await oeffnen();
    expect(panel.querySelector('.drawer-title').textContent).toBe('Creator anschreiben');
    expect(panel.querySelectorAll('.creator-anfrage-spalte')).toHaveLength(2);
    expect(panel.querySelector('.creator-anfrage-spalte--text [data-body]')).not.toBeNull();
    expect(sichtbar(panel)).toEqual(['i-anna', 'i-ben', 'i-cem']);
    expect(checked(panel)).toEqual(['i-anna', 'i-ben', 'i-cem']);
    expect(sendBtn(panel).textContent).toBe('2 Mails senden');
    expect(panel.querySelector('[data-summe]').textContent).toBe('3 Creator · 1 an Creator · 1 an Managements');
    expect([...panel.querySelectorAll('[data-anfrage-filter-opt]')].map((tab) => tab.textContent.trim()))
      .toEqual(['Offen (3)', 'Alle mit Mail (3)', 'Ohne Mail (1)']);
    expect(panel.querySelector('[data-betreff]').value).toBe('Hi {{vorname}}');
    expect(panel.querySelector('.creator-anfrage-vorschau__betreff').textContent).toBe('Hi Anna');
  });

  it('zeigt das Management in der Zeile, die Adresswahl nur einmal und die Bündelung', async () => {
    const { panel } = await oeffnen();
    const ben = panel.querySelector('[data-zeile="i-ben"]').closest('.creator-anfrage-zeile');
    const cem = panel.querySelector('[data-zeile="i-cem"]').closest('.creator-anfrage-zeile');
    expect(ben.textContent).toContain('über Studio One');
    expect(ben.textContent).toContain('2 in 1 Mail');
    expect(ben.querySelector('[data-ap-wahl="m-1"]')).not.toBeNull();
    expect(cem.querySelector('[data-ap-wahl]')).toBeNull();
    expect(cem.classList.contains('is-folge')).toBe(true);

    klick(panel, 'i-cem');
    expect(panel.querySelector('[data-zeile="i-ben"]').closest('.creator-anfrage-zeile').textContent).not.toContain('in 1 Mail');
  });

  it('wählt mit der Sammel-Checkbox alle sichtbaren ab und wechselt auf den Management-Text', async () => {
    const { panel } = await oeffnen();
    klick(panel, 'i-anna');
    expect(sendBtn(panel).textContent).toBe('1 Mail senden');
    expect(panel.querySelector('[data-anfrage-typ-opt][data-value="management"]').getAttribute('aria-checked')).toBe('true');
    expect(panel.querySelector('.creator-anfrage-vorschau__text').textContent).toBe('Hallo zusammen,\n- Ben Kurz\n- Cem Yilmaz');
    expect(panel.querySelector('[data-alle]').indeterminate).toBe(true);

    change(panel.querySelector('[data-alle]'), false);
    expect(checked(panel)).toEqual([]);
    expect(sendBtn(panel).disabled).toBe(true);
    expect(panel.querySelector('[data-summe]').textContent).toBe('Niemand ausgewählt');
  });

  it('wählt mit Shift-Klick einen Bereich', async () => {
    const { panel } = await oeffnen();
    change(panel.querySelector('[data-alle]'), false);
    klick(panel, 'i-anna');
    klick(panel, 'i-cem', { shift: true });
    expect(checked(panel)).toEqual(['i-anna', 'i-ben', 'i-cem']);
    klick(panel, 'i-ben');
    expect(checked(panel)).toEqual(['i-anna', 'i-cem']);
  });

  it('filtert mit Reitern und Suche, Auswahl außerhalb der Ansicht bleibt', async () => {
    const db = dbMitVorlagen();
    item(db, 'i-anna').gebucht = true;
    const { panel } = await oeffnen(db);
    expect(sichtbar(panel)).toEqual(['i-ben', 'i-cem']);

    panel.querySelector('[data-anfrage-filter-opt][data-value="alle"]').click();
    expect(sichtbar(panel)).toEqual(['i-anna', 'i-ben', 'i-cem']);
    expect(panel.querySelector('[data-zeile="i-anna"]').closest('.creator-anfrage-zeile').textContent).toContain('Gebucht');
    klick(panel, 'i-anna');

    const suche = panel.querySelector('[data-suche]');
    suche.value = 'cem';
    suche.dispatchEvent(new Event('input', { bubbles: true }));
    expect(sichtbar(panel)).toEqual(['i-cem']);
    expect(document.activeElement === suche || panel.contains(suche)).toBe(true);
    expect(sendBtn(panel).textContent).toBe('2 Mails senden');
  });

  it('speichert eine Inline-Mail am Eintrag und wählt den Creator aus', async () => {
    const { db, drawer, panel } = await oeffnen();
    panel.querySelector('[data-anfrage-filter-opt][data-value="ohne"]').click();
    change(panel.querySelector('[data-mail-fuer="i-dora"]'), 'dora@creator.test');
    await vi.waitFor(() => expect(sendBtn(panel).textContent).toBe('3 Mails senden'));
    expect(item(db, 'i-dora').email).toBe('dora@creator.test');
    expect(drawer.auswahl.anfrage.has('i-dora')).toBe(true);
    expect(panel.querySelector('[data-feedback]').textContent).toBe('Mail gespeichert, Dora Lang ausgewählt.');
  });

  it('lehnt eine ungültige Inline-Mail ab', async () => {
    const { db, panel } = await oeffnen();
    panel.querySelector('[data-anfrage-filter-opt][data-value="ohne"]').click();
    change(panel.querySelector('[data-mail-fuer="i-dora"]'), 'kaputt');
    expect(panel.querySelector('[data-feedback]').textContent).toContain('nicht gültig');
    expect(item(db, 'i-dora').email).toBeUndefined();
  });

  it('sendet beide Texte und die Wahl an den Server', async () => {
    window.toastSystem = { show: vi.fn() };
    const onSent = vi.fn();
    authorizedFetch.mockResolvedValue({ ok: true, json: async () => ({ sent: 2, failed: 0, total: 2, errors: [] }) });
    const { panel } = await oeffnen(undefined, { onSent });
    change(panel.querySelector('[data-ap-wahl="m-1"] input[type="hidden"]'), 'ap-lea');
    panel.querySelector('[data-body]').value = 'Eigener Text';
    panel.querySelector('[data-body]').dispatchEvent(new Event('input', { bubbles: true }));

    sendBtn(panel).click();
    await vi.waitFor(() => expect(onSent).toHaveBeenCalled());
    const [url, init] = authorizedFetch.mock.calls[0];
    expect(url).toBe('/.netlify/functions/creator-anfrage-send');
    const body = JSON.parse(init.body);
    expect(body).toMatchObject({
      castingId: 'cast-1',
      art: 'anfrage',
      wahl: { ansprechpartner: { 'm-1': 'ap-lea' } },
      texte: {
        creator: { betreff: 'Hi {{vorname}}', body: 'Eigener Text', vorlageId: 'v-c' },
        management: { vorlageId: 'v-m' },
      },
    });
    expect(body.eintraege.sort()).toEqual(['i-anna', 'i-ben', 'i-cem']);
    expect(window.toastSystem.show).toHaveBeenCalledWith('Creator-Anfrage: 2 gesendet', 'success');
  });

  it('sendet nicht ohne Text', async () => {
    const { panel } = await oeffnen(makeDb({ mailvorlage: [] }));
    sendBtn(panel).click();
    await Promise.resolve();
    expect(authorizedFetch).not.toHaveBeenCalled();
    expect(panel.querySelector('[data-feedback]').textContent).toContain('fehlen');
  });

  it('fasst Angefragte ohne Antwort mit der Nachfassen-Vorlage nach', async () => {
    const db = dbMitVorlagen();
    db.tables.creator_anfrage.push({ id: 'a1', creator_auswahl_id: 'cast-1', empfaenger_typ: 'creator', email: 'anna@creator.test', created_at: '2026-11-20T10:00:00Z' });
    db.tables.creator_anfrage_eintrag.push({ id: 'e1', anfrage_id: 'a1', item_id: 'i-anna', creator_auswahl_id: 'cast-1', created_at: '2026-11-20T10:00:00Z' });
    item(db, 'i-anna').angefragt = true;

    const { panel } = await oeffnen(db);
    expect(sichtbar(panel)).toEqual(['i-ben', 'i-cem']);
    panel.querySelector('[data-anfrage-filter-opt][data-value="alle"]').click();
    expect(panel.querySelector('[data-zeile="i-anna"]').closest('.creator-anfrage-zeile').textContent).toContain('angefragt 20.11.2026');
    const tab = panel.querySelector('[data-anfrage-modus-opt][data-value="nachfassen"]');
    expect(tab.textContent.trim()).toBe('Nachfassen (1)');

    tab.click();
    expect(sichtbar(panel)).toEqual(['i-anna']);
    expect(checked(panel)).toEqual(['i-anna']);
    expect(panel.querySelector('[data-anfrage-filter-opt][data-value="bereit"]').textContent.trim()).toBe('Ohne Antwort (1)');
    expect(panel.querySelector('[data-betreff]').value).toBe('Kurz nachgefragt');
    expect(sendBtn(panel).textContent).toBe('1 Mail senden');
  });
});
