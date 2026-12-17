import { describe, it, expect, vi, afterEach } from 'vitest';
import { gastSpalten } from '../modules/share/linkZugangSpalten.js';
import { linkZugangTabelleHtml } from '../modules/share/linkZugangTabelle.js';
import { ladeMasterlisteAlsGast } from '../modules/creator/masterlisteGastAnsicht.js';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const C = '33333333-3333-4333-8333-333333333333';

const STANDARD = ['ml-col-ig', 'ml-col-follower-ig', 'ml-col-engagement', 'ml-col-tt', 'ml-col-follower-tt', 'ml-col-ort', 'ml-col-branchen'];
const ids = (spalten) => spalten.map((s) => s.id);

function zeile(extra = {}) {
  return {
    name: 'Lisa',
    instagram: { handle: 'lisa', url: 'https://www.instagram.com/lisa/' },
    tiktok: null,
    followerInstagram: 12300,
    followerTiktok: null,
    engagement: 2.5,
    ort: 'Berlin',
    branchen: ['Food'],
    profilbild: null,
    ...extra,
  };
}

function tabelle(liste, optionen) {
  const div = document.createElement('div');
  div.innerHTML = linkZugangTabelleHtml({ art: 'creator_list', titel: 'x', zeilen: [], ...liste }, optionen);
  return div;
}

const koepfe = (div) => [...div.querySelectorAll('thead th')].map((th) => th.textContent);

afterEach(() => {
  delete window.guestShare;
});

describe('Gast-Tabelle: Spalten folgen dem Team', () => {
  it('Casting und Listen ohne Auswahl behalten die sechs festen Spalten', () => {
    expect(ids(gastSpalten({ art: 'sourcing' }))).toEqual(['name', 'instagram', 'tiktok', 'engagement', 'ort', 'branchen']);
  });

  it('zeigt nur die eingeblendeten Spalten, Name steht immer da', () => {
    const div = tabelle({ spalten: ['ml-col-ig', 'ml-col-engagement'], zeilen: [zeile()] });
    expect(koepfe(div)).toEqual(['Name', 'Instagram', 'Engagement']);
    expect(div.querySelectorAll('tbody td')).toHaveLength(3);
  });

  it('ohne irgendeine Standardspalte bleibt der Name', () => {
    expect(koepfe(tabelle({ spalten: [], zeilen: [zeile()] }))).toEqual(['Name']);
  });

  it('eine Zelle je Plattform, sobald Profil oder Follower sichtbar ist', () => {
    expect(ids(gastSpalten({ spalten: ['ml-col-follower-ig'] }))).toEqual(['name', 'instagram']);
    expect(ids(gastSpalten({ spalten: ['ml-col-tt'] }))).toEqual(['name', 'tiktok']);
    const div = tabelle({ spalten: ['ml-col-follower-ig'], zeilen: [zeile({ instagram: null })] });
    expect(div.querySelector('.link-zugang__zahl').textContent).toBe('12,3K');
    expect(div.querySelector('a')).toBeNull();
  });

  it('zeigt Creator Art, Sprachen, Mail und Telefon nach den Branchen', () => {
    const spalten = [...STANDARD, 'ml-col-art', 'ml-col-sprachen', 'ml-col-mail', 'ml-col-telefon'];
    const div = tabelle({
      spalten,
      zeilen: [zeile({ art: ['UGC'], sprachen: ['Deutsch', 'Englisch'], mail: 'lisa@privat.de', telefon: '0170 123' })],
    });
    expect(koepfe(div)).toEqual([
      'Name', 'Instagram', 'TikTok', 'Engagement', 'Ort', 'Branchen', 'Creator Art', 'Sprachen', 'Mail', 'Telefon',
    ]);
    const mail = div.querySelector('a[href^="mailto:"]');
    expect(mail.getAttribute('href')).toBe('mailto:lisa@privat.de');
    expect(mail.getAttribute('rel')).toBe('noopener noreferrer nofollow');
    expect([...div.querySelectorAll('.link-zugang__tag')].map((t) => t.textContent)).toEqual(['Food', 'UGC', 'Deutsch', 'Englisch']);
    expect(div.textContent).toContain('0170 123');
  });

  it('kein href aus einer ungeprüften Mail-Adresse', () => {
    const div = tabelle({ spalten: ['ml-col-mail'], zeilen: [zeile({ mail: 'a@b.de?bcc=evil@x.de' })] });
    expect(div.querySelector('a')).toBeNull();
    expect(div.querySelectorAll('.link-zugang__leer')).toHaveLength(1);
  });

  it('leere Liste: Hinweis über alle Spalten', () => {
    const div = tabelle({ spalten: ['ml-col-ig', 'ml-col-ort'], zeilen: [] });
    expect(div.querySelector('.link-zugang__leer-zeile').getAttribute('colspan')).toBe('3');
  });
});

