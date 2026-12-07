import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

vi.mock('../core/anschreiben/typen/skript.js', () => ({ loadSkriptPdfItems: vi.fn() }));
vi.mock('../modules/skripte/SkripteService.js', () => ({ skripteService: { loadSkripte: vi.fn() } }));
vi.mock('../core/downloadBlob.js', () => ({ downloadBlob: vi.fn() }));
vi.mock('../modules/skripte/SkriptPdf.js', async (importOriginal) => ({
  ...(await importOriginal()),
  createSkriptAnhang: vi.fn(async (_items, { dateiname }) => ({ blob: new Blob(['pdf']), dateiname })),
}));

import { loadSkriptPdfItems } from '../core/anschreiben/typen/skript.js';
import { skripteService } from '../modules/skripte/SkripteService.js';
import { downloadBlob } from '../core/downloadBlob.js';
import { createSkriptAnhang } from '../modules/skripte/SkriptPdf.js';
import { SkriptPdfAuswahlDrawer } from '../modules/skripte/SkriptPdfAuswahlDrawer.js';
import { skripteChromeExtrasHtml } from '../modules/kampagne/skripteTabChrome.js';

const MICHELLE = { id: 'c-m', vorname: 'Michelle', nachname: 'Berg' };
const ANNA = { id: 'c-a', vorname: 'Anna', nachname: 'Klein' };
const pdfItem = (id, creators) => ({
  id, titel: `Skript ${id}`, creators, creatorIds: creators.map((c) => c.id), creatorId: creators[0]?.id || null,
  creator: creators[0] ? { name: `${creators[0].vorname} ${creators[0].nachname}` } : null,
});

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('SkriptPdfAuswahlDrawer', () => {
  let drawer;

  beforeEach(() => {
    window.isInternal = () => true;
    window.toastSystem = { error: vi.fn(), warning: vi.fn() };
    loadSkriptPdfItems.mockResolvedValue([pdfItem('s1', [MICHELLE]), pdfItem('s2', [ANNA, MICHELLE]), pdfItem('s3', [MICHELLE])]);
    skripteService.loadSkripte.mockResolvedValue([
      { id: 's1', skript_nr: 1, status: 'entwurf' },
      { id: 's2', skript_nr: 2, status: 'freigegeben' },
      { id: 's3', skript_nr: 3, status: 'entwurf' },
    ]);
    drawer = new SkriptPdfAuswahlDrawer();
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.clearAllMocks();
  });

  it('lädt die Produktion und zeigt je Creator eine Gruppe', async () => {
    await drawer.open({ kampagneId: 'k1', produktionId: 'p1', scopeName: 'Hybrid Juniper' });
    expect(loadSkriptPdfItems).toHaveBeenCalledWith(window.supabase, {
      dokumentId: null, anhang: { umfang: 'produktion', produktionId: 'p1' },
    });
    const titel = [...document.querySelectorAll('[data-gruppe] .drawer-section-title')].map((h) => h.firstChild.textContent.trim());
    expect(titel).toEqual(['Anna Klein', 'Michelle Berg']);
    expect(document.querySelectorAll('[data-gruppe="1"] input[data-key]')).toHaveLength(3);
    expect(document.querySelector('#skript-pdf-auswahl-drawer-submit').disabled).toBe(true);
  });

  it('lädt nur die gewählten Skripte eines Creators in eine PDF', async () => {
    await drawer.open({ kampagneId: 'k1', produktionId: 'p1', scopeName: 'Hybrid Juniper' });
    const boxen = document.querySelectorAll('[data-gruppe="1"] input[data-key]');
    for (const box of [boxen[0], boxen[1]]) {
      box.checked = true;
      box.dispatchEvent(new Event('change'));
    }
    const submit = document.querySelector('#skript-pdf-auswahl-drawer-submit');
    expect(submit.textContent).toBe('2 Skripte als PDF herunterladen');
    submit.click();
    await flush();
    const [items, opts] = createSkriptAnhang.mock.calls[0];
    expect(items.map((i) => [i.id, i.creator.name])).toEqual([['s1', 'Michelle Berg'], ['s2', 'Michelle Berg']]);
    expect(opts.dateiname).toBe('Skripte Hybrid Juniper – Michelle Berg.pdf');
    expect(downloadBlob).toHaveBeenCalledWith(expect.any(Blob), 'Skripte Hybrid Juniper – Michelle Berg.pdf');
  });

  it('wählt aus dem Editor das Skript für alle seine Creator vor', async () => {
    await drawer.open({ kampagneId: 'k1', vorauswahlSkriptId: 's2' });
    expect(loadSkriptPdfItems.mock.calls[0][1].anhang).toEqual({ umfang: 'kampagne', kampagneId: 'k1' });
    expect([...document.querySelectorAll('input[data-key]:checked')].map((b) => b.dataset.key))
      .toEqual(['s2|c:c-a', 's2|c:c-m']);
  });

  it('"Alle" wählt eine ganze Gruppe', async () => {
    await drawer.open({ kampagneId: 'k1' });
    document.querySelector('[data-alle="1"]').click();
    expect(document.querySelectorAll('[data-gruppe="1"] input:checked')).toHaveLength(3);
    expect(document.querySelector('[data-gruppe="1"] [data-alle]').textContent).toBe('Keine');
  });
});

describe('skripteChromeExtrasHtml', () => {
  it('zeigt "Als PDF" intern, auch ohne Bearbeiten-Recht', () => {
    window.isInternal = () => true;
    window.canEdit = () => false;
    const html = skripteChromeExtrasHtml();
    expect(html).toContain('data-skripte-pdf');
    expect(html).not.toContain('data-skripte-teilen');
  });

  it('zeigt Kunden nichts', () => {
    window.isInternal = () => false;
    expect(skripteChromeExtrasHtml()).toBe('');
  });
});
