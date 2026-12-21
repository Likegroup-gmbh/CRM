// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { DynamicDataLoader } from '../core/form/data/DynamicDataLoader.js';
import { OptionsManager } from '../core/form/data/OptionsManager.js';
import { FormSearchableSelect } from '../core/form/logic/FormSearchableSelect.js';
import { rechnungConfig } from '../core/form/config/RechnungFormConfig.js';
import { createFakeSupabase } from './fixtures/fakeSupabase.js';

// Ganzer Weg wie im Formular: loadFieldOptions -> updateSelectOptions -> Searchable-Select.
// Der Baustein allein war grün, trotzdem zeigte „Rechnung anlegen“ nur das Label,
// weil updateSelectOptions die Optionen auf value/label/selected zurechtstutzte.
describe('Rechnung anlegen: Kooperation-Feld zeigt Tags und Preis im Dropdown', () => {
  const koop = (id, name, preis, tag) => ({
    id, name, kampagne_id: 'kamp1', creator_id: `c-${id}`, created_at: `2026-11-0${tag}T00:00:00Z`, einkaufspreis_netto: preis,
  });

  const feld = () => rechnungConfig.fields.find((f) => f.name === 'kooperation_id');

  // Gleiche Verdrahtung wie in FormSystem.
  const baueLader = () => {
    const optionsManager = new OptionsManager();
    const searchable = new FormSearchableSelect(optionsManager);
    optionsManager.createSearchableSelect = searchable.createSearchableSelect.bind(searchable);
    optionsManager.updateDropdownItems = searchable.updateDropdownItems.bind(searchable);
    return new DynamicDataLoader({
      getFormConfig: () => rechnungConfig,
      createSearchableSelect: optionsManager.createSearchableSelect,
      reinitializeSearchableSelect: optionsManager.reinitializeSearchableSelect.bind(optionsManager),
    });
  };

  beforeEach(() => {
    window.getAllowedUnternehmenIds = async () => null;
    window.dataService = {};
    window.supabase = createFakeSupabase({
      tabellen: {
        rechnung: [],
        kooperationen: [koop('k1', 'Sabrina 517', 1200, 1), koop('k2', 'Sabrina 1017', 2400, 2)],
        kooperation_videos: [],
        kampagne: [{ id: 'kamp1', kampagnenname: 'Herbst', unternehmen_id: 'u1' }],
        kooperation_tags: [
          { kooperation_id: 'k1', kooperation_tag_typen: { name: 'Mobilfunk' } },
          { kooperation_id: 'k2', kooperation_tag_typen: { name: 'Story' } },
        ],
      },
      rpc: { rechnung_sperren: ({ p_kooperation_ids }) => p_kooperation_ids.map((id) => ({ kooperation_id: id, sperre: null })) },
    });
    document.body.innerHTML = `
      <form id="rechnung-form" data-entity-type="rechnung">
        <select name="kooperation_id" id="field-kooperation_id" data-searchable="true"></select>
      </form>`;
  });

  afterEach(() => {
    delete window.supabase;
    delete window.dataService;
    delete window.getAllowedUnternehmenIds;
    document.body.innerHTML = '';
  });

  const laden = async () => {
    const form = document.getElementById('rechnung-form');
    await baueLader().loadFieldOptions('rechnung', feld(), form);
    const input = form.querySelector('.searchable-select-input');
    input.dispatchEvent(new Event('focus'));
    await Promise.resolve();
    return { form, input, zeilen: () => Array.from(form.querySelectorAll('.searchable-select-item')) };
  };

  it('rendert Name, Kampagne, Tags und Preis je Option', async () => {
    const { zeilen } = await laden();
    const detailZeilen = zeilen().filter((z) => z.classList.contains('searchable-select-item--detail'));
    expect(detailZeilen).toHaveLength(2);
    const text = (z, sel) => z.querySelector(sel)?.textContent;
    const k1 = detailZeilen.find((z) => text(z, '.searchable-select-detail-titel').startsWith('Sabrina 517'));
    expect(text(k1, '.searchable-select-detail-titel')).toBe('Sabrina 517 — Herbst');
    expect(text(k1, '.searchable-select-detail-tag')).toBe('Mobilfunk');
    expect(text(k1, '.searchable-select-detail-betrag')).toBe('1.200,00 €');
  });

  it('übernimmt beim Klick das Label als Feldtext und zeigt den Preis als Badge', async () => {
    const { form, input, zeilen } = await laden();
    zeilen().find((z) => z.textContent.includes('Sabrina 1017')).click();
    expect(input.value).toBe('Sabrina 1017 — Herbst');
    expect(form.querySelector('input[type="hidden"][name="kooperation_id"]').value).toBe('k2');
    expect(form.querySelector('.searchable-select-wert-badge').textContent).toBe('2.400,00 € netto');
  });
});
