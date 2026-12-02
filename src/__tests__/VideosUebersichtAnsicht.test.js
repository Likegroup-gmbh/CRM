import { describe, expect, it, vi, beforeEach } from 'vitest';

vi.mock('../modules/video-browser/VideoBrowserAdapter.js', async (orig) => ({
  ...(await orig()),
  saveVideoFreigabe: vi.fn(async () => {})
}));

import { saveVideoFreigabe } from '../modules/video-browser/VideoBrowserAdapter.js';
import { ansichtFromSearch, uebersichtToSearch } from '../modules/video-browser/videoBrowserSelection.js';
import { buildTree } from '../modules/video-browser/videoBrowserLogic.js';
import { buildUebersicht } from '../modules/video-browser/videoBrowserUebersichtModell.js';
import { uebersichtLeisteHtml, uebersichtTabelleHtml } from '../modules/video-browser/videoBrowserUebersichtRender.js';
import { freigabeUmschalten } from '../modules/video-browser/videoBrowserUebersicht.js';

describe('Ansicht "uebersicht" in der URL', () => {
  it('URL vor gemerkter Ansicht, k öffnet den Ordner, Unbekanntes fällt auf Showcase', () => {
    expect(ansichtFromSearch('?ansicht=uebersicht')).toBe('uebersicht');
    expect(ansichtFromSearch('?ansicht=showcase', 'uebersicht')).toBe('showcase');
    expect(ansichtFromSearch('?k=k1', 'uebersicht')).toBe('ordner');
    expect(ansichtFromSearch('', 'uebersicht')).toBe('uebersicht');
    expect(ansichtFromSearch('', 'quatsch')).toBe('showcase');
  });

  it('uebersichtToSearch setzt und entfernt nur die eigene Ansicht', () => {
    expect(uebersichtToSearch('?tab=videos', true)).toBe('?tab=videos&ansicht=uebersicht');
    expect(uebersichtToSearch('?tab=videos&ansicht=uebersicht', false)).toBe('?tab=videos');
    expect(uebersichtToSearch('?ansicht=kalender', false)).toBe('?ansicht=kalender');
  });
});

const raw = () => ({
  kooperationen: [{ id: 'k1', name: 'Koop A', created_at: '2026-01-01', creator: { id: 'c1', vorname: 'Ameli', nachname: 'N' } }],
  videos: [
    { id: 'v1', kooperation_id: 'k1', position: 1, titel: 'Hook', created_at: '2026-01-01' },
    { id: 'v2', kooperation_id: 'k1', position: 2, titel: 'Link', created_at: '2026-01-02' }
  ],
  videoAssets: [{ id: 'f1', video_id: 'v1', is_final: true, variant_name: '9:16', ablage: 'sharepoint', file_path: '/x/f1.mp4', created_at: '2026-11-01' }]
});

function render(ctxExtra) {
  const tree = buildTree(raw(), { team: !!ctxExtra.team });
  const extras = new Map([['v2', { id: 'v2', sharepoint_link: 'https://firma.sharepoint.com/x', sharepoint_item_id: 'it' }]]);
  const gruppen = buildUebersicht(tree, extras);
  const ctx = { tree, produktionId: 'p1', canDownload: true, ...ctxExtra };
  const el = document.createElement('div');
  el.innerHTML = uebersichtLeisteHtml(gruppen, ctx) + uebersichtTabelleHtml(gruppen, ctx);
  return el;
}

