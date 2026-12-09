import { describe, it, expect } from 'vitest';
import { kapazitaet, renderKalenderPdf, spaltenAus, zeilenHoehe } from '../modules/kalender-pdf/kalenderPdfVorlage.js';
import { kalenderBeispiel } from '../modules/kalender-pdf/kalenderPdfBeispiel.js';
import { kalenderPdfVm } from '../modules/kalender-pdf/kalenderPdfModell.js';
import { PRODUKTION_FARBEN } from '../modules/kampagne/kampagneKalenderModell.js';
import { FARBEN, MASSE } from '../modules/kalender-pdf/kalenderPdfStil.js';
import { pdfVorlage } from '../modules/report-pdf/pdfVorlagen.js';
import { schriftCss } from '../modules/report-pdf/reportPdfStil.js';

const dom = (html) => new DOMParser().parseFromString(html, 'text/html');

function eintrag(i, extra = {}) {
  return { id: `v${i}`, titel: `Titel ${i}`, creator: `Creator ${i}`, initial: 'C', format: 'Reel · Video 1', produktion: 'Food', farbe: 0, posterUrl: null, ...extra };
}

/** Eine Woche, am Mittwoch `n` Einträge. */
function wochenVm(n, extra = {}) {
  const tage = Array.from({ length: 7 }, (_, i) => ({
    iso: `2026-11-${String(9 + i).padStart(2, '0')}`, tag: String(9 + i), kurz: `${9 + i}. Nov.`,
    datum: `Tag ${9 + i}`, imZeitraum: true, eintraege: i === 2 ? Array.from({ length: n }, (_, k) => eintrag(k)) : []
  }));
  return {
    titel: 'Herbst', untertitel: 'Alle Produktionen', kunde: null, modus: 'woche', dichte: 'karten',
    zeitraum: '9. Nov. – 15. Nov. 2026', zaehler: `${n} Videos`, wochentage: ['MO', 'DI', 'MI', 'DO', 'FR', 'SA', 'SO'],
    produktionen: [{ name: 'Herbst – Food', kurz: 'Food', farbe: 0, anzahl: n }], wochen: [tage], ...extra
  };
}

