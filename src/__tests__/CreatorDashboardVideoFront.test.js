// Creator-Dashboard · Tab Videos im Browser: Texte, Zellen, Namensvorschau, Darstellung.
import { describe, it, expect, vi } from 'vitest';
import { createRequire } from 'module';
import * as vorschau from '../modules/creator-dashboard/rohName.js';
import {
  pruefeDatei, rueckmeldungText, untertitel, zelle, BILDER_WORT,
} from '../modules/creator-dashboard/dashboardVideosModell.js';
import { renderVideos } from '../modules/creator-dashboard/dashboardVideos.js';

const require = createRequire(import.meta.url);
const server = require('../../netlify/functions/_shared/dashboard/medienRegeln.js');

const stueck = (over = {}) => ({
  id: 'v1', nummer: 2, titel: 'Greenscreen', format: 'UGC', contentAbgabe: '2026-11-16', postingDatum: null,
  zustand: 'offen', rueckmeldung: null,
  haupt: { dateien: [], darfHochladen: true, knopf: 'auswaehlen' },
  bilder: { dateien: [], darfHochladen: true },
  stories: { dateien: [], darfHochladen: true },
  ...over,
});
const daten = (over = {}) => ({
  creatorName: 'Julia Laß', lieferart: 'raw_cut', rohmaterialEnthalten: true, rohmaterialBereich: true,
  stuecke: [stueck()], rohmaterial: [], ...over,
});

describe('Namensvorschau = Name beim Upload', () => {
  it('rechnet wie der Server', () => {
    const faelle = [['Julia Laß', 2, 'Küche', 3], ['Sciponj Hamiti', 1, '', 1], ['Ömer Ünal', null, 'B Roll', 12], ['', 4, 'App/Test', 2]];
    for (const f of faelle) expect(vorschau.rohName(...f)).toBe(server.rohName(...f));
    const zeilen = [{ videoId: 'v2', bezeichnung: 'Küche', laufnummer: 2 }];
    expect(vorschau.naechsteLaufnummer(zeilen, 'v2', 'kueche'))
      .toBe(server.naechsteLaufnummer([{ video_id: 'v2', bezeichnung: 'Küche', laufnummer: 2 }], 'v2', 'kueche'));
  });
});

describe('Texte', () => {
  it('Untertitel nach Lieferart', () => {
    expect(untertitel(daten())).toBe('Lieferart Raw Cut, Rohmaterial enthalten. Lade je Content-Stück deine vereinbarten Abgaben hoch.');
    expect(untertitel(daten({ lieferart: 'fertig', rohmaterialEnthalten: false }))).toBe('Lieferart fertiges Video. Lade je Content-Stück deine vereinbarten Abgaben hoch.');
    expect(untertitel(daten({ lieferart: 'rohmaterial' }))).toBe('Lieferart Rohmaterial. Den Schnitt übernehmen wir. Lade je Content-Stück deine vereinbarten Abgaben hoch.');
  });

  it('Rückmeldung: Text vom Team mit Datum, sonst der Satz zum Zustand', () => {
    expect(rueckmeldungText(stueck(), 'raw_cut')).toBe('Raw Cut fehlt. Lade ihn bis zur Content-Abgabe hoch.');
    expect(rueckmeldungText(stueck({ zustand: 'sichtung' }), 'raw_cut')).toBe('Das Team sieht sich deinen Raw Cut an. Du bekommst hier Bescheid.');
    expect(rueckmeldungText(stueck({ zustand: 'rawcut_uebernommen' }), 'raw_cut')).toBe('Das Team schneidet jetzt dein Video. Du musst hier nichts mehr tun.');
    expect(rueckmeldungText(stueck({ zustand: 'neu', rueckmeldung: { text: 'Bitte im Hochformat.', am: '2026-12-05T10:00:00Z' } }), 'raw_cut'))
      .toBe('05.12.2026 · Bitte im Hochformat.');
  });
});