describe('Übersicht: Aktionen je Zeile, alle mit einem Klick', () => {
  beforeEach(() => { delete window.guestShare; });

  it('Team: Freigabe-Schalter, Teilen, Download, SharePoint-Link, ZIP je Creator und für alle', () => {
    const el = render({ team: true });
    expect(el.querySelector('[data-vb-ueb-freigabe="v1"]')).toBeTruthy();
    expect(el.querySelector('[data-vb-ueb-teilen="v1"]')).toBeTruthy();
    expect(el.querySelector('[data-vb-ueb-teilen="v2"]')).toBeTruthy();
    expect(el.querySelector('[data-vb-ueb-download="v1"]')).toBeTruthy();
    expect(el.querySelector('a[href="https://firma.sharepoint.com/x"]')).toBeTruthy();
    expect(el.querySelector('[data-vb-ueb-zip="alle"]')).toBeTruthy();
    expect(el.querySelector('[data-vb-ueb-zip="creator:c1"]')).toBeTruthy();
    expect(el.querySelector('[data-vb-produktionlink="p1"]')).toBeTruthy();
    expect(el.textContent).toMatch(/2\s*gebucht · 2\s*geliefert · 0\s*freigegeben/);
  });

  it('Standard-Tabelle wie die Auswertung: Creator verlinkt einmal links über alle Videos, dann Video', () => {
    vi.spyOn(window, 'canViewPage').mockReturnValue(true);
    const el = render({ team: true });
    expect([...el.querySelectorAll('table.data-table thead th')].map(th => th.textContent.trim()).slice(0, 3))
      .toEqual(['Creator', 'Video', 'Content-Format']);
    const kopf = el.querySelectorAll('td[data-vb-ueb-gruppenkopf]');
    expect(kopf).toHaveLength(1);
    expect(kopf[0].getAttribute('rowspan')).toBe('2');
    expect(kopf[0].querySelector('a[data-vb-ueb-creator]').getAttribute('href')).toBe('/creator/c1');
    const [erste, zweite] = el.querySelectorAll('tr.vb-ueb-zeile');
    expect(erste.children[1].textContent).toContain('Video 1');
    expect(zweite.children[0].textContent).toContain('Video 2');
    vi.restoreAllMocks();
  });

  it('ohne Recht auf Creator-Seiten steht der Name ohne Link', () => {
    const el = render({ team: false });
    expect(el.querySelector('td[data-vb-ueb-gruppenkopf] a')).toBeNull();
    expect(el.querySelector('td[data-vb-ueb-gruppenkopf]').textContent).toContain('Ameli N');
  });

  it('Kunde: kein Team-Schalter, kein interner SharePoint-Link, kein Produktions-Link', () => {
    const el = render({ team: false });
    expect(el.querySelector('[data-vb-ueb-freigabe]')).toBeNull();
    expect(el.querySelector('a[href="https://firma.sharepoint.com/x"]')).toBeNull();
    expect(el.querySelector('[data-vb-produktionlink]')).toBeNull();
    expect(el.querySelector('[data-vb-ueb-teilen="v1"]')).toBeTruthy();
  });

  it('Gast: nichts teilen', () => {
    window.guestShare = { id: 's' };
    const el = render({ team: false });
    expect(el.querySelector('[data-vb-ueb-teilen]')).toBeNull();
  });
});

describe('Freigabe ohne Rückfrage', () => {
  const vb = () => ({ team: true, raw: { videoExtras: new Map() }, uebBusy: new Set(), uebEl: null, toast: vi.fn(), destroyed: false });

  beforeEach(() => saveVideoFreigabe.mockReset().mockResolvedValue(undefined));

  it('sofort umschalten, speichern, Toast mit "Rückgängig" setzt zurück (ohne zweiten Toast)', async () => {
    const c = vb();
    await freigabeUmschalten(c, 'v1');
    expect(c.raw.videoExtras.get('v1').freigabe).toBe(true);
    expect(saveVideoFreigabe).toHaveBeenCalledWith('v1', true);
    const [, , opts] = c.toast.mock.calls[0];
    expect(opts.action.label).toBe('Rückgängig');

    opts.action.onClick();
    await vi.waitFor(() => expect(saveVideoFreigabe).toHaveBeenLastCalledWith('v1', false));
    await vi.waitFor(() => expect(c.raw.videoExtras.get('v1').freigabe).toBe(false));
    expect(c.toast).toHaveBeenCalledTimes(1);
  });

  it('Fehler beim Speichern: zurück auf den alten Stand, Fehler-Toast', async () => {
    const c = vb();
    saveVideoFreigabe.mockRejectedValueOnce(new Error('RLS'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await freigabeUmschalten(c, 'v1');
    expect(c.raw.videoExtras.get('v1').freigabe).toBe(false);
    expect(c.toast).toHaveBeenCalledWith('error', expect.any(String));
  });

  it('Kunden schalten die Team-Freigabe nicht', async () => {
    const c = { ...vb(), team: false };
    await freigabeUmschalten(c, 'v1');
    expect(saveVideoFreigabe).not.toHaveBeenCalled();
  });
});
