// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { FormSearchableSelect } from '../core/form/logic/FormSearchableSelect.js';

const detail = (over = {}) => ({
  titel: 'Sabrina 517', zusatz: 'Herbst', tags: ['Mobilfunk', 'Reel'],
  wert: '1.200,00 €', wertNotiz: 'netto', feldText: '1.200,00 € netto',
  suchtext: 'mobilfunk reel 1200 1200,00 1.200,00', ...over,
});

const OPTIONEN = () => [
  { value: '', label: 'Kooperation wählen...' },
  { value: 'k1', label: 'Sabrina 517 — Herbst', detail: detail() },
  { value: 'k2', label: 'Sabrina 1017 — Herbst', detail: detail({
    titel: 'Sabrina 1017', tags: ['Mobilfunk', 'Story', 'Interview'], wert: '2.400,00 €', feldText: '2.400,00 € netto',
    suchtext: 'mobilfunk story interview 2400 2400,00 2.400,00',
  }) },
  { value: 'k3', label: 'Anton Rinas — Herbst', detail: detail({
    titel: 'Anton Rinas', tags: [], wert: '3.000,00 €', wertNotiz: '1.200,00 € offen', wertTon: 'warnung',
    hinweis: 'Bereits fakturiert: 1.800,00 €', suchtext: '3000 3000,00 3.000,00',
  }) },
  { value: 'k4', label: 'Ohne Preis — Herbst', detail: detail({ titel: 'Ohne Preis', tags: [], wert: null, wertNotiz: 'kein Preis', feldText: undefined, suchtext: '' }) },
];

function mount(optionen = OPTIONEN()) {
  document.body.innerHTML = '<form><select id="field-kooperation_id" name="kooperation_id"></select></form>';
  const select = document.getElementById('field-kooperation_id');
  new FormSearchableSelect({}).createSimpleSearchableSelect(select, optionen, { placeholder: 'Kooperation wählen...' });
  const input = document.querySelector('.searchable-select-input');
  const oeffne = async () => { input.dispatchEvent(new Event('focus')); await Promise.resolve(); };
  const zeilen = () => Array.from(document.querySelectorAll('.searchable-select-item--detail'));
  const badge = () => document.querySelector('.searchable-select-wert-badge');
  return { select, input, oeffne, zeilen, badge };
}

