import { describe, it, expect } from 'vitest';
import { renderKalenderPdf } from '../modules/kalender-pdf/kalenderPdfVorlage.js';
import { KALENDER_PDF_CSS } from '../modules/kalender-pdf/kalenderPdfStil.js';
import { dom, eintrag, monatsVm, wochenVm, zeilenJeSeite } from './kalenderPdfTestKit.js';

const BILD = 'https://projekt.supabase.co/storage/v1/object/public/creator/lea_thumb.avif?v=1';
const MIT_TYP = { format: 'Reel · UGC · Video 1', creator: 'Maximilian von Eschenbach-Rothenburg', bild: BILD, initial: 'M' };

/** Rumpf der CSS-Regel mit diesem Selektor. */
const regel = (selektor) => {
  const start = KALENDER_PDF_CSS.indexOf(`\n${selektor} {`);
  expect(start, selektor).toBeGreaterThan(-1);
  return KALENDER_PDF_CSS.slice(start, KALENDER_PDF_CSS.indexOf('}', start));
};

describe('Kalender-PDF: Plattform und Typ', () => {
  it('Kompakt und Karte nennen Plattform, Typ und Video-Nr.', () => {
    const komp = dom(renderKalenderPdf(wochenVm(1, { dichte: 'kompakt', wochen: wochenMit([eintrag(1, MIT_TYP)]) })));
    expect(komp.querySelector('.kp-eintrag__format').textContent).toBe('Reel\u00a0· UGC\u00a0· Video 1');

    const karte = dom(renderKalenderPdf(wochenVm(1, { wochen: wochenMit([eintrag(1, MIT_TYP)]) })));
    expect(karte.querySelector('.kp-karte__format').textContent).toBe('Reel\u00a0· UGC\u00a0· Video 1');
  });
});

describe('Kalender-PDF: Namen werden nie abgeschnitten', () => {
  it('Titel, Creator und Format brechen um, keine Regel kürzt sie mit „…“', () => {
    ['.kp-eintrag__titel', '.kp-eintrag__creator', '.kp-eintrag__format', '.kp-karte__titel', '.kp-karte__creator',
      '.kp-karte__format'].forEach((selektor) => {
      const css = regel(selektor);
      expect(css, selektor).toContain('overflow-wrap: anywhere');
      expect(css, selektor).not.toMatch(/ellipsis|nowrap/);
    });
    expect(regel('.kp-karte__produktion span:last-child')).toContain('overflow-wrap: anywhere');
  });

  it('der Creator-Name verlinkt das Profil, ohne Account bleibt er Text', () => {
    const url = 'https://www.instagram.com/lea.berg/';
    const mit = eintrag(1, { creator: 'Lea Berg', instagramUrl: url });
    const ohne = eintrag(2, { creator: 'Max Adler' });
    const komp = dom(renderKalenderPdf(wochenVm(1, { dichte: 'kompakt', wochen: wochenMit([mit, ohne]) })));
    const links = [...komp.querySelectorAll('.kp-eintrag__creator a')];
    expect(links).toHaveLength(1);
    expect(links[0].textContent).toBe('Lea Berg');
    expect(links[0].getAttribute('href')).toBe(url);
    expect(komp.querySelectorAll('.kp-eintrag__creator')[1].querySelector('a')).toBeNull();

    const karte = dom(renderKalenderPdf(wochenVm(1, { wochen: wochenMit([mit]) })));
    expect(karte.querySelector('.kp-karte__creator a').getAttribute('href')).toBe(url);
  });

  it('ein Anführungszeichen in der Adresse bricht nicht aus href aus', () => {
    const boese = 'https://www.instagram.com/a" onmouseover="alert(1)';
    const html = renderKalenderPdf(wochenVm(1, { dichte: 'kompakt', wochen: wochenMit([eintrag(1, { instagramUrl: boese })]) }));
    expect(html).toContain('href="https://www.instagram.com/a&quot; onmouseover=&quot;alert(1)"');
    expect(html).not.toContain('onmouseover="alert');
  });

  it('der volle Name steht im HTML, auch bei langen Namen', () => {
    const doc = dom(renderKalenderPdf(wochenVm(1, { dichte: 'kompakt', wochen: wochenMit([eintrag(1, MIT_TYP)]) })));
    expect(doc.querySelector('.kp-eintrag__creator').textContent).toBe('Maximilian von Eschenbach-Rothenburg');
  });

  it('ein Tag mit Namen, die mehr Platz brauchen, macht seine Woche höher, alle Videos bleiben in der Zelle', () => {
    const zeilenVon = (html) => zeilenJeSeite(html)[0];
    const kurz = renderKalenderPdf(monatsVm(Array.from({ length: 4 }, (_, i) => eintrag(i))));
    const lang = renderKalenderPdf(monatsVm(Array.from({ length: 4 }, (_, i) => eintrag(i, MIT_TYP))));
    expect(zeilenVon(lang)[1] - zeilenVon(lang)[0]).toBeGreaterThan(zeilenVon(kurz)[1] - zeilenVon(kurz)[0]);
    expect(dom(lang).querySelectorAll('.rp-seite')).toHaveLength(1);
    expect(dom(lang).querySelectorAll('.kp-raster .kp-eintrag')).toHaveLength(4);
  });
});

