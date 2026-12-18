import { describe, expect, it } from 'vitest';
import {
  anzahlDran, istStory, lieferartVon, schleifeVon, sichtbareRueckmeldung, stueckAnsicht, stueckZustand,
} from '../../supabase/functions/creator-dashboard/videoAnsicht.ts';

const datei = (over = {}) => ({
  id: 'd1', art: 'video', videoId: 'v1', name: 'a.mp4', original: null, groesse: 10,
  am: '2026-12-10T10:00:00Z', sichtung: 'angenommen', version: 1, ...over,
});
const rm = (over = {}) => ({
  videoId: 'v1', art: 'rueckmeldung', text: 'Bitte heller', ueberarbeitung: false, am: '2026-12-11T10:00:00Z', ...over,
});
const video = (over = {}) => ({
  id: 'v1', position: 2, titel: null, thema: 'Küche', video_name: 'Video 2', content_format: ['UGC'],
  content_art: null, content_deadline: null, posting_datum: null, freigabe: false, ...over,
});

describe('anzahlDran', () => {
  it('zählt Stücke, bei denen der Creator dran ist, und Rohmaterial mit „Bitte ersetzen“', () => {
    const stuecke = ['offen', 'sichtung', 'neu', 'ueberarbeitung', 'kunde', 'freigegeben'].map((zustand) => ({ zustand }));
    const roh = [{ ersetzenGrund: 'Ton fehlt' }, { ersetzenGrund: null }, {}];
    expect(anzahlDran(stuecke, roh)).toBe(4);
    expect(anzahlDran([], [])).toBe(0);
  });
});

describe('stueckZustand', () => {
  it('ohne Datei ist das Stück offen', () => {
    expect(stueckZustand('fertig', false, [], [])).toBe('offen');
  });

  it('Freigabe schlägt alles', () => {
    expect(stueckZustand('fertig', true, [datei({ sichtung: 'in_sichtung' })], [])).toBe('freigegeben');
  });

  it('eine Datei in Sichtung macht das Stück „In Sichtung“, egal welche Spalte', () => {
    expect(stueckZustand('raw_cut', false, [datei({ art: 'still', sichtung: 'in_sichtung' })], [])).toBe('sichtung');
  });

  it('angenommene Hauptdatei: Beim Kunden, Raw Cut übernommen, Rohmaterial übernommen', () => {
    expect(stueckZustand('fertig', false, [datei()], [])).toBe('kunde');
    expect(stueckZustand('raw_cut', false, [datei({ art: 'rawcut' })], [])).toBe('rawcut_uebernommen');
    expect(stueckZustand('rohmaterial', false, [datei({ art: 'roh' })], [])).toBe('roh_uebernommen');
  });

  it('nur angenommene Bilder lassen das Stück offen', () => {
    expect(stueckZustand('fertig', false, [datei({ art: 'still' })], [])).toBe('offen');
  });

  it('zurück an Creator nach dem letzten Upload: Bitte neu hochladen', () => {
    const z = stueckZustand('fertig', false, [], [rm({ art: 'zurueck' })]);
    expect(z).toBe('neu');
  });

  it('ein neuer Upload nach dem Zurückgeben geht wieder in Sichtung', () => {
    const neu = datei({ sichtung: 'in_sichtung', am: '2026-12-12T10:00:00Z' });
    expect(stueckZustand('fertig', false, [neu], [rm({ art: 'zurueck' })])).toBe('sichtung');
  });

  it('Überarbeitung nach der angenommenen Datei: Überarbeitung angefragt', () => {
    expect(stueckZustand('fertig', false, [datei()], [rm({ ueberarbeitung: true })])).toBe('ueberarbeitung');
  });

  it('eine Rückmeldung ohne Überarbeitung ändert den Zustand nicht', () => {
    expect(stueckZustand('fertig', false, [datei()], [rm()])).toBe('kunde');
  });
});