describe('Gast-Tabelle: eigene Spalten', () => {
  const eigene = (liste) => liste.map(([id, name, typ, anker]) => ({ id, name, typ, anker }));

  it('stehen hinter ihrer Standardspalte, sonst am Ende', () => {
    const spalten = gastSpalten({
      spalten: STANDARD,
      eigene: eigene([
        [A, 'Notiz', 'text', 'ml-col-ort'],
        [B, 'Intern?', 'text', null],
        [C, 'Webseite', 'link', 'ml-col-bild'],
      ]),
    });
    expect(ids(spalten)).toEqual([
      'name', 'instagram', `custom:${C}`, 'tiktok', 'engagement', 'ort', `custom:${A}`, 'branchen', `custom:${B}`,
    ]);
  });

  it('Anker auf eine ausgeblendete Spalte: die Spalte wandert ans Ende', () => {
    const spalten = gastSpalten({
      spalten: ['ml-col-ig'],
      eigene: eigene([[A, 'Notiz', 'text', 'ml-col-ort'], [B, 'Hinweis', 'text', 'ml-col-ig']]),
    });
    expect(ids(spalten)).toEqual(['name', 'instagram', `custom:${B}`, `custom:${A}`]);
  });

  it('mehrere Spalten hinter derselben Standardspalte behalten ihre Reihenfolge', () => {
    const spalten = gastSpalten({
      spalten: ['ml-col-ort'],
      eigene: eigene([[B, 'Zweite', 'text', 'ml-col-ort'], [A, 'Erste', 'text', 'ml-col-ort']]),
    });
    expect(ids(spalten)).toEqual(['name', 'ort', `custom:${B}`, `custom:${A}`]);
  });

  it('Kundenfeedback steht vor eigenen Spalten, die dahinter verankert sind', () => {
    const spalten = gastSpalten(
      { spalten: ['ml-col-ig'], eigene: eigene([[A, 'Nach Feedback', 'text', 'ml-col-feedback']]) },
      { feedbackHtml: () => '' },
    );
    expect(ids(spalten)).toEqual(['name', 'instagram', 'feedback', `custom:${A}`]);
  });

  it('rendert Werte je Typ, escaped sie und verlinkt nur http(s)', () => {
    const div = tabelle({
      spalten: [],
      eigene: eigene([
        [A, 'Notiz', 'text', null],
        [B, 'Webseite', 'link', null],
        [C, 'Fertig', 'boolean', null],
        ['44444444-4444-4444-8444-444444444444', 'Frist', 'date', null],
        ['55555555-5555-4555-8555-555555555555', 'Evil', 'link', null],
      ]),
      zeilen: [{
        ...zeile(),
        eigene: {
          [A]: '<img src=x onerror=alert(1)>',
          [B]: 'https://www.lisa.de/portfolio',
          [C]: 'true',
          '44444444-4444-4444-8444-444444444444': '2027-03-09',
          '55555555-5555-4555-8555-555555555555': 'javascript:alert(1)',
        },
      }],
    });
    expect(koepfe(div)).toEqual(['Name', 'Notiz', 'Webseite', 'Fertig', 'Frist', 'Evil']);
    const zellen = [...div.querySelectorAll('tbody td.link-zugang__eigen')];
    expect(zellen[0].querySelector('img')).toBeNull();
    expect(zellen[0].textContent).toBe('<img src=x onerror=alert(1)>');
    expect(zellen[1].querySelector('a').getAttribute('href')).toBe('https://www.lisa.de/portfolio');
    expect(zellen[1].textContent).toBe('lisa.de');
    expect(zellen[2].textContent).toBe('Ja');
    expect(zellen[3].textContent).toBe('09.03.2027');
    expect(zellen[4].querySelector('a')).toBeNull();
    expect(zellen[4].querySelector('.link-zugang__leer')).not.toBeNull();
  });

  it('fehlender Wert ist ein Strich', () => {
    const div = tabelle({ spalten: [], eigene: eigene([[A, 'Notiz', 'text', null]]), zeilen: [zeile()] });
    expect(div.querySelector('td.link-zugang__eigen .link-zugang__leer')).not.toBeNull();
  });
});

describe('Masterliste für Code-Gäste folgt derselben Auswahl', () => {
  it('kürzt die RPC-Antwort auf die sichtbaren Spalten und eigenen Werte', async () => {
    const rpc = vi.fn(async () => ({
      data: {
        titel: 'Food',
        spalten: ['ml-col-ig', 'ml-col-telefon'],
        eigene: [{ id: A, name: 'Notiz', typ: 'text', anker: 'ml-col-ig' }],
        zeilen: [{
          name: 'Lisa', instagram: 'lisa', ort: 'Berlin', mail: 'lisa@privat.de', telefon: '0170 123',
          eigene: { [A]: 'Top', [B]: 'GEHEIM' },
        }],
      },
      error: null,
    }));
    const liste = await ladeMasterlisteAlsGast('l1', { rpc });
    expect(liste.zeilen[0]).toMatchObject({ telefon: '0170 123', eigene: { [A]: 'Top' }, ort: null });
    expect(liste.zeilen[0]).not.toHaveProperty('mail');
    expect(JSON.stringify(liste)).not.toMatch(/privat\.de|Berlin|GEHEIM/);

    const div = tabelle(liste);
    expect(koepfe(div)).toEqual(['Name', 'Instagram', 'Notiz', 'Telefon']);
  });
});
