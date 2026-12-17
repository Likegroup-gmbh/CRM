import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { sharePopover } from '../core/components/SharePopover.js';
import { zugangHtml } from '../core/components/sharePopoverZugaenge.js';
import { bodiesVon, flush, popoverEl, richteEin } from './sharePopoverTestKit.js';

const TOKEN = 'a'.repeat(48);
const LINK = `https://x/l#${TOKEN}`;
const LINK_ABRUFBAR = { id: 'l1', token: null, zugangsart: 'link', link_abrufbar: true, label: 'Link 1', rechte: 'ansehen', created_at: '2026-12-02' };
const LINK_ALT = { ...LINK_ABRUFBAR, id: 'l2', link_abrufbar: false };
const CODE_MIT_TOKEN = { id: 'c1', token: 'b'.repeat(48), zugangsart: 'code', link_abrufbar: true, label: 'Kim', rechte: 'ansehen', created_at: '2026-12-01' };
const CODE_NUR_HASH = { id: 'c2', token: null, zugangsart: 'code', link_abrufbar: true, label: 'Svenja', rechte: 'ansehen', created_at: '2026-12-03' };

let writeText;

beforeEach(() => {
  writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
});

afterEach(() => {
  sharePopover.close();
  document.body.innerHTML = '';
  vi.clearAllMocks();
  delete navigator.clipboard;
});

function zeilen(...shares) {
  const div = document.createElement('div');
  div.innerHTML = shares.map((share) => zugangHtml(share, { origin: 'https://x' })).join('');
  return [...div.querySelectorAll('.share-popover__zugang')];
}

async function oeffneZugaenge(shares, antworten) {
  // Kopien: das Dropdown ändert `link_abrufbar` an den geladenen Zeilen.
  const { anker, supabase } = richteEin({ shares: shares.map((share) => ({ ...share })), antworten });
  await sharePopover.open({ anker, entityType: 'creator_list', entityId: 'cl1' });
  await flush();
  sharePopover.zeige('zugaenge');
  return supabase;
}

describe('Zugänge: Link kopieren in der Zeile', () => {
  it('abrufbarer Link-Zugang holt den Link vom Server, ältere ohne gespeicherten Link haben kein Icon', () => {
    const [abrufbar, alt] = zeilen(LINK_ABRUFBAR, LINK_ALT);
    const knopf = abrufbar.querySelector('[data-sp="link-holen"]');
    expect(knopf.dataset.shareId).toBe('l1');
    expect(knopf.getAttribute('aria-label')).toBe('Link kopieren');
    expect(abrufbar.querySelector('[data-sp="copy"]')).toBeNull();
    expect(alt.querySelector('[data-sp="link-holen"], [data-sp="copy"]')).toBeNull();
  });

  it('Code-Zugang kopiert lokal, ohne Klartext-Token (nach „Code hinzufügen“) per Server', () => {
    const [mitToken, nurHash] = zeilen(CODE_MIT_TOKEN, CODE_NUR_HASH);
    expect(mitToken.querySelector('[data-sp="copy"]').dataset.text).toBe(`https://x/share/${CODE_MIT_TOKEN.token}`);
    expect(mitToken.querySelector('[data-sp="link-holen"]')).toBeNull();
    expect(nurHash.querySelector('[data-sp="link-holen"]').getAttribute('aria-label')).toBe('Gast-Link kopieren');
  });

  it('Klick holt den Link per get_link und legt ihn in die Zwischenablage', async () => {
    const supabase = await oeffneZugaenge([LINK_ABRUFBAR], { get_link: () => ({ success: true, link: LINK }) });

    popoverEl().querySelector('[data-sp="link-holen"]').click();
    await flush();

    expect(bodiesVon(supabase, 'get_link')).toEqual([{ action: 'get_link', shareId: 'l1' }]);
    expect(writeText).toHaveBeenCalledWith(LINK);
    expect(window.toastSystem.success).toHaveBeenCalledWith('Link kopiert.');
    expect(bodiesVon(supabase, 'rotate_link')).toHaveLength(0);
  });

  it('Zugang ohne gespeicherten Link: Fehlermeldung, kein Kopieren, Icon verschwindet', async () => {
    await oeffneZugaenge([LINK_ABRUFBAR], {
      get_link: () => ({ error: 'Dieser Link lässt sich nicht mehr anzeigen.', nichtAbrufbar: true }),
    });

    popoverEl().querySelector('[data-sp="link-holen"]').click();
    await flush();

    expect(writeText).not.toHaveBeenCalled();
    expect(window.toastSystem.error).toHaveBeenCalledWith('Dieser Link lässt sich nicht mehr anzeigen.');
    expect(popoverEl().querySelector('[data-sp="link-holen"]')).toBeNull();
  });
});