describe('Searchable-Select mit Detail-Zeilen (Kooperation)', () => {
  afterEach(() => { document.body.innerHTML = ''; });

  it('zeigt Name, Kampagne, Tags und Preis in einer Zeile', async () => {
    const { oeffne, zeilen } = mount();
    await oeffne();
    const [erste] = zeilen();
    expect(erste.querySelector('.searchable-select-detail-titel').textContent).toBe('Sabrina 517 — Herbst');
    expect(erste.querySelector('.searchable-select-detail-zusatz').textContent).toBe(' — Herbst');
    expect(Array.from(erste.querySelectorAll('.searchable-select-detail-tag')).map((t) => t.textContent)).toEqual(['Mobilfunk', 'Reel']);
    expect(erste.querySelector('.searchable-select-detail-betrag').textContent).toBe('1.200,00 €');
    expect(erste.querySelector('.searchable-select-detail-notiz').textContent).toBe('netto');
  });

  it('kürzt auf zwei Tags und zählt den Rest als „+N“', async () => {
    const { oeffne, zeilen } = mount();
    await oeffne();
    const tags = Array.from(zeilen()[1].querySelectorAll('.searchable-select-detail-tag')).map((t) => t.textContent);
    expect(tags).toEqual(['Mobilfunk', 'Story', '+1']);
    expect(zeilen()[1].querySelector('.searchable-select-detail-tag--mehr').title).toBe('Interview');
  });

  it('lässt die Tag-Zeile ohne Tags weg und färbt den Rest bei Teilfakturierung', async () => {
    const { oeffne, zeilen } = mount();
    await oeffne();
    const teil = zeilen()[2];
    expect(teil.querySelector('.searchable-select-detail-tags')).toBeNull();
    expect(teil.querySelector('.searchable-select-detail-notiz').classList.contains('is-warnung')).toBe(true);
    expect(teil.title).toBe('Bereits fakturiert: 1.800,00 €');
  });

  it('zeigt ohne Preis einen Strich statt eines Betrags', async () => {
    const { oeffne, zeilen } = mount();
    await oeffne();
    const betrag = zeilen()[3].querySelector('.searchable-select-detail-betrag');
    expect(betrag.textContent).toBe('–');
    expect(betrag.classList.contains('is-leer')).toBe(true);
  });

  it('markiert die gewählte Zeile und zeigt den Preis als Badge, der Feldtext bleibt das Label', async () => {
    const optionen = OPTIONEN();
    optionen[1].selected = true;
    const { input, oeffne, zeilen, badge } = mount(optionen);
    expect(input.value).toBe('Sabrina 517 — Herbst');
    expect(badge().textContent).toBe('1.200,00 € netto');
    await oeffne();
    expect(zeilen().map((z) => z.classList.contains('is-selected'))).toEqual([true, false, false, false]);
  });

  it('übernimmt beim Klick Wert, Label und Badge', async () => {
    const { select, input, oeffne, zeilen, badge } = mount();
    expect(badge()).toBeNull();
    await oeffne();
    zeilen()[1].click();
    expect(select.value).toBe('k2');
    expect(input.value).toBe('Sabrina 1017 — Herbst');
    expect(badge().textContent).toBe('2.400,00 € netto');
    expect(input.closest('.searchable-select-container').classList.contains('has-wert')).toBe(true);
  });

  it('entfernt das Badge, wenn die gewählte Option keinen Preis hat', async () => {
    const { oeffne, zeilen, badge } = mount();
    await oeffne();
    zeilen()[0].click();
    expect(badge()).not.toBeNull();
    zeilen()[3].click();
    expect(badge()).toBeNull();
  });

  it.each([
    ['1200', ['k1']],
    ['2.400,00', ['k2']],
    ['interview', ['k2']],
    ['mobilfunk', ['k1', 'k2']],
    ['sabrina', ['k1', 'k2']],
  ])('findet „%s“ über Preis, Tags und Name', async (suche, erwartet) => {
    const { input, oeffne, zeilen } = mount();
    await oeffne();
    input.value = suche;
    input.dispatchEvent(new Event('input'));
    await vi.waitFor(() => expect(zeilen()).toHaveLength(erwartet.length));
    const treffer = zeilen().map((z) => z.querySelector('.searchable-select-detail-titel').textContent.split(' — ')[0]);
    expect(treffer).toEqual(erwartet.map((id) => OPTIONEN().find((o) => o.value === id).detail.titel));
  });

  it('setzt den Treffer im Namen fett, Preis-Treffer nicht', async () => {
    const { input, oeffne, zeilen } = mount();
    await oeffne();
    input.value = 'sabr';
    input.dispatchEvent(new Event('input'));
    await vi.waitFor(() => expect(zeilen()).toHaveLength(2));
    const fett = zeilen().map((z) => z.querySelector('.searchable-select-detail-titel strong')?.textContent);
    expect(fett).toEqual(['Sabr', 'Sabr']);
    expect(zeilen()[0].querySelector('.searchable-select-detail-titel').textContent).toBe(
      'Sabrina 517 — Herbst'
    );

    input.value = '1200';
    input.dispatchEvent(new Event('input'));
    await vi.waitFor(() => expect(zeilen()).toHaveLength(1));
    expect(zeilen()[0].querySelector('strong')).toBeNull();
  });

  it('rendert Optionen ohne Detail unverändert', async () => {
    const { oeffne } = mount([{ value: 'a', label: 'Acme GmbH' }, { value: 'b', label: 'Beta AG', subtitle: 'Berlin' }]);
    await oeffne();
    const items = Array.from(document.querySelectorAll('.searchable-select-item'));
    expect(items.map((i) => i.textContent.replace(/\s+/g, ' ').trim())).toEqual(['Acme GmbH', 'Beta AG Berlin']);
    expect(document.querySelector('.searchable-select-item--detail')).toBeNull();
  });
});
