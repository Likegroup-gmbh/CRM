import { describe, it, expect } from 'vitest';
import {
  setup, spaltenAsset, inhaltFuer, dateienIn, einmalScheitern, dropboxLink, K1, V1, id,
} from './altbestandUmzugTestKit.js';

// Altbestand-Umzug: Abbruch und Wiederaufnahme ohne doppelte Datei, Wettlauf mit dem Abgleich,
// von SharePoint geaenderte Groessen, tote Links, Medien und Dokumente.

const spaltenOrdner = (t) => t.db.ablage_ordner.find((o) => o.art === 'spalte').item_id;

describe('Altbestand-Umzug: Wiederaufnahme und Fehler', () => {
  it('Abbruch nach Commit (Zeile nicht geschrieben): naechster Lauf uebernimmt die Datei', async () => {
    const a = spaltenAsset(1);
    const t = setup({ assets: [a], dateien: inhaltFuer(a) });
    einmalScheitern(t.supabase, 'custom_column_assets', 'update');
    expect((await t.lauf()).ergebnisse[0].r).toEqual({ status: 'fehler', grund: 'Netz weg' });
    expect(t.db.custom_column_assets[0].ablage).toBe('dropbox');

    const { ergebnisse } = await t.lauf();
    expect(ergebnisse[0].r).toMatchObject({ status: 'fertig', wiederaufnahme: true });
    expect(t.sp.calls.filter(([op]) => op === 'uploadSession')).toHaveLength(1);
    expect(dateienIn(t.sp, spaltenOrdner(t))).toHaveLength(1);
    expect(t.db.custom_column_assets[0]).toMatchObject({ ablage: 'sharepoint', item_id: dateienIn(t.sp, spaltenOrdner(t))[0].id });
  });

  it('Abbruch direkt nach Commit (Item nicht gemerkt): Wiedererkennung ueber den Namen', async () => {
    const a = spaltenAsset(2);
    const t = setup({ assets: [a], dateien: inhaltFuer(a) });
    einmalScheitern(t.supabase, 'ablage_upload', 'update');
    expect((await t.lauf()).ergebnisse[0].r.status).toBe('fehler');
    expect(t.db.ablage_upload[0].item_id).toBeUndefined();

    const { ergebnisse } = await t.lauf();
    expect(ergebnisse[0].r).toMatchObject({ status: 'fertig', wiederaufnahme: true });
    expect(dateienIn(t.sp, spaltenOrdner(t))).toHaveLength(1);
  });

  it('Abgleich war schneller und hat eine eigene Zeile angelegt: seine Zeile weicht, die Bestandszeile bleibt', async () => {
    const a = spaltenAsset(3);
    const t = setup({ assets: [a], dateien: inhaltFuer(a) });
    const abschliessen = t.sp.sessionAbschliessen;
    t.sp.sessionAbschliessen = async (url) => {
      const item = await abschliessen(url);
      t.db.custom_column_assets.push({ id: id(500), custom_column_id: a.custom_column_id, entity_id: K1, ablage: 'sharepoint', drive_id: 'd1', item_id: item.id });
      return item;
    };
    const { ergebnisse } = await t.lauf();
    expect(ergebnisse[0].r.status).toBe('fertig');
    expect(t.db.custom_column_assets).toHaveLength(1);
    expect(t.db.custom_column_assets[0]).toMatchObject({ id: a.id, ablage: 'sharepoint', uploaded_by: a.uploaded_by });
  });

  // SharePoint schreibt Metadaten in Office- und JPEG-Dateien, die gespeicherte Groesse weicht ab
  const groesseAendern = (t) => {
    const abschliessen = t.sp.sessionAbschliessen;
    t.sp.sessionAbschliessen = async (url) => {
      const item = await abschliessen(url);
      t.sp.items.get(item.id).size = 19;
      return { ...item, size: 19 };
    };
  };

  it('SharePoint aendert die Groesse beim Speichern: kein Fehler, nichts geloescht', async () => {
    const a = spaltenAsset(4, { datei: 'IMG_7489.JPG' });
    const t = setup({ assets: [a], dateien: inhaltFuer(a) });
    groesseAendern(t);
    const { ergebnisse } = await t.lauf();
    expect(ergebnisse[0].r.status).toBe('fertig');
    expect(t.sp.calls.some(([op]) => op === 'loeschen')).toBe(false);
    expect(t.db.custom_column_assets[0].ablage).toBe('sharepoint');
  });

  it('Abbruch direkt nach Commit bei geaenderter Groesse: Wiedererkennung ueber den Namen', async () => {
    const a = spaltenAsset(4, { datei: 'Briefing.docx' });
    const t = setup({ assets: [a], dateien: inhaltFuer(a) });
    groesseAendern(t);
    einmalScheitern(t.supabase, 'ablage_upload', 'update');
    expect((await t.lauf()).ergebnisse[0].r.status).toBe('fehler');

    const { ergebnisse } = await t.lauf();
    expect(ergebnisse[0].r).toMatchObject({ status: 'fertig', wiederaufnahme: true });
    expect(dateienIn(t.sp, spaltenOrdner(t))).toHaveLength(1);
  });

  it('toter Dropbox-Link: Fehler im Bericht, keine Session', async () => {
    const t = setup({ assets: [spaltenAsset(5)] });
    const { ergebnisse } = await t.lauf();
    expect(ergebnisse[0].r).toEqual({ status: 'fehler', grund: 'dropbox_fehlt' });
    expect(t.sp.calls.filter(([op]) => op === 'uploadSession')).toHaveLength(0);
  });

  it('toter Dropbox-Link, Datei per API eindeutig gefunden: von dort geladen, Pfad im Bericht', async () => {
    const inhalt = Buffer.from('signiert-123');
    const gesucht = [];
    const dropboxSuche = {
      finden: async (name) => (gesucht.push(name), name === 'Fragebogen.pdf' ? { pfad: '/kunde/vertraege/fragebogen.pdf', groesse: inhalt.length } : null),
      lesen: async (pfad, von, bis) => inhalt.subarray(von, bis + 1),
    };
    const t = setup({ assets: [spaltenAsset(5), spaltenAsset(6, { datei: 'Anderes.pdf' })] });
    const { ergebnisse } = await t.lauf({ dropboxSuche });
    expect(gesucht).toEqual(['Fragebogen.pdf', 'Anderes.pdf']);
    expect(ergebnisse[0].r).toMatchObject({ status: 'fertig', dropbox_ersatz: '/kunde/vertraege/fragebogen.pdf' });
    expect(t.sp.items.get(ergebnisse[0].r.item_id).inhalt.toString()).toBe('signiert-123');
    expect(ergebnisse[1].r).toEqual({ status: 'fehler', grund: 'dropbox_fehlt' });
  });

  it('Bild ohne Video: in die Feedbackschleife des ersten Videos, Zeile haengt danach am Video', async () => {
    const bild = {
      id: id(200), kooperation_id: K1, video_id: null, version_number: 1, is_final: false, ablage: 'dropbox',
      file_name: 'bild.jpg', file_url: dropboxLink('b/bild.jpg'),
    };
    const t = setup({ tabellen: { kooperation_bilder_asset: [bild] }, dateien: { '/scl/fi/b/bild.jpg': Buffer.from('jpg') } });
    const { ergebnisse } = await t.lauf({ typen: ['still'] });
    expect(ergebnisse[0].r.pfad).toBe('/Firma/Medien/Sommer/Lisa/Videos/Video_1_Unboxing/Feedbackschleife_1/bild.jpg');
    expect(t.db.kooperation_bilder_asset[0]).toMatchObject({ ablage: 'sharepoint', video_id: V1 });
  });

  it('Vertrag aus Supabase-Storage: Dokument-Ordner, Dateisatz der Zeile umgestellt', async () => {
    const vertrag = { id: id(300), name: 'V', kunde_unternehmen_id: id(3), kampagne_id: id(2), datei_ablage: 'dropbox', datei_path: 'vertraege/v.pdf', datei_url: null };
    const t = setup({
      tabellen: {
        vertraege: [vertrag],
        kampagne: [{ id: id(2), kampagnenname: 'Auftrag', eigener_name: 'Sommer', unternehmen_id: id(3), marke_id: null }],
        unternehmen: [{ id: id(3), firmenname: 'Firma', ist_test: false }],
      },
    });
    t.supabase.storage = {
      from: (bucket) => ({
        download: async (pfad) => (bucket === 'vertraege' && pfad === 'vertraege/v.pdf'
          ? { data: { arrayBuffer: async () => Buffer.from('%PDF-1') }, error: null }
          : { data: null, error: { message: 'Object not found' } }),
      }),
    };
    const { ergebnisse } = await t.lauf({ typen: ['vertrag'] });
    expect(ergebnisse[0].r).toMatchObject({ status: 'fertig', pfad: '/Firma/Verträge/Sommer/v.pdf' });
    expect(t.db.vertraege[0]).toMatchObject({ datei_ablage: 'sharepoint', datei_drive_id: 'd1', datei_path: '/Firma/Verträge/Sommer/v.pdf' });
  });
});
