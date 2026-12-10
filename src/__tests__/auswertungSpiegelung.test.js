// Spiegelung: dasselbe Video zusätzlich auf der anderen Plattform. Eigene Zeile unter dem Original,
// ein gemeinsamer Ist-CPM über beide, Markierung und Plus nur fürs Team.

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  gruppenZeilen, istSpiegelung, originalVon, spiegelLabel, spiegelPlattform
} from '../modules/auswertung/auswertungSpiegelung.js';
import { baueModell } from '../modules/auswertung/auswertungModell.js';
import { renderTabellenGruppen } from '../modules/auswertung/auswertungTabelle.js';
import { bindeAnsicht, neuerZustand, renderAnsicht } from '../modules/auswertung/auswertungAnsicht.js';
import { einheit, post } from './auswertungErfassenTestKit.js';

const fertig = (id, einheitId, views, extra = {}) =>
  post(id, einheitId, { status: 'confirmed', metrics: { views }, ...extra });

const REEL = fertig('p1', 'video:v1', 8000, { postedAt: '2026-11-01' });
const TIKTOK = fertig('p2', 'video:v1', 2000, { plattform: 'tiktok', postedAt: '2026-11-08' });
const ANDERES = fertig('p3', 'video:v2', 4000);
const EINHEITEN = [einheit(1), einheit(2, { creator: einheit(1).creator })];

const modellAus = (posts, kostenJeVideo = { v1: 250, v2: 400 }) => baueModell(
  { einheiten: EINHEITEN, posts, kostenJeVideo, produktionen: [{ id: 'pr1', name: 'Q3 Slushi', linien: [] }] },
  { ebene: 'produktion', produktionId: 'pr1' }
);
const parse = (html) => new DOMParser().parseFromString(`<table>${html}</table>`, 'text/html');
const zeile = (d, id) => d.querySelector(`tr[data-post-id="${id}"]`);

describe('Spiegelung: Regeln', () => {
  it('Reel ↔ TikTok, sonst kein Gegenstück; hat die Einheit es schon, keins mehr', () => {
    expect(spiegelPlattform(REEL, [REEL])).toBe('tiktok');
    expect(spiegelPlattform(TIKTOK, [TIKTOK])).toBe('ig_reel');
    expect(spiegelPlattform(REEL, [REEL, TIKTOK])).toBeNull();
    expect(spiegelPlattform(REEL, [REEL, post('n', 'video:v1', { plattform: 'tiktok' })])).toBeNull();
    expect(spiegelLabel('tiktok')).toBe('Auf TikTok spiegeln');
    expect(spiegelLabel('ig_reel')).toBe('Als Reel spiegeln');
  });

  it('ein Video als Story oder Feed-Post geht nach TikTok, Story- und Bild-Einheiten haben kein Gegenstück', () => {
    const story = post('s', 'video:v1', { plattform: 'ig_story' });
    expect(spiegelPlattform(story, [story])).toBe('tiktok');
    expect(spiegelPlattform(post('f', 'video:v1', { plattform: 'ig_post' }), [])).toBe('tiktok');
    expect(spiegelPlattform(story, [story, TIKTOK])).toBeNull();
    expect(spiegelPlattform(post('s2', 'story:s1', { plattform: 'ig_story' }), [])).toBeNull();
    expect(spiegelPlattform(post('b', 'still:i1', { plattform: 'ig_post' }), [])).toBeNull();
  });

  it('Original ist der zuerst gepostete bestätigte Post, alle anderen der Einheit sind Spiegelung', () => {
    expect(originalVon([TIKTOK, REEL])).toBe(REEL);
    const frueherEntwurf = post('e', 'video:v1', { plattform: 'tiktok', postedAt: '2026-10-01' });
    expect(originalVon([frueherEntwurf, REEL])).toBe(REEL);
    expect(originalVon([frueherEntwurf])).toBe(frueherEntwurf);
    const ohneDatum = fertig('o', 'video:v1', 1, { postedAt: null });
    expect(originalVon([ohneDatum, TIKTOK])).toBe(TIKTOK);
    expect(istSpiegelung(TIKTOK, [REEL, TIKTOK])).toBe(true);
    expect(istSpiegelung(REEL, [REEL, TIKTOK])).toBe(false);
    expect(istSpiegelung(REEL, [REEL])).toBe(false);
  });

  it('Block je Einheit an der Stelle ihres ersten Posts, Original vorn, offene der Einheit dahinter', () => {
    const offenTiktok = { post: post('n', 'video:v1', { plattform: 'tiktok' }) };
    const offenFremd = { post: post('m', 'video:v9') };
    const zeilen = gruppenZeilen({ posts: [TIKTOK, ANDERES, REEL], offen: [offenFremd, offenTiktok] });
    expect(zeilen.map(z => (z.post || z.offen.post).id)).toEqual(['p1', 'p2', 'n', 'p3', 'm']);
    expect(zeilen.map(z => [z.start, z.spiegel, z.groesse])).toEqual([
      [true, false, 3], [false, true, 3], [false, true, 3], [true, false, 1], [true, false, 1]
    ]);
  });
});