describe('Kalender-PDF: Vorlage', () => {
  it('Zellen fassen je nach Wochenzahl und Form verschieden viele Videos', () => {
    expect(kapazitaet(zeilenHoehe(6), 'kompakt')).toBe(2);
    expect(kapazitaet(zeilenHoehe(6), 'zeile')).toBe(4);
    expect(kapazitaet(zeilenHoehe(5), 'kompakt')).toBe(3);
    expect(kapazitaet(zeilenHoehe(5), 'zeile')).toBe(5);
    expect(kapazitaet(zeilenHoehe(4), 'kompakt')).toBe(4);
    expect(kapazitaet(zeilenHoehe(1), 'karten')).toBe(6);
    expect(kapazitaet(zeilenHoehe(1), 'kompakt')).toBe(19);
  });

  it('Beispiel-Monat: ein Raster, voller Tag einzeilig mit Verweis auf die Seite „Weitere Videos“', () => {
    const b = kalenderBeispiel(24);
    const doc = dom(renderKalenderPdf(kalenderPdfVm(b.modell, { ...b, modus: 'monat', anker: b.anker })));
    expect(doc.querySelectorAll('.rp-seite')).toHaveLength(2);
    expect(doc.querySelectorAll('.kp-wt')).toHaveLength(7);
    expect(doc.querySelectorAll('.kp-tag')).toHaveLength(42);
    expect(doc.querySelector('.kp-titel').textContent).toBe('November 2026.');
    expect([...doc.querySelectorAll('.kp-tag__kopf .kp-mehr')].map(el => el.textContent)).toEqual(['+4 weitere · S. 2']);
    expect(doc.querySelectorAll('.kp-eintrag--zeile')).toHaveLength(4);
    expect(doc.querySelector('.kp-weitere .rp-label').textContent).toBe('Weitere Videos · November 2026');
    expect(doc.querySelectorAll('.kp-weitere .kp-liste-zeile')).toHaveLength(4);
    expect(doc.querySelector('.rp-seite:last-child .rp-fuss').textContent).toContain('Seite 2 von 2');
    expect([...doc.querySelectorAll('.kp-chip__name')].map(el => el.textContent)).toEqual(['Food', 'Beauty', 'Tech', 'Ohne Produktion']);
  });

  it('ohne Überlauf genau eine Seite', () => {
    const doc = dom(renderKalenderPdf(wochenVm(6)));
    expect(doc.querySelectorAll('.rp-seite')).toHaveLength(1);
    expect(doc.querySelectorAll('.kp-karte')).toHaveLength(6);
    expect(doc.querySelector('.kp-mehr')).toBeNull();
  });

  it('langer Tag läuft über mehrere Spalten und Seiten, mit Fortsetzung', () => {
    const doc = dom(renderKalenderPdf(wochenVm(80)));
    expect(doc.querySelectorAll('.kp-karte')).toHaveLength(6);
    expect(doc.querySelector('.kp-mehr').textContent).toBe('+74 weitere · S. 2');
    expect(doc.querySelectorAll('.kp-liste-zeile')).toHaveLength(74);
    expect(doc.querySelectorAll('.rp-seite')).toHaveLength(3);
    expect(doc.querySelectorAll('.kp-liste-tag span')[0].textContent).toBe('(Fortsetzung)');
  });

  it('Spalten halten ihre Höhe und lassen keinen Tagkopf allein unten', () => {
    const gruppen = [{ tag: { iso: 'a' }, eintraege: Array.from({ length: 26 }, (_, i) => eintrag(i)) }, { tag: { iso: 'b' }, eintraege: [eintrag(99)] }];
    const spalten = spaltenAus(gruppen);
    const hoehe = (s) => s.reduce((h, z) => h + (z.e ? MASSE.listeZeile : MASSE.listeTag), 0);
    spalten.forEach(s => expect(hoehe(s)).toBeLessThanOrEqual(MASSE.spalte));
    expect(spalten).toHaveLength(2);
    expect(spalten[1][0]).toEqual({ tag: { iso: 'b' } });
  });

  it('kompakt in der Woche: Einträge mit Titel, darunter Creator · Format, statt Karten', () => {
    const doc = dom(renderKalenderPdf(wochenVm(10, { dichte: 'kompakt' })));
    expect(doc.querySelectorAll('.kp-eintrag')).toHaveLength(10);
    expect(doc.querySelector('.kp-eintrag--zeile')).toBeNull();
    expect(doc.querySelector('.kp-raster--karten')).toBeNull();
    const erster = doc.querySelector('.kp-eintrag');
    expect(erster.querySelector('.kp-eintrag__titel').textContent).toBe('Titel 0');
    expect([...erster.querySelectorAll('.kp-eintrag__meta > span')].map(s => s.textContent)).toEqual(['Creator 0', 'Reel · Video 1']);
  });

  it('mehrere Produktionen: Produktion · Creator im Eintrag, einzeilig Titel und Produktion', () => {
    const produktionen = [{ name: 'Telekom – Apps & Service', kurz: 'Apps & Service', farbe: 0, anzahl: 1 }, { name: 'Telekom – Magenta TV', kurz: 'Magenta TV', farbe: 1, anzahl: 1 }];
    const zwei = dom(renderKalenderPdf(wochenVm(2, { dichte: 'kompakt', produktionen })));
    expect([...zwei.querySelectorAll('.kp-eintrag')[0].querySelectorAll('.kp-eintrag__meta > span')].map(s => s.textContent)).toEqual(['Food', 'Creator 0']);

    const vm = kalenderPdfVm({ eintraege: [], produktionen: [] }, { modus: 'monat', anker: '2026-11-01' });
    vm.produktionen = produktionen;
    vm.wochen[1][2].eintraege = Array.from({ length: 4 }, (_, i) => eintrag(i, { produktion: 'Magenta TV' }));
    const zeile = dom(renderKalenderPdf(vm)).querySelector('.kp-eintrag--zeile');
    expect(zeile.querySelector('.kp-eintrag__titel').textContent).toBe('Titel 0');
    expect(zeile.querySelector('.kp-eintrag__produktion').textContent).toBe('Magenta TV');
  });

  it('ohne Titel: „Ohne Titel“ im Eintrag, einzeilig Creator und Format; die Liste nennt den Titel zuerst', () => {
    const leer = { titel: '' };
    const zwei = dom(renderKalenderPdf(wochenVm(1, { dichte: 'kompakt', wochen: [wochenVm(0).wochen[0].map((t, i) => ({ ...t, eintraege: i === 2 ? [eintrag(1, leer)] : [] }))] })));
    expect(zwei.querySelector('.kp-eintrag__titel.is-leer').textContent).toBe('Ohne Titel');

    const vm = kalenderPdfVm({ eintraege: [], produktionen: [] }, { modus: 'monat', anker: '2026-11-01' });
    vm.wochen[1][2].eintraege = Array.from({ length: 9 }, (_, i) => eintrag(i, i === 0 ? leer : {}));
    const doc = dom(renderKalenderPdf(vm));
    const zeile = doc.querySelector('.kp-eintrag--zeile');
    expect(zeile.querySelector('.kp-eintrag__titel').textContent).toBe('Creator 0');
    expect(zeile.querySelector('.kp-eintrag__meta').textContent).toBe('Reel · Video 1');
    expect(doc.querySelectorAll('.kp-eintrag--zeile')[1].querySelector('.kp-eintrag__titel').textContent).toBe('Titel 1');
    expect(doc.querySelector('.kp-liste-zeile').firstElementChild.nextElementSibling.textContent).toBe('Titel 4');
  });

  it('Poster nur https oder data:image, sonst Initial', () => {
    const vm = wochenVm(0);
    vm.wochen[0][2].eintraege = [
      eintrag(1, { posterUrl: 'https://projekt.supabase.co/storage/v1/object/sign/p.jpg' }),
      eintrag(2, { posterUrl: 'javascript:alert(1)' }),
      eintrag(3, { posterUrl: 'http://unsicher.test/a.jpg' })
    ];
    const html = renderKalenderPdf(vm);
    expect(dom(html).querySelectorAll('.kp-karte__poster img')).toHaveLength(1);
    expect(html).not.toContain('javascript:');
    expect(html).not.toContain('unsicher.test');
  });

  it('escaped Texte und nimmt als Farbe nur Indizes der Palette', () => {
    const boese = '<img src=x onerror=alert(1)>';
    const vm = wochenVm(0, { titel: boese, zeitraum: boese });
    vm.wochen[0][2].eintraege = [eintrag(1, { creator: boese, titel: boese, farbe: 'x;background:url(https://evil.test)' })];
    const html = renderKalenderPdf(vm);
    expect(html).not.toContain(boese);
    expect(html).not.toContain('evil.test');
    expect(dom(html).querySelectorAll('img[onerror]')).toHaveLength(0);
  });

  it('A4 quer, Schrift eingebettet, Palette so lang wie die Farben des Kalenders', () => {
    const html = renderKalenderPdf(wochenVm(1), { fontCss: schriftCss({ latin: 'data:font/woff2;base64,AAA' }) });
    expect(html).toContain('size: 297mm 210mm');
    expect(html).toContain('data:font/woff2;base64,AAA');
    expect(FARBEN).toHaveLength(PRODUKTION_FARBEN.length);
  });
});

describe('PDF-Vorlagen: Registry', () => {
  it('kennt Report und Kalender und prüft das View-Model', () => {
    expect(pdfVorlage()).toBe(pdfVorlage('report'));
    expect(pdfVorlage('kalender').gueltig(wochenVm(1))).toBe(true);
    expect(pdfVorlage('report').gueltig(wochenVm(1))).toBe(false);
    expect(pdfVorlage('kalender').gueltig({ kacheln: [] })).toBe(false);
    expect(pdfVorlage('__proto__')).toBeNull();
    expect(pdfVorlage('gibtsnicht')).toBeNull();
  });
});
