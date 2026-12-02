import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const MAX_ZEILEN = 400;
const ROOT = join(__dirname, '..', '..');

const ORDNER = [
  'src/modules/share',
  'src/modules/shares',
  'src/modules/briefing',
  'src/modules/auswertung',
  'src/modules/report-pdf',
  'src/core/animation',
  'supabase/functions/share-list',
  'supabase/functions/einladung',
  'supabase/functions/_shared',
  'netlify/functions/_shared/ablage',
  'netlify/functions/_shared/tiktok',
  'src/core/tiktok',
  'src/core/instagram',
  'netlify/functions/_shared/instagram-reels',
  'src/core/uploadJobs',
  'scripts/medienablage/altbestand',
  'src/modules/creator-anfrage',
  'src/creator-anfrage',
  'src/modules/navigation',
  'src/modules/kampagne/upload',
];

const DATEI_MUSTER = [
  { ordner: 'src/core', muster: /^calendarDates/i },
  { ordner: 'src/core/ablage', muster: /^ablageOrdnerLink/i },
  { ordner: 'src/modules/kooperation', muster: /^kooperationVideos(Tab|Laden)/i },
  { ordner: 'src/core/components', muster: /^(share|SegmentSwitch|CalendarGrid|calendarGrid)/i },
  { ordner: 'src/core/form/logic', muster: /^(FormSearchableSelect|searchableSelect)/i },
  { ordner: 'src/core/ui', muster: /^(verknuepfung|tableVerknuepfungen|drawerTabelle)/i },
  { ordner: 'src/modules/skripte', muster: /^(skriptPaket|LinkSkript|linkSkript)/i },
  { ordner: 'src/modules/kampagne', muster: /^(KampagneCalendar|kampagneCalendar|produktionFlow|kooperationFlowZiel|produktionTabDetail|detailWahlSwitch|skriptWahlSwitch|KampagneDetailKatalog|KampagneDetailSkripte|storysTab|StorysTabHandler|VideoUploadDrawer|VideoTabHandler|videoTab(Queue|Render|Existing)|BilderTabHandler|bilderTab|CustomUploadTabHandler|customUploadBestand|workflowChromeGeruest|workflowListeGeruest|konzeptAnsicht)/i },
  { ordner: 'src/modules/kooperation', muster: /^kooperationVideoDetail/i },
  { ordner: 'src/modules/produkt', muster: /^(produktFormEinbettung|produktListAktionen|ProduktHinzufuegen|produktLinkVorschau|produktAuslesenServer)/i },
  { ordner: 'src/modules/kampagne', muster: /^(videoTableProdukt|LinkVideoidee|linkVideoidee|videoTableKonzeptAktionen)/ },
  { ordner: 'netlify/functions', muster: /^(produkt-link-vorschau|site-extract-background)/ },
  { ordner: 'netlify/functions/_shared', muster: /^(produkt-vorschau|produkt-auslesen-anwenden)/ },
  { ordner: 'src/modules/persona', muster: /^(personaFormEinbettung|personaListAktionen)/i },
  { ordner: 'src/core/doc', muster: /^docEinbettung/i },
  { ordner: 'src/core/media', muster: /^(videoCodec|exportHinweis)/ },
  { ordner: 'src/modules/video-browser', muster: /^(videoBrowserKalender|videoBrowserView|videoBrowserVollansicht|videoBrowserVerknuepfungen|videoBrowserAdapterWrite|videoBrowserHost|videoBrowserDetailEvents|videoBrowserShowcase|videoBrowserRenderShowcase|videoBrowserSuche|videoBrowserKommentarAutoren)/i },
  { ordner: 'src/modules/admin', muster: /^(PdfVorlagen|medienablage|TikTokApi|tiktokApi|InstagramCpm|instagramCpm)/i },
  { ordner: 'netlify/functions', muster: /^(tiktok-|instagram-reels-|instagram-bild)/i },
  { ordner: 'src/modules/creator', muster: /^(CreatorListForm|creatorTiktokPrefill|creatorProfilLaden|creatorInstagramPrefill)/ },
  { ordner: 'src/modules/creator-auswahl', muster: /^(sourcingProfil|sourcingSpalten|CastingDetail(ProfilAbruf|QuickAdd|RowActions|Events|Bulk|Freigabe|ZeilenStatus)|CreatorAuswahlDetail|castingDetailDrawer|castingEngagement|castingPlattformZellen|castingPreisZellen|castingItem|castingTableRender|castingRealtime|castingFreigabe)/ },
  { ordner: 'src/__tests__', muster: /^(share|guest|einladung|skriptPaket|accountReturn|zugang|dateigroesse|briefing|auswertung|calendar|videoBrowserKalender|videoBrowserShowcase|videoBrowserVollansicht|videoBrowserVerknuepfungen|videoBrowserSuche|searchableSelect|verknuepfung|tableVerknuepfungen|ablageOrdnerLink|tabSlider|viewToggleSlider|produktionFlow|docEinbettung|skriptImFlow|reportPdf|VerifyAuthStaffCache|AblageCascade|AblageSpalte|CustomUploadJob|MediaSrc|RohmaterialService|VideoRohmaterialRenderer|VertragPdfUpload|medienablage|altbestandUmzug|TikTok|sourcingZelleKit|CastingPlattformzeilen|creatorTiktokPrefill|creatorInstagramPrefill|CreatorAnlegen|InstagramCpm|InstagramReels|SourcingPreisZelle|SourcingViewsPreisZelle|SourcingHiddenColumnsMigration|CastingFreigabe|CreatorAnfrage|WorkflowChromeGeruest|ProduktHinzufuegen|LinkVideoidee|LinkSkript|ProduktLinkVorschau|ProduktAuslesenServer|VideoUploadDrawer|VideoCodec|exportHinweis)/i },
  { ordner: 'netlify/functions/_shared', muster: /^(instagram-cpm-|creator-anfrage-)/ },
  { ordner: 'netlify/functions', muster: /^creator-anfrage-/ },
  { ordner: 'src/bewerbung', muster: /^briefingPdf/ },
  { ordner: 'scripts/medienablage', muster: /^altbestand-/ },
];

function dateienIn(ordner) {
  const abs = join(ROOT, ordner);
  return readdirSync(abs).flatMap((name) => {
    const pfad = join(abs, name);
    return statSync(pfad).isDirectory() ? dateienIn(relative(ROOT, pfad)) : [pfad];
  });
}

function ueberwachteDateien() {
  const ausOrdnern = ORDNER.flatMap(dateienIn);
  const ausMustern = DATEI_MUSTER.flatMap(({ ordner, muster }) => (
    readdirSync(join(ROOT, ordner))
      .filter((name) => muster.test(name))
      .map((name) => join(ROOT, ordner, name))
  ));
  return [...new Set([...ausOrdnern, ...ausMustern])].filter((pfad) => /\.(m?js|ts)$/.test(pfad));
}

function zeilen(pfad) {
  const text = readFileSync(pfad, 'utf8');
  return text.endsWith('\n') ? text.split('\n').length - 1 : text.split('\n').length;
}

describe('Dateigröße', () => {
  it(`hält jede überwachte Datei bei höchstens ${MAX_ZEILEN} Zeilen`, () => {
    const zuGross = ueberwachteDateien()
      .map((pfad) => ({ datei: relative(ROOT, pfad), zeilen: zeilen(pfad) }))
      .filter((f) => f.zeilen > MAX_ZEILEN);
    expect(zuGross).toEqual([]);
  });
});