describe('Zellen', () => {
  const datei = (over = {}) => ({ id: 'd', name: 'IMG_2291.MOV', groesse: 1.2 * 1024 ** 3, am: '2026-12-07T10:00:00Z', sichtung: 'in_sichtung', ...over });

  it('Knopf je Zustand, Datei sonst, Strich ohne Abgabe', () => {
    expect(zelle({ dateien: [], darfHochladen: true, knopf: 'ueberarbeitung' })).toEqual({ art: 'knopf', label: 'Überarbeitung hochladen' });
    expect(zelle({ dateien: [datei()], darfHochladen: false, knopf: 'auswaehlen' })).toEqual({ art: 'datei', name: 'IMG_2291.MOV', unterzeile: '07.12.2026 · 1,2 GB' });
    expect(zelle({ dateien: [datei()], darfHochladen: false }, { zustand: 'freigegeben' }).unterzeile).toBe('freigegeben');
    expect(zelle({ dateien: [], darfHochladen: false })).toEqual({ art: 'leer' });
    expect(zelle(null)).toEqual({ art: 'leer' });
  });

  it('mehrere Bilder zusammengefasst', () => {
    const z = zelle({ dateien: [datei({ groesse: 11 * 1024 ** 2 }), datei({ groesse: 11 * 1024 ** 2 })], darfHochladen: true }, { wort: BILDER_WORT });
    expect(z.name).toBe('2 Bilder');
    expect(z.unterzeile).toBe('07.12.2026 · 22 MB');
  });

  it('prüft Typ und Größe vor dem Upload', () => {
    expect(pruefeDatei('rawcut', { name: 'a.jpg', size: 1 })).toBe('Dieser Dateityp ist hier nicht erlaubt');
    expect(pruefeDatei('rohmaterial', { name: 'a.zip', size: 11 * 1024 ** 3 })).toBe('Datei zu groß');
    expect(pruefeDatei('story', { name: 'a.heic', size: 1 })).toBeNull();
  });
});

describe('renderVideos', () => {
  const zeichne = (d) => {
    const inhalt = document.createElement('div');
    const rahmen = { inhalt, links: document.createElement('div') };
    const hochladen = vi.fn(async () => ({ ok: true }));
    renderVideos(rahmen, { titel: 'EHG - Paid', unternehmen: 'EHG', creatorName: 'Julia Laß' }, d, { onZurueck: () => {}, hochladen, onFertig: () => {} });
    return { inhalt, hochladen };
  };

  it('Spalten nach Lieferart, Posting-Datum nach der Content-Abgabe', () => {
    const koepfe = (d) => [...zeichne(d).inhalt.querySelectorAll('.is-breit th')].map((th) => th.textContent);
    expect(koepfe(daten())).toEqual(['Content-Stück', 'Status', 'Rückmeldung', 'Content-Abgabe', 'Posting-Datum', 'Raw Cut', 'Bilder', 'Stories']);
    expect(koepfe(daten({ lieferart: 'fertig' }))).toContain('Fertiges Video');
    expect(koepfe(daten({ lieferart: 'rohmaterial' }))).not.toContain('Raw Cut');
  });

  it('Rohmaterial nur mit Bereich, Vorschau mit dem ersten Content-Stück', () => {
    const { inhalt } = zeichne(daten());
    expect(inhalt.querySelector('[data-roh-name]').textContent).toBe('JuliaLass_Video-2_01');
    const feld = inhalt.querySelector('[data-roh-bezeichnung]');
    feld.value = 'Küche';
    feld.dispatchEvent(new Event('input'));
    expect(inhalt.querySelector('[data-roh-name]').textContent).toBe('JuliaLass_Video-2_Kueche_01');
    expect(inhalt.textContent).toContain('Noch keine Dateien hochgeladen');
    expect(zeichne(daten({ rohmaterialBereich: false })).inhalt.querySelector('[data-rohmaterial]')).toBeNull();
  });

  it('markierte Datei zeigt „Bitte ersetzen“, Grund und Ersetzen', () => {
    const { inhalt } = zeichne(daten({ rohmaterial: [{
      id: 'r1', name: 'JuliaLass_Video-2_Kueche_03.mov', original: 'IMG_2302.MOV', videoId: 'v1', videoNummer: 2, videoTitel: 'Greenscreen',
      groesse: 842 * 1024 ** 2, am: '2026-12-04T10:00:00Z', ersetzenGrund: 'Ton fehlt ab Sekunde 12.', bezeichnung: 'Küche', laufnummer: 3,
    }] }));
    const zeile = inhalt.querySelector('[data-roh-zeile="r1"]');
    expect(zeile.textContent).toContain('Original: IMG_2302.MOV');
    expect(zeile.textContent).toContain('Bitte ersetzen');
    expect(zeile.textContent).toContain('Ton fehlt ab Sekunde 12.');
    expect(zeile.querySelector('[data-roh-ersetzen]')).not.toBeNull();
    expect(inhalt.querySelector('[data-roh-name]').textContent).toBe('JuliaLass_Video-2_01');
  });

  it('lädt aus der Zelle mit Content-Stück hoch', async () => {
    const { inhalt, hochladen } = zeichne(daten());
    const zelle = inhalt.querySelector('[data-zelle="rawcut"]');
    const input = zelle.querySelector('input[type="file"]');
    Object.defineProperty(input, 'files', { value: [new File(['x'], 'schnitt.mov')], configurable: true });
    input.dispatchEvent(new Event('change'));
    await vi.waitFor(() => expect(hochladen).toHaveBeenCalled());
    expect(hochladen.mock.calls[0][0]).toBe('rawcut');
    expect(hochladen.mock.calls[0][2]).toEqual({ videoId: 'v1' });
  });
});
