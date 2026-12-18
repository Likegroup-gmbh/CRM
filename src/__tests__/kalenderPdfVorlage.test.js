import { describe, it, expect } from 'vitest';
import { renderKalenderPdf } from '../modules/kalender-pdf/kalenderPdfVorlage.js';
import { kalenderBeispiel } from '../modules/kalender-pdf/kalenderPdfBeispiel.js';
import { kalenderPdfVm } from '../modules/kalender-pdf/kalenderPdfModell.js';
import { PRODUKTION_FARBEN } from '../modules/kampagne/kampagneKalenderModell.js';
import { FARBEN, MASSE } from '../modules/kalender-pdf/kalenderPdfStil.js';
import { pdfVorlage } from '../modules/report-pdf/pdfVorlagen.js';
import { schriftCss } from '../modules/report-pdf/reportPdfStil.js';
import { dom, eintrag, monatsVm, wochenVm, zeilenJeSeite } from './kalenderPdfTestKit.js';

const produktionen = [
  { name: 'Telekom – Apps & Service', kurz: 'Apps & Service', farbe: 0, anzahl: 1 },
  { name: 'Telekom – Magenta TV', kurz: 'Magenta TV', farbe: 1, anzahl: 1 }
];

describe('Kalender-PDF: Vorlage', () => {
  it('Beispiel-Monat: jedes Video in seiner Tageszelle, die volle Woche läuft auf Seite 2 weiter', () => {
    const b = kalenderBeispiel(24);
    const doc = dom(renderKalenderPdf(kalenderPdfVm(b.modell, { ...b, modus: 'monat', anker: b.anker })));
    const seiten = doc.querySelectorAll('.rp-seite');
    expect(seiten).toHaveLength(2);
    seiten.forEach(s => expect(s.querySelectorAll('.kp-wt')).toHaveLength(7));
    expect(doc.querySelectorAll('.kp-tag').length % 7).toBe(0);
    expect(doc.querySelector('.kp-titel').textContent).toBe('November 2026.');
    expect(seiten[1].querySelector('.rp-fuss').textContent).toContain('Seite 2 von 2');
    expect([...seiten[0].querySelectorAll('.kp-chip__name')].map(el => el.textContent)).toEqual(['Food', 'Beauty', 'Tech', 'Ohne Produktion']);
    expect(doc.querySelectorAll('.kp-raster .kp-eintrag')).toHaveLength(22);
    expect(seiten[0].querySelector('.kp-forts')).toBeNull();
    expect(seiten[1].querySelectorAll('.kp-forts').length).toBeGreaterThan(0);
  });

  it('Wochenzeilen: leere Wochen bleiben schmal, volle werden höher, keine Seite läuft über', () => {
    const b = kalenderBeispiel(24);
    const html = renderKalenderPdf(kalenderPdfVm(b.modell, { ...b, modus: 'monat', anker: b.anker }));
    const seiten = zeilenJeSeite(html);
    const alle = seiten.flat();
    expect(alle.length).toBeGreaterThanOrEqual(6);
    expect(Math.min(...alle)).toBeGreaterThanOrEqual(MASSE.zeileMin);
    expect(Math.max(...alle)).toBeGreaterThan(Math.min(...alle));
    seiten.forEach(z => expect(z.reduce((a, h) => a + h, 0)).toBeLessThanOrEqual(MASSE.raster - MASSE.wochentage - z.length * MASSE.linie + 1e-6));
  });

  it('passt alles, genau eine Seite', () => {
    const doc = dom(renderKalenderPdf(wochenVm(6)));
    expect(doc.querySelectorAll('.rp-seite')).toHaveLength(1);
    expect(doc.querySelectorAll('.kp-karte')).toHaveLength(6);
    expect(doc.querySelector('.kp-forts')).toBeNull();
  });

  it('voller Tag: die Woche läuft auf weiteren Seiten weiter, alle Karten stehen im Raster', () => {
    const doc = dom(renderKalenderPdf(wochenVm(30)));
    const seiten = doc.querySelectorAll('.rp-seite');
    expect(seiten.length).toBeGreaterThan(1);
    expect(doc.querySelectorAll('.kp-raster .kp-karte')).toHaveLength(30);
    seiten.forEach((s, i) => {
      expect(s.querySelectorAll('.kp-wt')).toHaveLength(7);
      expect(s.querySelector('.rp-fuss').textContent).toContain(`Seite ${i + 1} von ${seiten.length}`);
    });
    expect(seiten[0].querySelector('.rp-label').textContent).toBe('Kalender · Woche');
    expect(seiten[1].querySelector('.rp-label').textContent).toBe('Kalender · Woche · Fortsetzung');
    // nur der volle Mittwoch trägt „Fortsetzung“, die leeren Tage zeigen nur ihr Datum
    expect(seiten[0].querySelector('.kp-forts')).toBeNull();
    expect(seiten[1].querySelectorAll('.kp-forts')).toHaveLength(1);
    expect(seiten[1].querySelectorAll('.kp-tag')[2].querySelector('.kp-forts').textContent).toBe('Fortsetzung');
  });

  it('voller Monat: die Wochen verteilen sich auf mehrere Seiten, kein Video fehlt, keins doppelt', () => {
    const vm = monatsVm([]);
    vm.wochen.forEach(w => w.forEach((t) => { t.eintraege = Array.from({ length: 6 }, (_, k) => eintrag(`${t.iso}-${k}`, { titel: `${t.iso}-${k}` })); }));
    const doc = dom(renderKalenderPdf(vm));
    expect(doc.querySelectorAll('.rp-seite').length).toBeGreaterThan(2);
    const titel = [...doc.querySelectorAll('.kp-eintrag__titel')].map(el => el.textContent);
    expect(titel).toHaveLength(42 * 6);
    expect(new Set(titel).size).toBe(42 * 6);
  });

  it('Zeitraum: ein Raster über alle Monate, jede Seite nennt ihre Monate, der Erste steht als „1. Dez.“', () => {
    const vm = kalenderPdfVm({ eintraege: [], produktionen: [] }, { modus: 'zeitraum', von: '2026-11-10', bis: '2027-01-20' });
    vm.wochen.forEach(w => w.forEach((t) => {
      if (t.imZeitraum) t.eintraege = Array.from({ length: 4 }, (_, k) => eintrag(`${t.iso}-${k}`));
    }));
    const doc = dom(renderKalenderPdf(vm));
    const seiten = [...doc.querySelectorAll('.rp-seite')];
    expect(seiten.length).toBeGreaterThan(3);
    const titel = seiten.map(s => s.querySelector('.kp-titel').textContent);
    expect(titel[0]).toMatch(/^November 2026/);
    expect(titel.at(-1)).toMatch(/Januar 2027\.$/);
    expect(titel.some(t => t.includes('Dezember 2026'))).toBe(true);
    expect(seiten[0].querySelector('.rp-label').textContent).toBe('Kalender · 10.11.2026 bis 20.01.2027');
    expect(seiten.slice(1).some(s => s.querySelector('.rp-label').textContent.endsWith('· Fortsetzung'))).toBe(true);
    const koepfe = [...doc.querySelectorAll('.kp-tag__kopf > span:first-child')].map(el => el.textContent);
    expect(koepfe).toContain('1. Dez.');
    expect(koepfe).toContain('1. Jan.');
    expect(doc.querySelectorAll('.kp-raster .kp-eintrag')).toHaveLength(72 * 4);
  });

  it('kompakt in der Woche: Einträge mit Titel, Creator und Plattform · Typ, statt Karten', () => {
    const doc = dom(renderKalenderPdf(wochenVm(10, { dichte: 'kompakt' })));
    expect(doc.querySelectorAll('.kp-eintrag')).toHaveLength(10);
    expect(doc.querySelector('.kp-raster--karten')).toBeNull();
    expect(doc.querySelectorAll('.rp-seite')).toHaveLength(1);
    const erster = doc.querySelector('.kp-eintrag');
    expect(erster.querySelector('.kp-eintrag__titel').textContent).toBe('Titel 0');
    expect(erster.querySelector('.kp-eintrag__creator').textContent).toBe('Creator 0');
    expect(erster.querySelector('.kp-eintrag__format').textContent).toBe('Reel\u00a0· Video 1');
  });

  it('mehrere Produktionen: die Produktion steht vor Plattform · Typ', () => {
    const zwei = dom(renderKalenderPdf(wochenVm(2, { dichte: 'kompakt', produktionen })));
    const extra = zwei.querySelector('.kp-eintrag__format');
    expect(extra.querySelector('.kp-eintrag__produktion').textContent).toBe('Food');
    expect(extra.textContent).toBe('Food\u00a0· Reel\u00a0· Video 1');
    const eine = dom(renderKalenderPdf(wochenVm(2, { dichte: 'kompakt' })));
    expect(eine.querySelector('.kp-eintrag__produktion')).toBeNull();
  });

  it('ohne Titel: „Ohne Titel“ im Eintrag und auf der Karte', () => {
    const leer = { titel: '' };
    const zwei = dom(renderKalenderPdf(wochenVm(1, { dichte: 'kompakt', wochen: [wochenVm(0).wochen[0].map((t, i) => ({ ...t, eintraege: i === 2 ? [eintrag(1, leer)] : [] }))] })));
    expect(zwei.querySelector('.kp-eintrag__titel.is-leer').textContent).toBe('Ohne Titel');

    const doc = dom(renderKalenderPdf(monatsVm(Array.from({ length: 9 }, (_, i) => eintrag(i, i === 8 ? leer : {})))));
    expect(doc.querySelectorAll('.kp-eintrag__titel.is-leer')).toHaveLength(1);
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
    vm.wochen[0][2].eintraege = [eintrag(1, { creator: boese, titel: boese, format: boese, farbe: 'x;background:url(https://evil.test)' })];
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
