import { describe, it, expect } from 'vitest';
import {
  setup, spaltenAsset, inhaltFuer, dateienIn, dropboxLink, K1, V1, SV, SX, K_WEG, UPLOADER, id,
} from './altbestandUmzugTestKit.js';

// Altbestand-Umzug (ADR 0085): Spalten-Dateien aus Dropbox landen in <Kooperation>/<Spaltenname>/
// wie neue Uploads, die Bestandszeile zeigt danach auf die SharePoint-Datei.

describe('Altbestand-Umzug: Upload-Spalten', () => {
  it('Spalte auf Kooperationsebene: Ordner mit dem Spaltennamen, Zeile umgestellt, Zelle zeigt den Ordner', async () => {
    const a = spaltenAsset(1);
    const t = setup({ assets: [a], dateien: inhaltFuer(a) });
    const { ergebnisse } = await t.lauf();

    expect(ergebnisse[0].r).toMatchObject({ status: 'fertig', pfad: '/Firma/Medien/Sommer/Lisa/Fragebogen/Fragebogen.pdf', bytes: 10 });
    const row = t.db.custom_column_assets[0];
    expect(row).toMatchObject({
      id: a.id, ablage: 'sharepoint', drive_id: 'd1', file_name: 'Fragebogen.pdf', file_size: 10,
      file_path: '/Firma/Medien/Sommer/Lisa/Fragebogen/Fragebogen.pdf', kooperation_id: K1, uploaded_by: UPLOADER, created_at: a.created_at,
    });
    expect(t.sp.items.get(row.item_id).inhalt.toString()).toBe('0123456789');

    const ordner = t.db.ablage_ordner.find((o) => o.art === 'spalte');
    expect(ordner).toMatchObject({ name: 'Fragebogen', custom_column_id: a.custom_column_id, kooperation_id: K1 });
    expect(t.db.custom_column_values[0]).toMatchObject({ custom_column_id: a.custom_column_id, entity_id: K1, value: t.sp.url(ordner.item_id) });

    // Unsichtbar bis zum Commit, Vorlauf fuer den Abgleich steht vorher und ist danach abgeschlossen
    expect(t.sp.calls.find(([op]) => op === 'uploadSession')[3]).toEqual({ conflict: 'rename', deferCommit: true });
    expect(t.db.ablage_upload[0]).toMatchObject({
      typ: 'spalte', item_id: row.item_id, kontext: { custom_column_id: a.custom_column_id, entity_id: K1, altbestand: { tabelle: 'custom_column_assets', id: a.id } },
    });
    expect(t.db.ablage_upload[0].abgeschlossen_at).toBeTruthy();
    expect(t.dropbox.calls.every(([url]) => url.includes('dl=1'))).toBe(true);
  });

  it('Spalte auf Videoebene: Unterordner je Video unter dem Spaltenordner', async () => {
    const a = spaltenAsset(2, { spalte: SV, entity: V1, datei: 'Untertitel.srt' });
    const t = setup({ assets: [a], dateien: inhaltFuer(a) });
    const { ergebnisse } = await t.lauf();
    expect(ergebnisse[0].r.pfad).toBe('/Firma/Medien/Sommer/Lisa/Untertitel/Video_1_Unboxing/Untertitel.srt');
    expect(t.db.custom_column_assets[0]).toMatchObject({ ablage: 'sharepoint', entity_id: V1, kooperation_id: K1 });
  });

  it('parallel: mehrere Dateien in denselben neuen Ordner legen ihn nur einmal an', async () => {
    const assets = [1, 2, 3].map((n) => spaltenAsset(n, { datei: `Fragebogen_${n}.pdf` }));
    const t = setup({ assets, dateien: Object.assign({}, ...assets.map((a) => inhaltFuer(a))) });
    const { ergebnisse } = await t.lauf({ parallel: 3 });
    expect(ergebnisse.map((x) => x.r.status)).toEqual(['fertig', 'fertig', 'fertig']);
    const spaltenOrdner = t.db.ablage_ordner.filter((o) => o.art === 'spalte');
    expect(spaltenOrdner).toHaveLength(1);
    expect(dateienIn(t.sp, spaltenOrdner[0].item_id)).toHaveLength(3);
  });

  it('Waisen bleiben Link: fremde Kampagne, geloeschte Kooperation, geloeschtes Video', async () => {
    const assets = [
      spaltenAsset(3, { spalte: SX }),
      spaltenAsset(4, { entity: K_WEG }),
      spaltenAsset(5, { spalte: SV, entity: id(77) }),
    ];
    const t = setup({ assets, dateien: Object.assign({}, ...assets.map((a) => inhaltFuer(a))) });
    const { ergebnisse } = await t.lauf();
    expect(ergebnisse.map((x) => x.r)).toEqual([
      { status: 'uebersprungen', grund: 'andere_kampagne' },
      { status: 'uebersprungen', grund: 'kooperation_fehlt' },
      { status: 'uebersprungen', grund: 'video_fehlt' },
    ]);
    expect(t.db.custom_column_assets.every((r) => r.ablage === 'dropbox')).toBe(true);
    expect(t.sp.calls.filter(([op]) => op === 'uploadSession')).toHaveLength(0);
    expect(t.dropbox.calls).toHaveLength(0);
  });

  it('Trockenlauf: nennt das Ziel, legt weder Ordner noch Dateien an', async () => {
    const a = spaltenAsset(6);
    const t = setup({ assets: [a], dateien: inhaltFuer(a) });
    const { ergebnisse } = await t.lauf({ trocken: true, links: true });
    expect(ergebnisse[0].r).toEqual({ status: 'geplant', ziel: 'Sommer/Lisa/Fragebogen', groesse: 10 });
    expect(t.db.ablage_ordner).toHaveLength(0);
    expect(t.sp.calls).toHaveLength(0);
    expect(t.db.custom_column_assets[0].ablage).toBe('dropbox');
  });

  it('Zelle: eigener Wert bleibt, alter Dropbox-Link wird ersetzt', async () => {
    const a = spaltenAsset(7);
    const b = spaltenAsset(8, { spalte: SV, entity: V1 });
    const t = setup({
      assets: [a, b],
      dateien: { ...inhaltFuer(a), ...inhaltFuer(b) },
      tabellen: {
        custom_column_values: [
          { custom_column_id: a.custom_column_id, entity_id: K1, value: 'siehe Mail' },
          { custom_column_id: SV, entity_id: V1, value: dropboxLink('ordner') },
        ],
      },
    });
    await t.lauf();
    expect(t.db.custom_column_values[0].value).toBe('siehe Mail');
    expect(t.db.custom_column_values[1].value).toMatch(/^https:\/\/sp\.test\/.*Untertitel\/Video_1_Unboxing$/);
  });

  it('--limit, --id und --spalte schraenken die Auswahl ein; umgestellte Zeilen kommen nicht wieder', async () => {
    const assets = [spaltenAsset(9), spaltenAsset(10, { datei: 'Zwei.pdf' }), spaltenAsset(11, { spalte: SV, entity: V1 })];
    const t = setup({ assets, dateien: Object.assign({}, ...assets.map((a) => inhaltFuer(a))) });
    expect((await t.lauf({ ids: [assets[1].id] })).ergebnisse.map((x) => x.e.row.id)).toEqual([assets[1].id]);
    expect((await t.lauf({ spalte: SV })).ergebnisse.map((x) => x.e.row.id)).toEqual([assets[2].id]);
    const rest = await t.lauf({ limit: 5 });
    expect(rest).toMatchObject({ offen: 1, bearbeitet: 1 });
    expect(dateienIn(t.sp, t.db.ablage_ordner.find((o) => o.art === 'spalte').item_id).map((i) => i.name).sort()).toEqual(['Fragebogen.pdf', 'Zwei.pdf']);
    expect((await t.lauf()).offen).toBe(0);
  });
});
