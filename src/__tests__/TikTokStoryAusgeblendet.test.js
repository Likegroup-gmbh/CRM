// TikTok-Stories sind in der Casting-Ansicht ausgeblendet: Formatzeile, Status, Reichweite,
// Link-Klicks und Preis. DB-Felder bleiben, ein Schalter in castingFormate.js holt alles zurück.
// Die Zeilenhöhen folgen dem Raster (.plattform-zeilen): der TikTok-Block hat jetzt eine Zeile.

import { describe, it, expect } from 'vitest';
import {
  FORMATE,
  TIKTOK_STORY_SICHTBAR,
  formatSichtbar,
  sichtbareFormatBloecke,
  sichtbareFormatZeilen
} from '../modules/creator-auswahl/castingFormate.js';
import { renderBody } from '../modules/creator-auswahl/castingDetailDrawerView.js';
import { CreatorAuswahlAddDrawer } from '../modules/creator-auswahl/CreatorAuswahlAddDrawer.js';
import { baseCtx, cell, rowDoc } from './sourcingTabelleTestKit.js';

const ITEM = {
  id: 'i1',
  name: 'Ada',
  link_instagram: 'https://www.instagram.com/ada/',
  link_tiktok: 'https://www.tiktok.com/@ada',
  follower_instagram: 1000,
  follower_tiktok: 2000,
  preis_tiktok_video: '800',
  preis_tiktok_story: '300',
  tt_story_status: 'erhalten',
  tt_story_reichweite: 4000,
  tt_story_link_klicks: 120
};

const formate = (hiddenColumns, plattform) => sichtbareFormatBloecke(hiddenColumns)
  .find(b => b.plattform === plattform)?.formate.map(f => f.key);

const zeilen = (spalte, plattform, item = ITEM, ctx = {}) =>
  Array.from(cell(spalte, item, ctx).querySelectorAll(`.plattform-zeile[data-plattform="${plattform}"]`));

describe('TikTok-Stories ausgeblendet', () => {
  it('steht im Schalter auf aus, die Daten des Formats bleiben im Katalog', () => {
    expect(TIKTOK_STORY_SICHTBAR).toBe(false);
    expect(FORMATE.map(f => f.key)).toContain('tt_story');
    expect(formatSichtbar(FORMATE.find(f => f.key === 'tt_story'))).toBe(false);
    for (const key of ['ig_reel', 'ig_story', 'tt_video']) {
      expect(formatSichtbar(FORMATE.find(f => f.key === key)), key).toBe(true);
    }
  });

  it('gibt dem TikTok-Block nur die Video-Zeile, Instagram behält Reels und Stories', () => {
    expect(formate([], 'instagram')).toEqual(['ig_reel', 'ig_story']);
    expect(formate([], 'tiktok')).toEqual(['tt_video']);
    expect(sichtbareFormatZeilen([]).map(z => z.key)).toEqual(['ig_reel', 'ig_story', 'tt_video']);
  });

  it('fällt auf die reine Link-Zeile zurück, wenn die Liste auch das TikTok-Video ausblendet', () => {
    const nurStories = formate(['cp-col-views-tt-12'], 'tiktok');

    expect(nurStories).toEqual(['tiktok_profil']);
  });

  it('zeichnet in keiner Formatspalte eine TikTok-Story-Zeile', () => {
    const doc = rowDoc(ITEM);

    expect(doc.querySelector('[data-format="tt_story"]')).toBeNull();
    expect(doc.querySelector('[data-field="tt_story_status"]')).toBeNull();
    expect(doc.querySelector('[data-field="tt_story_reichweite"]')).toBeNull();
    expect(doc.querySelector('[data-field="tt_story_link_klicks"]')).toBeNull();
    expect(doc.querySelector('[data-field="preis_tiktok_story"]')).toBeNull();
  });

  it('zeigt die Instagram-Stories weiter mit Status und Preis', () => {
    const doc = rowDoc({ ...ITEM, preis_story: '250' });

    expect(doc.querySelector('[data-format="ig_story"]')).not.toBeNull();
    expect(doc.querySelector('[data-field="preis_story"]')).not.toBeNull();
  });

  it('hält die Zeilen aller Spalten im Raster: TikTok hat eine Zeile, Instagram zwei', () => {
    for (const spalte of ['cp-col-plattform', 'cp-col-views-12', 'cp-col-preis-stueck', 'cp-col-prognose-cpm-12']) {
      expect(zeilen(spalte, 'instagram').map(z => z.dataset.format), spalte).toEqual(['ig_reel', 'ig_story']);
      expect(zeilen(spalte, 'tiktok').map(z => z.dataset.format), spalte).toEqual(['tt_video']);
    }
  });

  it('lässt Follower und Engagement je Plattform über deren Zeilen reichen', () => {
    for (const spalte of ['cp-col-follower', 'cp-col-engagement']) {
      const [ig] = zeilen(spalte, 'instagram');
      const [tt] = zeilen(spalte, 'tiktok');

      expect(ig.getAttribute('style'), spalte).toContain('grid-row: span 2');
      // Eine Zeile braucht keine Spanne, sie belegt genau eine Rasterzeile
      expect(tt.getAttribute('style'), spalte).toBeNull();
    }
  });

  it('zeigt in der Detailansicht keine TikTok-Story-Werte, die Instagram-Stories bleiben', () => {
    const detail = { liste: {}, isKunde: false, canEdit: true, items: [ITEM], ...baseCtx() };
    const html = renderBody(detail, ITEM);

    expect(html).toContain('Preis Video TikTok');
    expect(html).not.toContain('Preis Story TikTok');
    expect(html).not.toContain('TikTok Stories');
    expect(html).toContain('Instagram Stories');
  });
});

describe('TikTok-Stories im Formular "Creator hinzufügen"', () => {
  const formular = (plattformen) => {
    const drawer = Object.create(CreatorAuswahlAddDrawer.prototype);
    drawer.mode = 'manual';
    drawer.detail = { liste: { plattformen }, getTeilbereiche: () => [], items: [] };
    drawer.zeigtTikTokPreise = () => true;
    return new DOMParser().parseFromString(`<div>${drawer.renderForm()}</div>`, 'text/html');
  };

  it('fragt den TikTok-Story-Preis nicht mehr ab, Video und Gesamtpreis TikTok bleiben', () => {
    const doc = formular(['instagram', 'tiktok']);

    expect(doc.querySelector('[name="preis_tiktok_story"]')).toBeNull();
    expect(doc.querySelector('[name="preis_tiktok_video"]')).not.toBeNull();
    expect(doc.querySelector('[name="pricing_tiktok"]')).not.toBeNull();
  });

  it('setzt den Gesamtpreis TikTok neben den Video-Preis statt in eine halb leere Zeile', () => {
    const doc = formular(['instagram', 'tiktok']);
    const reihe = doc.querySelector('[name="preis_tiktok_video"]').closest('.form-row');

    expect(reihe.querySelector('[name="pricing_tiktok"]')).not.toBeNull();
  });
});