describe('Spiegelung: Tabelle', () => {
  it('eigene Zeile unter dem Original, ein Ist-CPM über beide Zeilen', () => {
    const d = parse(renderTabellenGruppen(modellAus([TIKTOK, ANDERES, REEL]), { team: true, zeigeKosten: true }));
    const ids = [...d.querySelectorAll('tr[data-post-id]')].map(tr => tr.dataset.postId);
    expect(ids.indexOf('p2')).toBe(ids.indexOf('p1') + 1);
    const cpm = zeile(d, 'p1').querySelector('td.auswertung-tabelle__cpm');
    expect(cpm.getAttribute('rowspan')).toBe('2');
    // 250 € ÷ 10.000 Aufrufe aus Reel und TikTok
    expect(cpm.querySelector('.auswertung-cpm').getAttribute('aria-label').replace(/\u00a0/g, ' ')).toBe('Ist-CPM 25 €, Günstig');
    expect(zeile(d, 'p2').querySelector('td.auswertung-tabelle__cpm')).toBeNull();
    expect(zeile(d, 'p2').querySelectorAll('td')).toHaveLength(zeile(d, 'p1').querySelectorAll('td').length - 1 - 2);
  });

  it('Team und Kunde sehen die Spiegelung markiert, das Plus hat nur das Team (ADR 0097)', () => {
    const modell = modellAus([REEL, TIKTOK]);
    [true, false].forEach((team) => {
      const d = parse(renderTabellenGruppen(modell, { team, zeigeKosten: true }));
      expect(zeile(d, 'p2').classList.contains('auswertung-zeile--spiegel')).toBe(true);
      expect(zeile(d, 'p2').querySelector('.auswertung-tabelle__sub').textContent).toMatch(/^Spiegelung · /);
      expect(zeile(d, 'p1').classList.contains('auswertung-zeile--spiegel')).toBe(false);
      expect(zeile(d, 'p1').querySelector('td.auswertung-tabelle__cpm').getAttribute('rowspan')).toBe('2');
    });

    const kunde = renderTabellenGruppen(modell, { team: false, spiegeln: true });
    expect(kunde).not.toContain('data-auswertung-spiegeln');
  });

  it('jedes gepostete Video hat das Plus, auch als Story, nur Story- und Bild-Einheiten nicht', () => {
    const storyAmVideo = fertig('s1', 'video:v2', 9000, { plattform: 'ig_story' });
    const html = renderTabellenGruppen(modellAus([REEL, storyAmVideo]), { team: true, spiegeln: true });
    const plus = [...parse(html).querySelectorAll('[data-auswertung-spiegeln]')];
    expect(plus.map(k => [k.dataset.auswertungSpiegeln, k.dataset.plattform]).sort()).toEqual([['p1', 'tiktok'], ['s1', 'tiktok']]);

    const storyEinheit = einheit(3, { id: 'story:t1', art: 'story' });
    const nurStory = baueModell(
      { einheiten: [...EINHEITEN, storyEinheit], posts: [fertig('s2', 'story:t1', 100, { plattform: 'ig_story' })], kostenJeVideo: {}, produktionen: [{ id: 'pr1', name: 'Q3 Slushi', linien: [] }] },
      { ebene: 'produktion', produktionId: 'pr1' }
    );
    expect(renderTabellenGruppen(nurStory, { team: true, spiegeln: true })).not.toContain('data-auswertung-spiegeln');
  });

  it('Plus nur mit Recht zum Erfassen, nur am Original und nur ohne Gegenstück', () => {
    const allein = modellAus([REEL]);
    expect(renderTabellenGruppen(allein, { team: true })).not.toContain('data-auswertung-spiegeln');
    expect(renderTabellenGruppen(allein, { team: false, spiegeln: true })).not.toContain('data-auswertung-spiegeln');
    const knopf = parse(renderTabellenGruppen(allein, { team: true, spiegeln: true })).querySelector('[data-auswertung-spiegeln]');
    expect(knopf.dataset).toMatchObject({ auswertungSpiegeln: 'p1', plattform: 'tiktok' });
    expect(knopf.getAttribute('aria-label')).toBe('Auf TikTok spiegeln');
    expect(renderTabellenGruppen(modellAus([REEL, TIKTOK]), { team: true, spiegeln: true })).not.toContain('data-auswertung-spiegeln');
  });
});

describe('Spiegelung: Plus in der Ansicht', () => {
  let loese;
  afterEach(() => { loese?.(); document.body.innerHTML = ''; });

  function mount(kontext) {
    const m = modellAus([REEL]);
    const zustand = neuerZustand();
    document.body.innerHTML = renderAnsicht(m, zustand, kontext);
    const root = document.querySelector('[data-auswertung]');
    const onSpiegeln = vi.fn();
    const onAnsicht = vi.fn();
    loese = bindeAnsicht(root, { modell: () => m, zustand, kontext, posterCache: new Map(), onAnsicht, onSpiegeln });
    return { root, onSpiegeln, onAnsicht };
  }

  it('Klick meldet Post und Zielplattform und öffnet nicht die Zeile', () => {
    const { root, onSpiegeln, onAnsicht } = mount({ team: true, zeigeKosten: false, spiegeln: true, unterreiter: false });
    const knopf = root.querySelector('[data-auswertung-spiegeln]');
    knopf.click();
    expect(onSpiegeln).toHaveBeenCalledWith(expect.objectContaining({ id: 'p1' }), 'tiktok', knopf);
    expect(onAnsicht).not.toHaveBeenCalled();
  });

  it('ohne Recht kein Plus', () => {
    const { root } = mount({ team: true, zeigeKosten: false, spiegeln: false, unterreiter: false });
    expect(root.querySelector('[data-auswertung-spiegeln]')).toBeNull();
  });
});
