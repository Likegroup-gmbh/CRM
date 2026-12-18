// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { rechnungAnzeigename, renderRechnungName, bindRechnungNameKopieren } from '../modules/rechnung/rechnungNameKopieren.js';

const NR = 'Rechnung-1797504773493';
const kampagnenRechnung = (extra = {}) => ({
  rechnung_nr: NR,
  rechnungstyp: 'kampagne',
  kooperation: { id: 'k1', name: 'Bianca Spielmann 7/36' },
  kampagne: { id: 'ka1', kampagnenname: 'Meggle - 2/3', eigener_name: 'Herbst 2026' },
  ...extra,
});

describe('Rechnungsname: Name über der Nummer', () => {
  it('setzt den Namen aus Kooperation und Kampagne zusammen', () => {
    expect(rechnungAnzeigename(kampagnenRechnung())).toBe('Bianca Spielmann 7/36 — Herbst 2026');
    expect(rechnungAnzeigename(kampagnenRechnung({ kampagne: { kampagnenname: 'Meggle - 2/3' } })))
      .toBe('Bianca Spielmann 7/36 — Meggle - 2/3');
    expect(rechnungAnzeigename(kampagnenRechnung({ kampagne: null }))).toBe('Bianca Spielmann 7/36');
    expect(rechnungAnzeigename(kampagnenRechnung({ kooperation: null }))).toBe('Herbst 2026');
  });

  it('nimmt bei Contracting den Vertrag', () => {
    expect(rechnungAnzeigename({ rechnungstyp: 'contracting', rechnung_nr: 'CTR-1', auftrag: { auftragsname: 'Telekom Q4' } }))
      .toBe('Telekom Q4');
  });

  it('zeigt Name und Nummer untereinander', () => {
    document.body.innerHTML = renderRechnungName(kampagnenRechnung());
    expect(document.querySelector('.rechnung-name').textContent).toBe('Bianca Spielmann 7/36 — Herbst 2026');
    expect(document.querySelector('.rechnung-nr').textContent).toBe(NR);
  });

  it('zeigt einen alten Namen, der schon dem Namen entspricht, nur einmal', () => {
    document.body.innerHTML = renderRechnungName(kampagnenRechnung({ rechnung_nr: 'Bianca Spielmann 7/36 — Herbst 2026' }));
    expect(document.querySelector('.rechnung-name')).toBeNull();
    expect(document.querySelector('.rechnung-nr').textContent).toBe('Bianca Spielmann 7/36 — Herbst 2026');
  });

  it('zeigt ohne Name nur die Nummer und ohne beides einen Strich', () => {
    document.body.innerHTML = renderRechnungName({ rechnung_nr: NR });
    expect(document.querySelector('.rechnung-name')).toBeNull();
    expect(renderRechnungName({})).toBe('-');
  });

  it('rendert Sonderzeichen nicht als HTML', () => {
    document.body.innerHTML = renderRechnungName(kampagnenRechnung({ kooperation: { name: '<b>Mia</b>' } }));
    expect(document.querySelector('.rechnung-name b')).toBeNull();
    expect(document.querySelector('.rechnung-name').textContent).toBe('<b>Mia</b> — Herbst 2026');
  });
});

describe('Rechnungsname kopieren', () => {
  let controller;

  beforeEach(() => {
    controller = new AbortController();
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
      configurable: true,
    });
    window.toastSystem = { show: vi.fn() };
  });

  afterEach(() => {
    controller.abort();
    delete navigator.clipboard;
    delete window.toastSystem;
    document.body.innerHTML = '';
  });

  const zeile = (r) => {
    document.body.innerHTML = `<table><tbody><tr><td class="col-name">${renderRechnungName(r)}</td></tr></tbody></table>`;
    bindRechnungNameKopieren(document, controller.signal);
    return document.querySelector('[data-action="rechnung-nr-kopieren"]');
  };

  it('kopiert Name und Nummer untereinander und zeigt kurz den Haken', async () => {
    const btn = zeile(kampagnenRechnung());
    btn.click();
    await vi.waitFor(() => expect(btn.classList.contains('is-kopiert')).toBe(true));
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(`Bianca Spielmann 7/36 — Herbst 2026\n${NR}`);
  });

  it('kopiert ohne Namen nur die Nummer', async () => {
    const btn = zeile({ rechnung_nr: NR });
    btn.click();
    await vi.waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledWith(NR));
  });

  it('kopiert Sonderzeichen unverändert', async () => {
    const btn = zeile({ rechnung_nr: 'RE <b>"1"</b> & Co' });
    btn.click();
    await vi.waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledWith('RE <b>"1"</b> & Co'));
  });

  it('meldet einen Fehler, wenn die Zwischenablage nicht verfügbar ist', async () => {
    delete navigator.clipboard;
    const btn = zeile({ rechnung_nr: 'Rechnung-1' });
    btn.click();
    await vi.waitFor(() => expect(window.toastSystem.show).toHaveBeenCalledWith('Rechnungsname konnte nicht kopiert werden', 'error'));
    expect(btn.classList.contains('is-kopiert')).toBe(false);
  });
});
