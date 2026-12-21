// _shared/dashboard/insightsRegeln.js
// Regeln für Insights aus dem Creator-Dashboard (PRD 3.6), rein: Plattform des Posts, erlaubte
// Screenshots und ihre Pfade unter {kampagne_id}/{post_id}/ (ADR 0078), Prüfung des Links.

const { AblageFehler } = require('../ablage/http');

const BUCKET = 'post-screenshots';
const MAX_SCREENSHOTS = 6;
const MAX_BYTES = 10 * 1024 * 1024;
const MAX_LINK = 500;
const ENDUNG = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };
const FORMAT_PLATTFORM = {
  'Instagram Reel': 'ig_reel',
  'Instagram Story': 'ig_story',
  TikTok: 'tiktok',
  'YouTube Long': 'youtube',
  'YouTube Short': 'youtube',
};

/** Spiegelt plattformAusLink in src/modules/auswertung/auswertungKonfig.js für ein Video. */
function plattformAusLink(url) {
  const text = String(url || '').toLowerCase();
  if (text.includes('tiktok.com')) return 'tiktok';
  if (text.includes('youtube.com') || text.includes('youtu.be')) return 'youtube';
  if (!text.includes('instagram.com')) return null;
  if (text.includes('/stories/')) return 'ig_story';
  return 'ig_reel';
}

const plattformFormate = (cf) => (cf || []).filter((f) => FORMAT_PLATTFORM[f]);

/** Wie nurScreenshots in supabase/functions/creator-dashboard/insightsAnsicht.ts. */
function nurScreenshots(cf) {
  const formate = plattformFormate(cf);
  return formate.length > 0 && formate.every((f) => f === 'Instagram Story');
}

/** Aus dem Link, sonst aus dem Content-Format, sonst wie bisher, sonst Instagram Reel. */
function plattformFuer({ link, contentFormat, bisher }) {
  return plattformAusLink(link) || FORMAT_PLATTFORM[plattformFormate(contentFormat)[0]] || bisher || 'ig_reel';
}

function pruefeLink(link, { nurBilder }) {
  const text = String(link || '').trim();
  if (!text) return '';
  if (nurBilder) throw new AblageFehler(400, 'Bei Stories zählen nur Screenshots.', 'nur_screenshots');
  if (text.length > MAX_LINK || !/^https:\/\/\S+$/i.test(text)) {
    throw new AblageFehler(400, 'Der Link muss mit https:// beginnen.', 'link');
  }
  return text;
}

function pruefeBild({ fileName, fileSize, contentType }) {
  if (!ENDUNG[contentType]) throw new AblageFehler(400, 'Bitte lade Screenshots als JPG oder PNG hoch.', 'bad_type');
  if (!(Number(fileSize) > 0) || Number(fileSize) > MAX_BYTES) {
    throw new AblageFehler(413, 'Der Screenshot ist zu groß (max. 10 MB).', 'too_large');
  }
  return String(fileName || 'screenshot');
}

/** Zeitstempel vorn hält die Reihenfolge; der Rest ist der lesbare Dateiname. */
function screenshotPfad({ kampagneId, postId, fileName, contentType, jetztMs }) {
  const basis = String(fileName).replace(/\.[^.]+$/, '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w-]+/g, '_').slice(0, 60) || 'screenshot';
  return `${kampagneId}/${postId}/${jetztMs}-${basis}.${ENDUNG[contentType]}`;
}

const ordnerVon = (kampagneId, postId) => `${kampagneId}/${postId}`;

/** Nur Pfade im Ordner dieses Posts; die Service Role umgeht die Storage-RLS. */
function eigenePfade(pfade, ordner) {
  const muster = new RegExp(`^${ordner.replace(/[-/]/g, '\\$&')}/\\d{10,}-[\\w-]+\\.(jpg|png|webp|gif)$`);
  const liste = [...new Set((Array.isArray(pfade) ? pfade : []).map(String))];
  if (liste.some((p) => !muster.test(p))) throw new AblageFehler(400, 'Screenshot nicht gefunden', 'pfad');
  if (liste.length > MAX_SCREENSHOTS) {
    throw new AblageFehler(400, `Höchstens ${MAX_SCREENSHOTS} Screenshots je Content-Stück.`, 'zu_viele');
  }
  return liste;
}

const gleicheListe = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

/** Werte aus Screenshots (sie haben eine Konfidenz) fallen weg, wenn sich die Screenshots ändern. */
function ohneScreenshotWerte(post) {
  const metrics = { ...(post?.metrics || {}) };
  Object.keys(post?.confidence || {}).forEach((k) => { delete metrics[k]; });
  return { metrics, confidence: null };
}

module.exports = {
  BUCKET, MAX_SCREENSHOTS, plattformFuer, nurScreenshots, pruefeLink, pruefeBild, screenshotPfad, ordnerVon,
  eigenePfade, gleicheListe, ohneScreenshotWerte,
};
