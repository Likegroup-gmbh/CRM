import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../core/ablage/ablageFremdlink.js', () => ({
  fremdlinkHinterlegen: vi.fn(),
  fremdlinkEntfernen: vi.fn(),
  fremdlinkDateien: vi.fn()
}));

import { fremdlinkEntfernen, fremdlinkHinterlegen } from '../core/ablage/ablageFremdlink.js';
import { renderContentCell } from '../modules/kampagne/videoTableMediaCells.js';
import { bindSharePointLink } from '../modules/kampagne/videoTableSharePointLinkAktion.js';
import { mitSharePointLinks } from '../modules/kampagne/videoTableQueries.js';

const LINK = 'https://firma.sharepoint.com/:v:/s/Team/Eabc';

let ctrl;
let t;
let toasts;

function aufbauen(video = {}) {
  const koop = { id: 'k1' };
  t = { kooperationen: [koop], videos: { k1: [{ id: 'v1', kooperation_id: 'k1', ...video }] } };
  document.body.innerHTML = `<div class="kooperation-video-grid"><div class="col-link-content"><div class="video-field-wrapper" data-video-id="v1">${renderContentCell(koop, t.videos.k1[0])}</div></div></div>`;
  ctrl = new AbortController();
  bindSharePointLink(t, document.querySelector('.kooperation-video-grid'), ctrl.signal);
}

const zelle = () => document.querySelector('.video-field-wrapper');
const klick = (sel) => zelle().querySelector(sel).dispatchEvent(new MouseEvent('click', { bubbles: true }));
const clipboard = (text) => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { readText: vi.fn(async () => text), writeText: vi.fn() } });

function paste(target, text) {
  const e = new Event('paste', { bubbles: true, cancelable: true });
  e.clipboardData = { getData: () => text };
  target.dispatchEvent(e);
  return e;
}

beforeEach(() => {
  toasts = [];
  window.canFeature = (f) => f === 'mediaUpload';
  window.toastSystem = { show: (text, typ, _d, opts) => toasts.push({ text, typ, opts }) };
  fremdlinkHinterlegen.mockReset().mockResolvedValue({ sharepoint_link: LINK, name: 'Final.mp4', ordner: false, vorher: null });
  fremdlinkEntfernen.mockReset().mockResolvedValue({ ok: true, vorher: LINK });
});

afterEach(() => {
  ctrl?.abort();
  delete window.canFeature;
  delete window.toastSystem;
});

describe('SharePoint-Link in der Content-Zelle', () => {
  it('nur mit Upload-Recht sichtbar; mit Link: Kunden-Link, Öffnen, Entfernen', () => {
    window.canFeature = () => false;
    expect(renderContentCell({ id: 'k1' }, { id: 'v1', sharepoint_link: LINK })).not.toContain('sp-link');
    window.canFeature = (f) => f === 'mediaUpload';
    const html = renderContentCell({ id: 'k1' }, { id: 'v1', sharepoint_link: LINK });
    expect(html).toContain('data-action="sp-link-teilen"');
    expect(html).toContain(`href="${LINK}"`);
    expect(html).toContain('data-action="sp-link-entfernen"');
  });

  it('ein Klick übernimmt den Link aus der Zwischenablage, Toast bietet "Rückgängig"', async () => {
    aufbauen();
    clipboard(LINK);
    klick('[data-action="sp-link-einfuegen"]');
    await vi.waitFor(() => expect(fremdlinkHinterlegen).toHaveBeenCalledWith('v1', LINK));
    await vi.waitFor(() => expect(zelle().querySelector('[data-action="sp-link-teilen"]')).toBeTruthy());
    expect(t.videos.k1[0].sharepoint_link).toBe(LINK);
    expect(toasts[0]).toMatchObject({ typ: 'success', text: 'SharePoint-Datei hinterlegt: Final.mp4' });

    toasts[0].opts.action.onClick();
    await vi.waitFor(() => expect(fremdlinkEntfernen).toHaveBeenCalledWith('v1'));
    await vi.waitFor(() => expect(zelle().querySelector('[data-action="sp-link-einfuegen"]')).toBeTruthy());
    expect(toasts).toHaveLength(1);
  });

  it('ohne passenden Link in der Zwischenablage: Eingabefeld, Einfügen speichert sofort', async () => {
    aufbauen();
    clipboard('irgendwas');
    klick('[data-action="sp-link-einfuegen"]');
    const input = await vi.waitFor(() => {
      const el = zelle().querySelector('.sp-link-input');
      expect(el).toBeTruthy();
      return el;
    });
    expect(document.activeElement).toBe(input);
    paste(input, LINK);
    await vi.waitFor(() => expect(fremdlinkHinterlegen).toHaveBeenCalledWith('v1', LINK));
  });

  it('Zeile anklicken und Strg+V speichert; in Eingabefeldern bleibt Einfügen normal', async () => {
    aufbauen();
    zelle().dispatchEvent(new Event('pointerdown', { bubbles: true }));
    const e = paste(document.body, LINK);
    expect(e.defaultPrevented).toBe(true);
    await vi.waitFor(() => expect(fremdlinkHinterlegen).toHaveBeenCalledTimes(1));

    const feld = document.createElement('input');
    document.body.appendChild(feld);
    zelle().dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(paste(feld, LINK).defaultPrevented).toBe(false);
    expect(paste(document.body, 'kein link').defaultPrevented).toBe(false);
  });

  it('Fehler des Servers: verständliche Meldung, Zelle bleibt bedienbar', async () => {
    aufbauen();
    fremdlinkHinterlegen.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'link_unbekannt' }));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    clipboard(LINK);
    klick('[data-action="sp-link-einfuegen"]');
    await vi.waitFor(() => expect(toasts[0]).toMatchObject({ typ: 'error', text: 'Link nicht gefunden oder nicht in unserem SharePoint.' }));
    expect(zelle().querySelector('[data-action="sp-link-einfuegen"]')).toBeTruthy();
  });
});

describe('mitSharePointLinks', () => {
  it('hängt Links an, ohne Ergebnis (Spalte fehlt) bleiben die Videos unverändert', () => {
    const videos = [{ id: 'v1' }, { id: 'v2' }];
    expect(mitSharePointLinks(videos, [])).toBe(videos);
    expect(mitSharePointLinks(videos, [{ id: 'v2', sharepoint_link: LINK }])).toEqual([{ id: 'v1' }, { id: 'v2', sharepoint_link: LINK }]);
  });
});
