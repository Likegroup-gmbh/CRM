import { describe, it, expect, afterEach } from 'vitest';
import { hasIcon, normalizeIconKey } from '../core/icons/IconSystem.js';
import { sharePopover } from '../core/components/SharePopover.js';
import { linkFeldHtml } from '../core/components/sharePopoverErgebnis.js';
import { zugangHtml } from '../core/components/sharePopoverZugaenge.js';
import { flush, popoverEl, richteEin } from './sharePopoverTestKit.js';

// Icons des Teilen-Dropdowns nach Paper „Components – Icons (Hugeicons)“:
// Duplizieren (copy-01), Link kopieren (link-04), Gesperrt (square-lock-02). Keine Heroicons.

afterEach(() => {
  sharePopover.close();
  document.body.innerHTML = '';
});

describe('Teilen-Dropdown: Hugeicons', () => {
  it('die drei Icons sind im Icon-System hinterlegt, „Link kopieren“ ist link-04', () => {
    expect(hasIcon('duplizieren')).toBe(true);
    expect(hasIcon('gesperrt')).toBe(true);
    expect(normalizeIconKey('link-kopieren')).toBe('produktions-link');
    expect(hasIcon('link-kopieren')).toBe(true);
  });

  it('Linkfeld: Link-Icon links, Duplizieren zum Kopieren', () => {
    const vorlage = document.createElement('template');
    vorlage.innerHTML = linkFeldHtml('https://x/l#abc');
    expect(vorlage.content.querySelector('.share-popover__linkfeld-icon use[href="#crm-icon-produktions-link"]')).toBeTruthy();
    expect(vorlage.content.querySelector('[data-sp="copy"] use[href="#crm-icon-duplizieren"]')).toBeTruthy();
    expect(vorlage.innerHTML).not.toContain('crm-icon-document-duplicate');
  });

  it('Zugangszeile: Link kopieren mit link-04', () => {
    const vorlage = document.createElement('template');
    vorlage.innerHTML = zugangHtml(
      { id: 'l1', token: null, zugangsart: 'link', link_abrufbar: true, label: 'Link 1', rechte: 'ansehen', created_at: '2026-12-02' },
      { origin: 'https://x' },
    );
    expect(vorlage.content.querySelector('[data-sp="link-holen"] use[href="#crm-icon-produktions-link"]')).toBeTruthy();
  });

  it('Formular: Rechte fest mit Schloss (Gesperrt), „Link für Konten“ mit Duplizieren, „Link erstellen“ mit Link', async () => {
    const { anker } = richteEin();
    await sharePopover.open({ anker, entityType: 'creator_list', entityId: 'cl1', entityName: 'Mobilfunk' });
    await flush();
    sharePopover.form.zugangsart = 'link';
    sharePopover.zeige('form');

    expect(popoverEl().querySelector('[data-sp-rechte] use[href="#crm-icon-gesperrt"]')).toBeTruthy();
    expect(popoverEl().querySelector('[data-sp="konto-link"] use[href="#crm-icon-duplizieren"]')).toBeTruthy();
    expect(popoverEl().querySelector('[data-sp="submit"] use[href="#crm-icon-produktions-link"]')).toBeTruthy();
    expect(popoverEl().innerHTML).not.toMatch(/#crm-icon-(document-duplicate|lock-closed)"/);
  });
});
