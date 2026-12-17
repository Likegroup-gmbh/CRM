import { describe, it, expect, afterEach, vi } from 'vitest';
import { sharePopover } from '../core/components/SharePopover.js';
import { registriereTeilenAdapter, renderTeilenKnopf } from '../core/components/shareTeilenKnopf.js';
import { bodiesVon, flush, popoverEl, richteEin } from './sharePopoverTestKit.js';

afterEach(() => {
  sharePopover.close();
  document.body.innerHTML = '';
  vi.clearAllMocks();
});

async function oeffne(anker, ctx) {
  await sharePopover.open({ anker, ...ctx });
  await flush();
  return popoverEl();
}

describe('Teilen-Dropdown: Formular je Ressource', () => {
  it('startet bei der Masterliste ohne Code, Rechte fest auf Nur ansehen, ohne „Endet mit Kampagne“', async () => {
    const { anker } = richteEin();
    const el = await oeffne(anker, { entityType: 'creator_list', entityId: 'l1', entityName: 'Food' });

    expect(el.querySelector('.share-popover__titel').textContent).toBe('Masterliste teilen');
    expect(el.querySelector('[data-seg-opt][data-value="link"]').getAttribute('aria-checked')).toBe('true');
    expect(el.querySelector('[data-sp-rechte]').textContent).toContain('Nur ansehen');
    expect(el.querySelector('[data-sp-rechte] .table-select')).toBeNull();
    expect(el.textContent).not.toContain('Endet mit Kampagne');
    expect(el.querySelector('[data-sp="submit"]').textContent).toContain('Link erstellen');
  });

  it('zeigt bei reinen Code-Ressourcen kein Segment', async () => {
    const { anker } = richteEin();
    const el = await oeffne(anker, { entityType: 'kampagne', entityId: 'k1', entityName: 'Sommer' });

    expect(el.querySelector('[data-seg-opt]')).toBeNull();
    expect(el.querySelector('.share-popover__fest').textContent).toBe('Mit Code');
    expect(el.querySelector('[data-sp="submit"]').textContent).toContain('Zugang erstellen');
  });

  it('tauscht beim Wechsel auf Mit Code Rechte und Hinweis', async () => {
    const { anker } = richteEin();
    const el = await oeffne(anker, { entityType: 'sourcing', entityId: 's1', entityName: 'Casting' });

    expect(el.querySelector('[data-sp-rechte] .table-select')).toBeNull();
    el.querySelector('[data-seg-opt][data-value="code"]').click();
    expect(sharePopover.form.zugangsart).toBe('code');
    expect(el.querySelector('[data-sp-rechte] .table-select')).not.toBeNull();
    expect(el.querySelector('[data-sp-hinweis]').textContent).toContain('6-stelligen Code');
  });

  it('übernimmt die Auswahl in Rechte und Gültig, auch zurück auf den Startwert', async () => {
    const { anker } = richteEin();
    const el = await oeffne(anker, { entityType: 'sourcing', entityId: 's1', entityName: 'Casting' });
    el.querySelector('[data-seg-opt][data-value="code"]').click();

    const waehle = (feld, wert) => {
      el.querySelector(`[data-field="${feld}"] .table-select__trigger`).click();
      document.querySelector(`.table-select__portal [data-value="${wert}"]`).click();
      return el.querySelector(`[data-field="${feld}"] .table-select__label`).textContent;
    };

    const startGueltig = sharePopover.form.gueltig;
    expect(waehle('share-pop-gueltig', '30')).toBe('30 Tage');
    expect(sharePopover.form.gueltig).toBe('30');
    waehle('share-pop-gueltig', startGueltig);
    expect(sharePopover.form.gueltig).toBe(startGueltig);

    const andere = el.querySelector('[data-field="share-pop-rechte"] .table-select__panel .table-select__item:not(.is-active)');
    const { value } = andere.dataset;
    expect(waehle('share-pop-rechte', value)).toBe(andere.textContent.trim());
    expect(sharePopover.form.rechte).toBe(value);
  });

  it('legt einen Link-Zugang an und zeigt den Link ohne Code', async () => {
    const link = `https://x/l#${'a'.repeat(48)}`;
    const { anker, supabase } = richteEin({
      antworten: { create: () => ({ shareId: 'sh1', link, code: null, zugangsart: 'link' }) },
    });
    const el = await oeffne(anker, { entityType: 'creator_list', entityId: 'l1', entityName: 'Food' });

    await sharePopover.submit();
    await flush();

    expect(bodiesVon(supabase, 'create')[0]).toMatchObject({
      entityType: 'creator_list', entityId: 'l1', zugangsart: 'link', rechte: 'ansehen', label: 'Link 1', endsWithKampagne: false,
    });
    expect(sharePopover.ansicht).toBe('ergebnis');
    expect(el.textContent).toContain(link);
    expect(el.querySelector('.share-popover__code')).toBeNull();
    expect(el.textContent).not.toContain('Link + Code kopieren');
  });

  it('schließt beim zweiten Klick auf denselben Anker', async () => {
    const { anker } = richteEin();
    await oeffne(anker, { entityType: 'kampagne', entityId: 'k1' });
    expect(popoverEl()).not.toBeNull();
    await sharePopover.open({ anker, entityType: 'kampagne', entityId: 'k1' });
    await flush();
    expect(sharePopover.popover).toBeNull();
  });
});

describe('Teilen-Dropdown: Knopf und Adapter', () => {
  it('öffnet über den delegierten Klick auf renderTeilenKnopf', async () => {
    richteEin();
    document.body.insertAdjacentHTML('beforeend', renderTeilenKnopf({ entityType: 'strategie', entityId: 'st1', entityName: 'Konzept A' }));
    document.querySelector('[data-share-open]').click();
    await flush();
    expect(popoverEl().querySelector('.share-popover__titel').textContent).toBe('Konzept teilen');
  });

  it('rendert für Externe keinen Knopf', () => {
    window.isInternal = () => false;
    expect(renderTeilenKnopf({ entityType: 'kampagne', entityId: 'k1' })).toBe('');
  });

  it('übernimmt den Kontext des Adapters und bricht bei null ab', async () => {
    const { anker, supabase } = richteEin({ antworten: { create: () => ({ shareId: 's', link: 'https://x/share/t', code: '123456' }) } });
    const vorbereiten = vi.fn(async () => ({ entityId: 'p1', entityName: 'Paket', startRechte: 'feedback', createExtra: { scriptTitles: ['A'] } }));
    registriereTeilenAdapter('skript_paket', { vorbereiten, zusatz: { titel: 'Skripte', label: () => '1 ausgewählt', onKlick: vi.fn() } });

    const el = await oeffne(anker, { entityType: 'skript_paket' });
    expect(el.querySelector('[data-sp="zusatz"]').textContent).toBe('1 ausgewählt');
    await sharePopover.submit();
    expect(bodiesVon(supabase, 'create')[0]).toMatchObject({ entityId: 'p1', rechte: 'feedback', scriptTitles: ['A'], zugangsart: 'code' });

    sharePopover.close();
    vorbereiten.mockResolvedValueOnce(null);
    await sharePopover.open({ anker, entityType: 'skript_paket' });
    expect(popoverEl()).toBeNull();
  });
});
