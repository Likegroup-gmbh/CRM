import { describe, it, expect, afterEach, vi } from 'vitest';
import { sharePopover } from '../core/components/SharePopover.js';
import { registriereTeilenAdapter } from '../core/components/shareTeilenKnopf.js';
import { menueEintraege, zugangHtml } from '../core/components/sharePopoverZugaenge.js';
import { bodiesVon, flush, popoverEl, richteEin } from './sharePopoverTestKit.js';

const CODE_SHARE = { id: 'c1', token: 'b'.repeat(48), zugangsart: 'code', label: 'Kim', rechte: 'ansehen', created_at: '2026-12-01' };
const LINK_SHARE = { id: 'l1', token: null, zugangsart: 'link', label: 'Link 1', rechte: 'ansehen', created_at: '2026-12-02' };

afterEach(() => {
  sharePopover.close();
  document.body.innerHTML = '';
  vi.clearAllMocks();
});

const aktionen = (share, opts = { rechteWaehlbar: true }) => menueEintraege(share, opts).filter(Boolean).map((e) => e[0]);

describe('Zugänge: Menü je Zugangsart', () => {
  it('Link-Zugang: neuer Link und Code hinzufügen, kein Code-Rotieren, kein Feedback', () => {
    expect(aktionen(LINK_SHARE)).toEqual(['share-rename', 'share-mail', 'share-rotate-link', 'share-add-code', 'share-revoke']);
  });

  it('Code-Zugang: neuer Code und Feedback nur, wenn die Ressource es erlaubt', () => {
    expect(aktionen(CODE_SHARE)).toEqual(['share-rename', 'share-mail', 'share-rotate', 'share-rechte', 'share-revoke']);
    expect(aktionen(CODE_SHARE, { rechteWaehlbar: false })).not.toContain('share-rechte');
  });

  it('Link-Zugang ohne gespeicherten Link hat kein „Link kopieren“, Code-Zugänge den Gast-Link', () => {
    const div = document.createElement('div');
    div.innerHTML = zugangHtml(LINK_SHARE, { origin: 'https://x' }) + zugangHtml(CODE_SHARE, { origin: 'https://x' });
    const [link, code] = div.querySelectorAll('.share-popover__zugang');
    expect(link.querySelector('[data-sp="copy"], [data-sp="link-holen"]')).toBeNull();
    expect(link.querySelector('.share-popover__tag').textContent).toBe('Ohne Code');
    expect(code.querySelector('[data-sp="copy"]').dataset.text).toBe(`https://x/share/${CODE_SHARE.token}`);
  });
});

describe('Zugänge: Aktionen', () => {
  it('erzeugt einen neuen Link und zeigt ihn einmalig an der Zeile', async () => {
    const neu = `https://x/l#${'c'.repeat(48)}`;
    const { anker, supabase } = richteEin({ shares: [{ ...LINK_SHARE }], antworten: { rotate_link: () => ({ link: neu }) } });
    await sharePopover.open({ anker, entityType: 'creator_list', entityId: 'cl1' });
    await flush();
    sharePopover.zeige('zugaenge');

    await sharePopover.rowAction('share-rotate-link', 'l1');
    await flush();

    expect(bodiesVon(supabase, 'rotate_link')[0]).toMatchObject({ shareId: 'l1' });
    expect(popoverEl().querySelector('[data-share-id="l1"] [data-sp-frisch]').textContent).toContain(neu);
  });

  it('sendet einen Link-Zugang per Mail mit frischem Link, weil der alte nur gehasht vorliegt', async () => {
    const neu = `https://x/l#${'d'.repeat(48)}`;
    const { anker, supabase } = richteEin({
      shares: [{ ...LINK_SHARE }],
      antworten: { rotate_link: () => ({ link: neu }), plan: () => ({ plan: { guest: ['kim@kunde.de'], listLink: [], blocked: [] } }) },
    });
    await sharePopover.open({ anker, entityType: 'sourcing', entityId: 's1' });
    await flush();
    sharePopover.zeige('zugaenge');
    sharePopover.openRowMail('l1');
    sharePopover.rowMail.field.setEmails(['kim@kunde.de']);

    await sharePopover.sendRowMail();
    await flush();

    const resend = bodiesVon(supabase, 'resend')[0];
    expect(resend).toMatchObject({ shareId: 'l1', token: 'd'.repeat(48) });
    expect(JSON.stringify(resend)).not.toMatch(/"code"/);
  });
});

describe('Zugänge: Ressourcen mit einem Zugang (Skript-Paket)', () => {
  it('zeigt den bestehenden Zugang statt des Formulars, ohne „Neuer Zugang“', async () => {
    const onKlick = vi.fn();
    registriereTeilenAdapter('skript_paket', {
      vorbereiten: async () => ({ entityId: 'p1', entityName: 'Sommer' }),
      zusatz: { titel: 'Skripte', label: () => '3 ausgewählt · Ändern', onKlick },
    });
    const { anker } = richteEin({ shares: [CODE_SHARE] });
    await sharePopover.open({ anker, entityType: 'skript_paket' });
    await flush();

    expect(sharePopover.ansicht).toBe('zugaenge');
    const el = popoverEl();
    expect(el.querySelector('[data-sp="weiterer"]')).toBeNull();
    expect(el.querySelector('[data-sp="zurueck"]')).toBeNull();
    el.querySelector('[data-sp="zusatz"]').click();
    expect(onKlick).toHaveBeenCalledWith(anker, expect.objectContaining({ entityId: 'p1' }), sharePopover);
  });
});