describe('Zugänge: älterer Link-Zugang wird kopierbar, sobald sein Link neu erzeugt ist', () => {
  it('„Neuen Link erzeugen“ zeigt danach das Kopieren-Icon', async () => {
    await oeffneZugaenge([{ ...LINK_ALT }], { rotate_link: () => ({ link: LINK }) });
    expect(popoverEl().querySelector('[data-sp="link-holen"]')).toBeNull();

    await sharePopover.rowAction('share-rotate-link', 'l2');
    await flush();

    expect(popoverEl().querySelector('[data-share-id="l2"] [data-sp-frisch]').textContent).toContain(LINK);
    expect(popoverEl().querySelector('[data-sp="link-holen"]').dataset.shareId).toBe('l2');
  });
});

describe('Zugänge: Nachsenden mit abrufbarem Link', () => {
  it('erzeugt keinen neuen Link und schickt keinen Token mit, der Server nimmt den gespeicherten', async () => {
    const supabase = await oeffneZugaenge([LINK_ABRUFBAR], {
      plan: () => ({ plan: { guest: ['kim@kunde.de'], listLink: [], blocked: [] } }),
    });
    sharePopover.openRowMail('l1');
    expect(popoverEl().querySelector('.share-plan-note')).toBeNull();
    sharePopover.rowMail.field.setEmails(['kim@kunde.de']);

    await sharePopover.sendRowMail();
    await flush();

    expect(bodiesVon(supabase, 'rotate_link')).toHaveLength(0);
    const resend = bodiesVon(supabase, 'resend')[0];
    expect(resend).toMatchObject({ shareId: 'l1' });
    expect(resend.token).toBeUndefined();
  });

  it('ältere Link-Zugänge warnen weiter vor dem neuen Link', async () => {
    await oeffneZugaenge([LINK_ALT]);
    sharePopover.openRowMail('l2');
    expect(popoverEl().querySelector('.share-plan-note').textContent).toContain('neuer Link');
  });
});

describe('Zugänge laden, solange die Migration 20270121 fehlt', () => {
  it('fragt ohne link_abrufbar erneut ab und zeigt die Zugänge, nur ohne Link-Icon', async () => {
    const { anker, supabase } = richteEin({ shares: [{ ...LINK_ABRUFBAR, link_abrufbar: undefined }, { ...CODE_MIT_TOKEN }], ohneAbrufbar: true });
    await sharePopover.open({ anker, entityType: 'creator_list', entityId: 'cl1' });
    await flush();
    sharePopover.zeige('zugaenge');

    const abfragen = supabase.kette.select.mock.calls.map(([spalten]) => spalten);
    expect(abfragen).toHaveLength(2);
    expect(abfragen[0]).toContain('link_abrufbar');
    expect(abfragen[1]).not.toContain('link_abrufbar');
    expect(popoverEl().textContent).not.toContain('Fehler beim Laden');
    expect(popoverEl().querySelectorAll('.share-popover__zugang')).toHaveLength(2);
    expect(popoverEl().querySelector('[data-sp="link-holen"]')).toBeNull();
  });
});