describe('Kalender-PDF: Profilbild des Creators', () => {
  const bildStil = (doc) => [...doc.querySelectorAll('.kp-avatar__bild')].map(el => el.getAttribute('style'));

  it('Eintrag und Karte zeigen das Bild, der Buchstabe liegt darunter', () => {
    const komp = dom(renderKalenderPdf(wochenVm(1, { dichte: 'kompakt', wochen: wochenMit([eintrag(1, MIT_TYP)]) })));
    expect(bildStil(komp)).toEqual([`background-image:url('${BILD}')`]);
    expect(komp.querySelector('.kp-avatar').textContent).toBe('M');

    const karte = dom(renderKalenderPdf(wochenVm(1, { wochen: wochenMit([eintrag(1, MIT_TYP)]) })));
    expect(karte.querySelectorAll('.kp-karte .kp-avatar--bubble .kp-avatar__bild')).toHaveLength(1);
  });

  it('ohne Bild oder mit unsicherer Adresse bleibt es beim Buchstaben', () => {
    const vm = wochenVm(1, { dichte: 'kompakt', wochen: wochenMit([
      eintrag(1, { bild: null }),
      eintrag(2, { bild: 'javascript:alert(1)' }),
      eintrag(3, { bild: 'http://unsicher.test/a.avif' })
    ]) });
    const html = renderKalenderPdf(vm);
    expect(dom(html).querySelectorAll('.kp-avatar__bild')).toHaveLength(0);
    expect(dom(html).querySelectorAll('.kp-avatar')).toHaveLength(3);
    expect(html).not.toContain('unsicher.test');
  });

  it('data:image geht durch, Anführungszeichen und Klammern brechen nicht aus url(…) aus', () => {
    const boese = `https://projekt.supabase.co/a.avif');background:url(https://evil.test/x)`;
    const vm = wochenVm(1, { dichte: 'kompakt', wochen: wochenMit([
      eintrag(1, { bild: 'data:image/svg+xml;charset=utf-8,%3Csvg%3E%3C/svg%3E' }),
      eintrag(2, { bild: boese })
    ]) });
    const doc = dom(renderKalenderPdf(vm));
    const stile = bildStil(doc);
    expect(stile).toHaveLength(2);
    expect(stile[0]).toContain('data:image/svg+xml');
    expect(stile[1].match(/url\(/g)).toHaveLength(1);
    expect(stile[1]).not.toContain("'),");
    expect(doc.querySelectorAll('.kp-avatar__bild')[1].style.backgroundImage).toContain('%27%29;background:url%28https');
  });
});

/** Woche (nur die Tage) mit `eintraege` am Mittwoch. */
function wochenMit(eintraege) {
  return [wochenVm(0).wochen[0].map((t, i) => ({ ...t, eintraege: i === 2 ? eintraege : [] }))];
}
