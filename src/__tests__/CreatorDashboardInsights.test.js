// Creator-Dashboard · Insights: Zustand je Content-Stück aus seinen Posts (Edge Function), Zahl am Tab,
// Texte der Tabelle und des Drawers, Regeln für Netlify, Hinweis „aus dem Creator-Dashboard“ im CRM.
import { describe, it, expect } from 'vitest';
import {
  bearbeitbarerPost, formatText, insightZeile, insightZustand, insightsDran, insightsErwartet, nurScreenshots, screenshotName,
} from '../../supabase/functions/creator-dashboard/insightsAnsicht.ts';
import { abgabeText, groesseText, kopfZeile, linkFehler, screenshotFehler } from '../modules/creator-dashboard/dashboardInsightsModell.js';
import { dashboardHinweis } from '../modules/auswertung/auswertungPruefbereich.js';
import { eintragSub } from '../modules/auswertung/auswertungArbeitsliste.js';

const regeln = require('../../netlify/functions/_shared/dashboard/insightsRegeln.js');

const post = (id, status, extra = {}) => ({
  id, video_id: 'v1', link: null, status, screenshot_pfade: [], dashboard_eingereicht_at: null, updated_at: '2026-12-01T10:00:00Z', ...extra,
});
const stueck = (extra = {}) => ({
  id: 'v1', position: 2, titel: 'ASMR', thema: null, video_name: null, content_format: ['Instagram Reel', 'UGC'], posting_datum: null, ...extra,
});

describe('insightZustand und bearbeitbarerPost', () => {
  it('ohne Post offen, mit Entwurf eingereicht, mit bestätigtem Post bestätigt', () => {
    expect(insightZustand([])).toBe('offen');
    expect(insightZustand([post('a', 'draft')])).toBe('eingereicht');
    expect(insightZustand([post('a', 'draft'), post('b', 'confirmed')])).toBe('bestaetigt');
  });

  it('bearbeitet wird der eigene Entwurf, nach Bestätigung keiner', () => {
    const team = post('team', 'draft', { updated_at: '2026-12-03T10:00:00Z' });
    const eigen = post('eigen', 'draft', { dashboard_eingereicht_at: '2026-12-02T10:00:00Z' });
    expect(bearbeitbarerPost([team, eigen]).id).toBe('eigen');
    expect(bearbeitbarerPost([team]).id).toBe('team');
    expect(bearbeitbarerPost([eigen, post('c', 'confirmed')])).toBeNull();
  });
});

describe('insightZeile', () => {
  const kontext = { postingFallback: '2026-11-30', groessen: new Map([['k/p/1733300000000-IMG_3201.jpg', 1258291]]) };

  it('Format aus den Plattform-Formaten, Posting-Datum vom Stück, sonst aus Kooperation oder Briefing', () => {
    const z = insightZeile(stueck(), [], kontext);
    expect(z).toMatchObject({ label: 'Video 2', titel: 'ASMR', format: 'Instagram Reel', postingDatum: '2026-11-30', zustand: 'offen', bearbeitbar: true });
    expect(insightZeile(stueck({ posting_datum: '2026-12-05' }), [], kontext).postingDatum).toBe('2026-12-05');
  });

  it('Screenshots mit lesbarem Namen und Größe, Datum der Abgabe aus dem Dashboard', () => {
    const p = post('p', 'draft', { screenshot_pfade: ['k/p/1733300000000-IMG_3201.jpg'], dashboard_eingereicht_at: '2026-12-04T09:00:00Z' });
    const z = insightZeile(stueck(), [p], kontext);
    expect(z.postId).toBe('p');
    expect(z.am).toBe('2026-12-04T09:00:00Z');
    expect(z.screenshots).toEqual([{ pfad: 'k/p/1733300000000-IMG_3201.jpg', name: 'IMG_3201.jpg', groesse: 1258291 }]);
  });

  it('bestätigt: gesperrt, zeigt den bestätigten Post', () => {
    const z = insightZeile(stueck(), [post('p', 'confirmed', { link: 'https://www.instagram.com/reel/abc/' })], kontext);
    expect(z).toMatchObject({ zustand: 'bestaetigt', bearbeitbar: false, postId: null, link: 'https://www.instagram.com/reel/abc/' });
  });
});

describe('Hilfen der Ansicht', () => {
  it('Stories nur mit Screenshots, Paid ohne Tab', () => {
    expect(nurScreenshots(['Instagram Story', 'UGC'])).toBe(true);
    expect(nurScreenshots(['Instagram Story', 'TikTok'])).toBe(false);
    expect(nurScreenshots([])).toBe(false);
    expect(formatText(['Instagram Reel', 'TikTok'])).toBe('Instagram Reel · TikTok');
    expect(formatText(['UGC'])).toBeNull();
    expect(insightsErwartet('paid_creator_ads')).toBe(false);
    expect(insightsErwartet(null)).toBe(true);
    expect(screenshotName('a/b/1733300000000-Story_1.png')).toBe('Story_1.png');
  });

  it('Zahl am Tab: offene Stücke mit erreichtem Posting-Datum', () => {
    const zeilen = [
      { zustand: 'offen', postingDatum: '2026-12-01' },
      { zustand: 'offen', postingDatum: '2026-12-30' },
      { zustand: 'offen', postingDatum: null },
      { zustand: 'eingereicht', postingDatum: '2026-11-01' },
    ];
    expect(insightsDran(zeilen, '2026-12-21')).toBe(1);
  });
});