describe('Feedbackschleifen', () => {
  it('Zurückgeben verbraucht keine Schleife, nur Überarbeitungen zählen', () => {
    expect(schleifeVon([rm({ art: 'zurueck' }), rm({ art: 'zurueck' })])).toBe(1);
    expect(schleifeVon([rm({ ueberarbeitung: true })])).toBe(2);
    expect(schleifeVon([1, 2, 3, 4].map(() => rm({ ueberarbeitung: true })))).toBe(3);
  });
});

describe('sichtbareRueckmeldung', () => {
  it('zeigt die neueste, solange danach nichts hochgeladen wurde', () => {
    const alt = rm({ text: 'alt', am: '2026-12-09T10:00:00Z' });
    expect(sichtbareRueckmeldung([datei()], [alt, rm()])?.text).toBe('Bitte heller');
    expect(sichtbareRueckmeldung([datei({ am: '2026-12-12T10:00:00Z' })], [rm()])).toBeNull();
  });
});

describe('stueckAnsicht', () => {
  it('Lieferart Rohmaterial hat keine Hauptspalte, Story-Formate keine Story-Spalte', () => {
    expect(stueckAnsicht('rohmaterial', video(), [], [], null).haupt).toBeNull();
    expect(stueckAnsicht('fertig', video({ content_format: ['Instagram Story'] }), [], [], null).stories).toBeNull();
    expect(stueckAnsicht('fertig', video(), [], [], null).stories).not.toBeNull();
  });

  it('Knopf und Upload-Recht folgen dem Zustand', () => {
    expect(stueckAnsicht('fertig', video(), [], [], null).haupt).toMatchObject({ knopf: 'auswaehlen', darfHochladen: true });
    const sichtung = stueckAnsicht('fertig', video(), [datei({ sichtung: 'in_sichtung' })], [], null);
    expect(sichtung.haupt.darfHochladen).toBe(false);
    expect(sichtung.bilder.darfHochladen).toBe(true);
    const nurBilder = stueckAnsicht('fertig', video(), [datei({ art: 'still', sichtung: 'in_sichtung' })], [], null);
    expect(nurBilder.zustand).toBe('sichtung');
    expect(nurBilder.haupt.darfHochladen).toBe(true);
    expect(stueckAnsicht('fertig', video({ freigabe: true }), [], [], null).bilder.darfHochladen).toBe(false);
    const ueb = stueckAnsicht('fertig', video(), [datei()], [rm({ ueberarbeitung: true })], null);
    expect(ueb.haupt.knopf).toBe('ueberarbeitung');
  });

  it('zeigt nur die Dateien der höchsten Schleife und den Originalnamen', () => {
    const a = stueckAnsicht('fertig', video(), [
      datei({ id: 'alt', version: 1 }),
      datei({ id: 'neu', version: 2, original: 'Mein Video.mov', am: '2026-12-12T10:00:00Z' }),
    ], [], null);
    expect(a.haupt.dateien.map((d) => d.id)).toEqual(['neu']);
    expect(a.haupt.dateien[0].name).toBe('Mein Video.mov');
  });

  it('Content-Abgabe fällt auf den Vertrag zurück, Format auf content_art', () => {
    const a = stueckAnsicht('fertig', video({ content_format: [], content_art: 'Partnership Ad' }), [], [], '2027-01-15');
    expect(a.contentAbgabe).toBe('2027-01-15');
    expect(a.format).toBe('Partnership Ad');
    expect(a.titel).toBe('Küche');
  });
});

describe('Hilfen', () => {
  it('lieferartVon: ohne Angabe fertig geschnitten', () => {
    expect(lieferartVon(null)).toBe('fertig');
    expect(lieferartVon('raw_cut')).toBe('raw_cut');
    expect(lieferartVon('rohmaterial')).toBe('rohmaterial');
  });

  it('istStory nur wenn alle Formate Story sind', () => {
    expect(istStory(video({ content_format: ['Instagram Story', 'TikTok Story'] }))).toBe(true);
    expect(istStory(video({ content_format: ['Instagram Story', 'Instagram Reel'] }))).toBe(false);
  });
});
