import { describe, it, expect } from 'vitest';
import {
  auswahlKey, keysFuerSkript, pdfAuswahlDateiname, pdfAuswahlGruppen, pdfItemsAusAuswahl, OHNE_CREATOR_LABEL
} from '../modules/skripte/skriptPdfAuswahl.js';

const MICHELLE = { id: 'c-m', vorname: 'Michelle', nachname: 'Berg', instagram: 'michelle.berg', profilbild_url: 'm.jpg' };
const ANNA = { id: 'c-a', vorname: 'Anna', nachname: 'Klein', instagram: 'anna.k', profilbild_url: 'a.jpg' };

function item(id, creators, extra = {}) {
  const erster = creators[0];
  return {
    id,
    titel: `Skript ${id}`,
    creators,
    creatorIds: creators.map((c) => c.id),
    creatorId: erster?.id || null,
    creator: erster ? { name: `${erster.vorname} ${erster.nachname}`, bildUrl: erster.profilbild_url, instagram: erster.instagram } : null,
    instagram: erster?.instagram || '',
    ...extra,
  };
}

describe('pdfAuswahlGruppen', () => {
  it('stellt ein geteiltes Skript in jede Creator-Gruppe, Creator A–Z, ohne Creator zuletzt', () => {
    const gruppen = pdfAuswahlGruppen([
      item('s1', [MICHELLE]),
      item('s2', [ANNA, MICHELLE]),
      item('s3', []),
    ]);
    expect(gruppen.map((g) => g.name)).toEqual(['Anna Klein', 'Michelle Berg', OHNE_CREATOR_LABEL]);
    expect(gruppen[0].skripte.map((s) => s.id)).toEqual(['s2']);
    expect(gruppen[1].skripte.map((s) => s.id)).toEqual(['s1', 's2']);
    expect(gruppen[2].skripte.map((s) => s.id)).toEqual(['s3']);
  });

  it('folgt der Tabellenreihenfolge, unbekannte Skripte danach', () => {
    const gruppen = pdfAuswahlGruppen([
      item('s1', [MICHELLE]), item('s2', [MICHELLE]), item('s3', [MICHELLE]),
    ], ['s3', 's1']);
    expect(gruppen[0].skripte.map((s) => s.id)).toEqual(['s3', 's1', 's2']);
  });

  it('gruppiert einen Creator, der nur als Name an der Videoidee hängt', () => {
    const gruppen = pdfAuswahlGruppen([
      { id: 's1', titel: 'A', creators: [], creatorIds: [], creator: { name: 'Lea Sommer' } },
    ]);
    expect(gruppen).toHaveLength(1);
    expect(gruppen[0]).toMatchObject({ name: 'Lea Sommer', creatorId: null });
  });
});

describe('pdfItemsAusAuswahl', () => {
  const sechs = [
    item('s1', [MICHELLE]), item('s2', [MICHELLE]), item('s3', [MICHELLE]),
    item('s4', [MICHELLE]), item('s5', [ANNA, MICHELLE]), item('s6', [MICHELLE]),
  ];

  it('nimmt nur die gewählten Skripte eines Creators', () => {
    const gruppen = pdfAuswahlGruppen(sechs);
    const michelle = gruppen.find((g) => g.creatorId === 'c-m');
    const gewaehlt = new Set([auswahlKey('s2', michelle.key), auswahlKey('s5', michelle.key)]);
    const items = pdfItemsAusAuswahl(gruppen, gewaehlt);
    expect(items.map((i) => i.id)).toEqual(['s2', 's5']);
  });

  it('zeigt bei einem geteilten Skript den Creator der Gruppe, nicht den ersten am Skript', () => {
    const gruppen = pdfAuswahlGruppen(sechs);
    const michelle = gruppen.find((g) => g.creatorId === 'c-m');
    const [pdfItem] = pdfItemsAusAuswahl(gruppen, new Set([auswahlKey('s5', michelle.key)]));
    expect(pdfItem.creator).toMatchObject({ name: 'Michelle Berg', instagram: 'michelle.berg' });
    expect(pdfItem.instagram).toBe('michelle.berg');
  });

  it('kann dasselbe Skript für zwei Creator aufnehmen, sortiert nach Creator', () => {
    const gruppen = pdfAuswahlGruppen(sechs);
    const items = pdfItemsAusAuswahl(gruppen, new Set(keysFuerSkript(gruppen, 's5')));
    expect(items.map((i) => [i.id, i.creator?.name])).toEqual([
      ['s5', 'Anna Klein'],
      ['s5', 'Michelle Berg'],
    ]);
  });

  it('übernimmt Skripte ohne Creator unverändert', () => {
    const ohne = item('s9', []);
    const gruppen = pdfAuswahlGruppen([ohne]);
    expect(pdfItemsAusAuswahl(gruppen, new Set([auswahlKey('s9', gruppen[0].key)]))).toEqual([ohne]);
  });
});

describe('pdfAuswahlDateiname', () => {
  const gruppen = pdfAuswahlGruppen([item('s1', [MICHELLE]), item('s2', [ANNA])]);
  const [anna, michelle] = gruppen;

  it('nennt den Creator, wenn nur einer gewählt ist', () => {
    const gewaehlt = new Set([auswahlKey('s1', michelle.key)]);
    expect(pdfAuswahlDateiname(gruppen, gewaehlt, 'Hybrid Juniper')).toBe('Skripte Hybrid Juniper – Michelle Berg.pdf');
  });

  it('nennt nur die Produktion bei mehreren Creatorn', () => {
    const gewaehlt = new Set([auswahlKey('s1', michelle.key), auswahlKey('s2', anna.key)]);
    expect(pdfAuswahlDateiname(gruppen, gewaehlt, 'Hybrid Juniper')).toBe('Skripte Hybrid Juniper.pdf');
  });
});