describe('dashboardInsightsModell', () => {
  it('Abgabe als Text wie in Paper', () => {
    expect(abgabeText({ screenshots: [] })).toBeNull();
    expect(abgabeText({ screenshots: [{}, {}], am: '2026-12-04T09:00:00Z' })).toBe('2 Screenshots · 04.12.2026');
    expect(abgabeText({ link: 'https://x', screenshots: [{}], am: '2026-12-04T09:00:00Z' })).toBe('Link und 1 Screenshot · 04.12.2026');
    expect(abgabeText({ nurScreenshots: true, screenshots: [{}, {}, {}] })).toBe('3 Screenshots · nur Screenshots bei Stories');
  });

  it('Kopf, Größe, Link und Screenshot prüfen', () => {
    expect(kopfZeile({ label: 'Video 2', format: 'Instagram Reel' })).toBe('Video 2 · Instagram Reel');
    expect(kopfZeile({ label: 'Video 2', format: null })).toBe('Video 2');
    expect(groesseText(1258291)).toBe('1,2 MB');
    expect(groesseText(40000)).toBe('39 KB');
    expect(linkFehler('www.instagram.com/reel/x')).toMatch(/https/);
    expect(linkFehler('https://www.instagram.com/reel/x')).toBeNull();
    expect(screenshotFehler({ type: 'image/heic', size: 10 })).toMatch(/JPG oder PNG/);
    expect(screenshotFehler({ type: 'image/png', size: 10 })).toBeNull();
  });
});

describe('insightsRegeln (Netlify)', () => {
  it('Plattform aus Link, sonst Content-Format, sonst bisher, sonst Reel', () => {
    expect(regeln.plattformFuer({ link: 'https://www.tiktok.com/@a/video/123', contentFormat: ['Instagram Reel'] })).toBe('tiktok');
    expect(regeln.plattformFuer({ link: '', contentFormat: ['UGC', 'Instagram Story'] })).toBe('ig_story');
    expect(regeln.plattformFuer({ link: '', contentFormat: [], bisher: 'youtube' })).toBe('youtube');
    expect(regeln.plattformFuer({ link: '', contentFormat: null })).toBe('ig_reel');
  });

  it('Link nur mit https, bei Stories gar nicht', () => {
    expect(regeln.pruefeLink(' https://www.instagram.com/reel/x/ ', { nurBilder: false })).toBe('https://www.instagram.com/reel/x/');
    expect(regeln.pruefeLink('', { nurBilder: true })).toBe('');
    expect(() => regeln.pruefeLink('http://x', { nurBilder: false })).toThrow(/https/);
    expect(() => regeln.pruefeLink('https://x', { nurBilder: true })).toThrow(/Stories/);
  });

  it('Pfade nur im Ordner des Posts, höchstens sechs', () => {
    const ordner = 'kamp/post';
    const pfad = regeln.screenshotPfad({ kampagneId: 'kamp', postId: 'post', fileName: 'Insights Story ü.PNG', contentType: 'image/jpeg', jetztMs: 1733300000000 });
    expect(pfad).toBe('kamp/post/1733300000000-Insights_Story_u.jpg');
    expect(regeln.eigenePfade([pfad, pfad], ordner)).toEqual([pfad]);
    expect(() => regeln.eigenePfade(['kamp/anderer/1733300000000-a.jpg'], ordner)).toThrow();
    expect(() => regeln.eigenePfade(['kamp/post/../x/1733300000000-a.jpg'], ordner)).toThrow();
    const sieben = Array.from({ length: 7 }, (_, i) => `kamp/post/173330000000${i}-a.jpg`);
    expect(() => regeln.eigenePfade(sieben, ordner)).toThrow(/Höchstens 6/);
  });

  it('neue Screenshots: Werte aus Screenshots fallen weg, API-Werte bleiben', () => {
    const vorher = { metrics: { views: 10, likes: 3 }, confidence: { likes: 0.9 } };
    expect(regeln.ohneScreenshotWerte(vorher)).toEqual({ metrics: { views: 10 }, confidence: null });
  });
});

describe('CRM Erfassen: Herkunft Dashboard', () => {
  const p = { status: 'draft', dashboardAm: '2026-12-04T09:00:00Z', dashboardVon: 'Julia Lass', plattform: 'ig_reel' };

  it('Hinweis mit Datum und Name, nur bei Posts aus dem Dashboard', () => {
    expect(dashboardHinweis(p)).toContain('Entwurf aus dem Creator-Dashboard, eingereicht am 04.12.2026 von Julia Lass.');
    expect(dashboardHinweis({ ...p, status: 'confirmed' })).toContain('Aus dem Creator-Dashboard, eingereicht am 04.12.2026');
    expect(dashboardHinweis({ status: 'draft' })).toBe('');
  });

  it('Arbeitsliste nennt die Herkunft', () => {
    expect(eintragSub({ label: 'Video 2', titel: 'ASMR', creator: { name: 'Julia' } }, p)).toContain('aus dem Creator-Dashboard');
  });
});
