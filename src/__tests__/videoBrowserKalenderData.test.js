import { describe, it, expect } from 'vitest';
import {
  filterListe,
  instagramProfilUrl,
  mitPostingDatum,
  videoEintraege
} from '../modules/video-browser/videoBrowserKalenderData.js';

const koop = (id, { produktion = 'p1', linie = 'l1', linieName = 'Herbst', vorname = 'Lea', nachname = 'Berg' } = {}) => ({
  id,
  name: `Koop ${id}`,
  produktion_id: produktion,
  briefing_id: linie,
  kampagne_id: 'k1',
  creator: { vorname, nachname },
  linie: linie ? { id: linie, aktivierung_name: linieName } : null
});

const video = (id, k, { position = 1, posting = null, titel = '', thema = '', created = '2026-10-01' } = {}) => ({
  id, kooperation_id: k.id, position, titel, thema, video_name: '', posting_datum: posting, created_at: created, kooperation: k
});

const lea = koop('ka');
const max = koop('kb', { linie: 'l2', linieName: 'Winter', vorname: 'Max', nachname: 'Adler' });
const alt = koop('kc', { linie: null, vorname: 'Zoe', nachname: '' });
const fremd = koop('kd', { produktion: 'p2', vorname: 'Anna', nachname: 'Fremd' });

const ROWS = [
  video('v1', lea, { position: 1, posting: '2026-11-20', titel: 'Herbst-Look' }),
  video('v2', lea, { position: 2 }),
  video('v3', max, { position: 1, posting: '2026-11-18' }),
  video('v4', max, { position: 2, thema: 'Unboxing' }),
  video('v5', alt, { position: null, posting: '2026-11-18T00:00:00' }),
  video('v6', fremd, { position: 1 })
];

const ids = (list) => list.map(e => e.id).sort();

describe('Instagram-Profil', () => {
  it('baut die URL aus dem Handle und übernimmt nur https auf instagram.com', () => {
    expect(instagramProfilUrl('lea.roth')).toBe('https://www.instagram.com/lea.roth/');
    expect(instagramProfilUrl('@lea.roth')).toBe('https://www.instagram.com/lea.roth/');
    expect(instagramProfilUrl('https://instagram.com/lea.roth/')).toBe('https://instagram.com/lea.roth/');
    expect(instagramProfilUrl('https://www.instagram.com/lea.roth/?hl=de')).toBe('https://www.instagram.com/lea.roth/?hl=de');
    expect(instagramProfilUrl('')).toBe('');
    expect(instagramProfilUrl('javascript:alert(1)')).toBe('');
    expect(instagramProfilUrl('http://instagram.com/lea')).toBe('');
    expect(instagramProfilUrl('https://evil.test/lea')).toBe('');
    expect(instagramProfilUrl('instagram.com/lea')).toBe('');
  });
});

describe('Kalender: Einträge im Umfang', () => {
  it('zeigt bei Gesamte Kampagne alle Produktionen', () => {
    expect(ids(videoEintraege(ROWS, { umfang: 'kampagne', produktionId: 'p1', linieId: 'l1' })))
      .toEqual(['v1', 'v2', 'v3', 'v4', 'v5', 'v6']);
  });

  it('grenzt auf die Produktion ein, wenn keine Linie gewählt ist', () => {
    expect(ids(videoEintraege(ROWS, { umfang: 'auswahl', produktionId: 'p1', linieId: null })))
      .toEqual(['v1', 'v2', 'v3', 'v4', 'v5']);
  });

  it('nimmt bei einer Linie auch Kooperationen ohne Linie mit', () => {
    expect(ids(videoEintraege(ROWS, { umfang: 'auswahl', produktionId: 'p1', linieId: 'l1' })))
      .toEqual(['v1', 'v2', 'v5']);
  });

  it('nennt Creator, Video-Nummer, Titel und Posting-Datum', () => {
    const alle = videoEintraege(ROWS);
    expect(alle.find(e => e.id === 'v1')).toMatchObject({
      creator: 'Lea Berg', label: 'Video 1', titel: 'Herbst-Look', postingDatum: '2026-11-20', produktionId: 'p1'
    });
    expect(alle.find(e => e.id === 'v4')).toMatchObject({ creator: 'Max Adler', label: 'Video 2', titel: 'Unboxing', postingDatum: null });
    // Ohne Position zählt der Rang in der Kooperation, ohne Nachnamen nur der Vorname
    expect(alle.find(e => e.id === 'v5')).toMatchObject({ creator: 'Zoe', label: 'Video 1', postingDatum: '2026-11-18' });
  });

  it('sucht in Creator, Titel, Thema und Linie', () => {
    const alle = videoEintraege(ROWS);
    expect(ids(filterListe(alle, 'unbox'))).toEqual(['v4']);
    expect(ids(filterListe(alle, '  ADLER '))).toEqual(['v3', 'v4']);
    expect(ids(filterListe(alle, 'winter'))).toEqual(['v3', 'v4']);
    expect(filterListe(alle, '')).toHaveLength(6);
    expect(filterListe(alle, 'gibtsnicht')).toEqual([]);
  });

  it('hängt die Profil-URL an den Eintrag, der sichtbare Name bleibt der Name', () => {
    const rows = ROWS.map(r => (r.id === 'v1'
      ? { ...r, kooperation: { ...r.kooperation, creator: { ...r.kooperation.creator, instagram: '@lea.berg' } } }
      : r));
    const lea = videoEintraege(rows).find(e => e.id === 'v1');
    expect(lea.creator).toBe('Lea Berg');
    expect(lea.instagramUrl).toBe('https://www.instagram.com/lea.berg/');
    expect(lea.suche).not.toContain('instagram');
    expect(videoEintraege(ROWS).find(e => e.id === 'v4').instagramUrl).toBe('');
  });

  it('setzt und entfernt das Posting-Datum eines Videos, ohne die anderen anzufassen', () => {
    const gesetzt = mitPostingDatum(ROWS, 'v2', '2026-11-25');
    expect(gesetzt.find(r => r.id === 'v2').posting_datum).toBe('2026-11-25');
    expect(gesetzt.find(r => r.id === 'v1')).toBe(ROWS[0]);
    expect(mitPostingDatum(gesetzt, 'v2', null).find(r => r.id === 'v2').posting_datum).toBeNull();
  });
});
