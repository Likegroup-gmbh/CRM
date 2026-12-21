import { describe, expect, it } from 'vitest';
import { buildTree } from '../modules/video-browser/videoBrowserLogic.js';
import {
  anmerkungZiel,
  buildUebersicht,
  fassungVon,
  gesamtFortschritt,
  hauptDatei,
  zipEintraege,
  zipFremdZeilen
} from '../modules/video-browser/videoBrowserUebersichtModell.js';

const ameli = { id: 'c1', vorname: 'Ameli', nachname: 'Noubbigh' };
const asset = (o) => ({ ablage: 'sharepoint', file_path: `/x/${o.id}.mp4`, created_at: '2026-11-01T00:00:00Z', is_final: false, ...o });

const raw = () => ({
  kooperationen: [
    { id: 'k1', name: 'Koop A', created_at: '2026-01-01', creator: ameli },
    { id: 'k2', name: 'Koop B', created_at: '2026-01-02', creator: ameli },
    { id: 'k3', name: 'Koop C', created_at: '2026-01-03', creator: { id: 'c2', vorname: 'Dilara', nachname: 'Selek' } }
  ],
  videos: [
    { id: 'v1', kooperation_id: 'k1', position: 1, titel: 'Hook', created_at: '2026-01-01' },
    { id: 'v2', kooperation_id: 'k2', position: 1, titel: 'Story', created_at: '2026-01-01' },
    { id: 'v3', kooperation_id: 'k3', position: 1, titel: 'Unboxing', created_at: '2026-01-01' },
    { id: 'v4', kooperation_id: 'k3', position: 2, titel: 'Tutorial', created_at: '2026-01-02' }
  ],
  videoAssets: [
    asset({ id: 'a1', video_id: 'v1', version_number: 1 }),
    asset({ id: 'a2', video_id: 'v1', version_number: 2, created_at: '2026-11-02T00:00:00Z' }),
    asset({ id: 'f1', video_id: 'v2', is_final: true, variant_name: '9:16' }),
    asset({ id: 'f2', video_id: 'v2', is_final: true, variant_name: '4:5' })
  ],
  slotNotes: [
    { id: 'n1', video_id: 'v1', text: 'Erst', runde: 1, created_at: '2026-11-01T10:00:00Z' },
    { id: 'n2', video_id: 'v1', text: 'Hook kürzer', runde: 2, created_at: '2026-11-03T10:00:00Z', feedback_typ: 'kunde' }
  ]
});

const extras = () => new Map([
  ['v1', { id: 'v1', content_art: 'UGC', freigabe: false }],
  ['v2', { id: 'v2', content_art: 'Testimonial', freigabe: true }],
  ['v4', { id: 'v4', sharepoint_link: 'https://firma.sharepoint.com/x', sharepoint_item_id: 'it' }]
]);

const tree = () => buildTree(raw(), { team: true });

describe('Übersicht: Zeilen', () => {
  it('Fassung: Final mit Formaten, sonst jüngste Schleife, ohne Datei null', () => {
    const [k1, k2, k3] = tree().kooperationen;
    expect(fassungVon(k2.rows[0])).toMatchObject({ final: true, label: 'Final' });
    expect(fassungVon(k2.rows[0]).formate.length).toBeGreaterThan(0);
    expect(fassungVon(k1.rows[0])).toEqual({ final: false, version: 2, label: 'V2', formate: [] });
    expect(fassungVon(k3.rows[0])).toBeNull();
  });

  it('Hauptdatei ist das erste Final, sonst die Datei der jüngsten Schleife; Anmerkung zeigt auf ihre Runde', () => {
    const [k1, k2] = tree().kooperationen;
    expect(hauptDatei(k2.rows[0]).asset.id).toBe('f1');
    expect(hauptDatei(k1.rows[0]).asset.id).toBe('a2');
    const row = k1.rows[0];
    const ziel = anmerkungZiel(row, row.comments.at(-1));
    expect(row.folders.find(f => f.id === ziel.folderId).number).toBe(2);
  });

  it('gruppiert je Creator mit Fortschritt "gebucht · geliefert · freigegeben"', () => {
    const gruppen = buildUebersicht(tree(), extras());
    expect(gruppen.map(g => g.zeilen.map(z => z.id))).toEqual([['v1', 'v2'], ['v3', 'v4']]);
    expect(gruppen[0].fortschritt).toEqual({ gebucht: 2, geliefert: 2, freigegeben: 1 });
    // v4 ohne Datei, aber mit SharePoint-Link gilt als geliefert
    expect(gruppen[1].fortschritt).toEqual({ gebucht: 2, geliefert: 1, freigegeben: 0 });
    expect(gesamtFortschritt(gruppen)).toEqual({ gebucht: 4, geliefert: 3, freigegeben: 1 });

    const [v1, v2] = gruppen[0].zeilen;
    expect(v1).toMatchObject({ contentArt: 'UGC', freigabe: false, anmerkung: { text: 'Hook kürzer' } });
    expect(v2).toMatchObject({ contentArt: 'Testimonial', freigabe: true, anmerkung: null });
    const [v3, v4] = gruppen[1].zeilen;
    expect(v3.status).toMatchObject({ key: 'ausstehend' });
    expect(v4).toMatchObject({ status: { key: 'link' }, sharepointLink: 'https://firma.sharepoint.com/x', sharepointAufgeloest: true });
  });

  it('Suche: passender Creator mit allen Zeilen, sonst nur passende Zeilen; Fortschritt bleibt der ganze', () => {
    expect(buildUebersicht(tree(), extras(), { suche: 'Dilara' }).map(g => g.zeilen.length)).toEqual([2]);
    const g = buildUebersicht(tree(), extras(), { suche: 'Tutorial' });
    expect(g.map(x => x.zeilen.map(z => z.id))).toEqual([['v4']]);
    expect(g[0].fortschritt.gebucht).toBe(2);
    expect(buildUebersicht(tree(), extras(), { suche: 'gibtsnicht' })).toEqual([]);
  });
});

describe('Übersicht: ZIP', () => {
  it('alle Finals, sonst die jüngste Schleife; Videos nur mit Link holt der Server', () => {
    const gruppen = buildUebersicht(tree(), extras());
    const zeilen = gruppen.flatMap(g => g.zeilen);
    expect(zipEintraege(zeilen).map(e => e.item.asset.id).sort()).toEqual(['a2', 'f1', 'f2']);
    expect(zipFremdZeilen(zeilen).map(z => z.id)).toEqual(['v4']);
  });
});
