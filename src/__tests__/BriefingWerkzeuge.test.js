// BriefingWerkzeuge.test.js
// Eingebettetes Briefing im Produktions-Tab: Die Aktionen stehen in den Zonen der Seite statt im
// Dokument. Umschalter links in der Werkzeugleiste, Bearbeiten rechts, Teilen und ⋯ in der Topbar.

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

vi.mock('../modules/briefing/BriefingProdukte.js', () => ({
  loadBriefingProdukte: vi.fn(async () => []),
  loadBriefingProduktDetails: vi.fn(async () => [])
}));

import { BriefingDetail } from '../modules/briefing/BriefingDetail.js';
import { setToolbarMenuSeitenAbschnitt } from '../core/components/ToolbarMenu.js';

const ROW = {
  id: 'b1',
  aktivierung_name: 'Sommer',
  bereich: 'influencer_marketing',
  is_draft: false,
  produktion_id: 'p1',
  persona_ids: [],
  unternehmen: { id: 'u1', firmenname: 'Firma', logo_url: null },
  marke: null
};

function supabaseStub(row) {
  const query = {
    select: () => query,
    eq: () => query,
    order: async () => ({ data: [], error: null }),
    single: async () => ({ data: { ...row }, error: null })
  };
  return { from: () => query };
}

function slots() {
  const make = () => document.body.appendChild(document.createElement('div'));
  return { ansicht: make(), werkzeuge: make(), teilen: make(), menu: make() };
}

const iconVon = (el) => el?.querySelector('svg use')?.getAttribute('href');

describe('BriefingDetail mit Slots der Produktionsseite', () => {
  let host;
  let chrome;

  function setup(row = ROW) {
    window.supabase = supabaseStub(row);
  }

  beforeEach(() => {
    host = document.body.appendChild(document.createElement('div'));
    chrome = slots();
    setup();
    window.isAdmin = () => true;
    window.isInternal = () => true;
    window.canCreate = () => true;
    window.setHeadline = vi.fn();
    window.setContentSafely = vi.fn();
    window.navigateTo = vi.fn();
    window.validatorSystem = { sanitizeHtml: (s) => String(s ?? '') };
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('Dokument ohne Aktionsleiste, die Aktionen stehen in den Slots', async () => {
    const doc = new BriefingDetail();
    await doc.mountEmbedded(host, 'b1', { chrome });

    expect(host.querySelector('.briefing-doc-head')).toBeNull();
    expect(host.querySelector('#btn-edit-briefing, #btn-delete-briefing, #btn-briefing-fields-toggle')).toBeNull();
    expect(host.textContent).toContain('Sommer');

    const [kompakt, alle] = chrome.ansicht.querySelectorAll('.view-toggle .mdc-btn');
    expect(kompakt.textContent.trim()).toBe('Komprimiert');
    expect(kompakt.classList.contains('active')).toBe(true);
    expect(alle.textContent.trim()).toBe('Alle Felder');

    const bearbeiten = chrome.werkzeuge.querySelector('#btn-edit-briefing');
    expect(bearbeiten.classList.contains('mdc-btn--ghost')).toBe(true);
    expect(iconVon(bearbeiten)).toBe('#crm-icon-bearbeiten');
    expect(chrome.werkzeuge.querySelector('[data-briefing-status]')).not.toBeNull();
    doc.destroy();
  });

  it('Teilen als Ghost-Popover mit Link kopieren und Per E-Mail senden', async () => {
    const doc = new BriefingDetail();
    await doc.mountEmbedded(host, 'b1', { chrome });

    const toggle = chrome.teilen.querySelector('.actions-toggle');
    expect(toggle.classList.contains('mdc-btn--ghost')).toBe(true);
    expect(toggle.textContent.trim()).toBe('Teilen');
    expect(iconVon(toggle)).toBe('#crm-icon-teilen');
    expect(chrome.teilen.querySelector('.toolbar-menu--teilen')).not.toBeNull();
    expect(chrome.teilen.querySelector('#btn-briefing-link-kopieren')).not.toBeNull();
    expect(chrome.teilen.querySelector('#btn-anschreiben-briefing').textContent.trim()).toBe('Per E-Mail senden');
    doc.destroy();
  });

  it('⋯ mit Abschnitt Briefing (Duplizieren, Löschen rot), danach der Abschnitt der Produktion', async () => {
    setToolbarMenuSeitenAbschnitt('<button type="button" class="action-item" id="produktion-name">Name bearbeiten</button>');
    const doc = new BriefingDetail();
    await doc.mountEmbedded(host, 'b1', { chrome });

    const eintraege = [...chrome.menu.querySelector('.actions-dropdown').children];
    expect(eintraege.map(el => el.id || el.className)).toEqual([
      'action-section-title', 'btn-duplicate-briefing', 'btn-delete-briefing', 'action-separator', 'produktion-name'
    ]);
    expect(eintraege[0].textContent).toBe('Briefing');
    const loeschen = chrome.menu.querySelector('#btn-delete-briefing');
    expect(loeschen.classList.contains('action-danger')).toBe(true);
    expect(loeschen.textContent.trim()).toBe('Briefing löschen');
    doc.destroy();
    setToolbarMenuSeitenAbschnitt('');
  });

  it('Entwurf ohne Kunde-Rechte: Teilen nur mit Link, ohne Recht kein ⋯', async () => {
    setup({ ...ROW, is_draft: true, produktion_id: null });
    window.isAdmin = () => false;
    window.currentUser = { permissions: { briefing: { can_delete: false } } };
    const doc = new BriefingDetail();
    await doc.mountEmbedded(host, 'b1', { chrome });

    expect(chrome.teilen.querySelector('#btn-briefing-link-kopieren')).not.toBeNull();
    expect(chrome.teilen.querySelector('#btn-anschreiben-briefing')).toBeNull();
    expect(chrome.menu.innerHTML).toBe('');
    doc.destroy();
    delete window.currentUser;
  });

  it('Extern: kein Teilen', async () => {
    window.isInternal = () => false;
    const doc = new BriefingDetail();
    await doc.mountEmbedded(host, 'b1', { chrome });

    expect(chrome.teilen.innerHTML).toBe('');
    doc.destroy();
  });

  it('„Alle Felder“ schaltet um, Bearbeiten aus der Werkzeugleiste öffnet den Wizard', async () => {
    const doc = new BriefingDetail();
    await doc.mountEmbedded(host, 'b1', { chrome });

    chrome.ansicht.querySelector('#btn-briefing-ansicht-alle').click();
    await vi.waitFor(() => expect(chrome.ansicht.querySelector('#btn-briefing-ansicht-alle').classList.contains('active')).toBe(true));
    expect(doc.compactView).toBe(false);

    chrome.werkzeuge.querySelector('#btn-edit-briefing').click();
    await vi.waitFor(() => expect(window.navigateTo).toHaveBeenCalledWith('/briefing/b1/edit'));
    doc.destroy();
  });

  it('destroy leert die Slots; ein veralteter Mount räumt die Slots des neuen nicht ab', async () => {
    const alt = new BriefingDetail();
    const laeuft = alt.mountEmbedded(host, 'b1', { chrome });
    alt.destroy();

    const neu = new BriefingDetail();
    await neu.mountEmbedded(host, 'b1', { chrome });
    await laeuft;
    alt.destroy();

    expect(chrome.werkzeuge.querySelector('#btn-edit-briefing')).not.toBeNull();
    neu.destroy();
    for (const slot of Object.values(chrome)) expect(slot.innerHTML).toBe('');
  });
});
