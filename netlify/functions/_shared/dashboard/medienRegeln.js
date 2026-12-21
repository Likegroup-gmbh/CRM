// _shared/dashboard/medienRegeln.js
// Regeln fuer Medien-Uploads aus dem Creator-Dashboard (Tab Videos), ohne I/O:
// erlaubte Dateien je Ziel, Rohmaterial-Namen, Feedbackschleife, wann die Hauptdatei gesperrt ist.
// Die Namensvorschau im Dashboard (src/modules/creator-dashboard/rohName.js) muss gleich rechnen.

const { AblageFehler } = require('../ablage/http');

const MAX_BYTES = 10 * 1024 * 1024 * 1024;
const MAX_SCHLEIFE = 3;
const VIDEO = ['mp4', 'mov', 'avi', 'mkv', 'webm'];
const BILD = ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif', 'gif', 'bmp', 'tiff', 'tif', 'avif'];

/**
 * Dashboard-Ziele. typ = Asset-Typ der Ablage; lieferart = nur bei dieser Lieferart erlaubt;
 * haupt = die Abgabe, die den Zustand des Content-Stücks trägt.
 */
const ZIEL = {
  video: { typ: 'video', endungen: VIDEO, lieferart: 'fertig', haupt: true },
  rawcut: { typ: 'roh', endungen: VIDEO, lieferart: 'raw_cut', haupt: true },
  bilder: { typ: 'still', endungen: BILD },
  story: { typ: 'story', endungen: [...VIDEO, ...BILD] },
  rohmaterial: { typ: 'roh', endungen: [...VIDEO, ...BILD, 'zip'] },
};

const endungVon = (name) => (String(name || '').match(/\.([a-z0-9]{1,5})$/i)?.[1] || '').toLowerCase();

function pruefeDatei(regel, body) {
  const name = String(body.fileName || '').trim();
  const groesse = Number(body.fileSize);
  const ext = endungVon(name);
  if (!regel.endungen.includes(ext)) throw new AblageFehler(400, 'Dieser Dateityp ist hier nicht erlaubt', 'bad_type');
  if (!(groesse > 0)) throw new AblageFehler(400, 'Die Datei ist leer', 'empty');
  if (groesse > MAX_BYTES) throw new AblageFehler(413, 'Datei zu groß (max. 10 GB)', 'too_large');
  return { name, groesse, ext };
}

const UMLAUT = { ä: 'ae', ö: 'oe', ü: 'ue', Ä: 'Ae', Ö: 'Oe', Ü: 'Ue', ß: 'ss' };

const woerter = (text) => String(text ?? '')
  .replace(/[äöüÄÖÜß]/g, (c) => UMLAUT[c])
  .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .split(/[^A-Za-z0-9]+/).filter(Boolean)
  .map((w) => w[0].toUpperCase() + w.slice(1));

/** "Julia Laß" -> "JuliaLass" */
const namensTeil = (text) => woerter(text).join('').slice(0, 40);
/** "Raw Cut" -> "Raw-Cut" */
const bezeichnungsTeil = (text) => woerter(text).join('-').slice(0, 40);

/** Creator_Video-N_Bezeichnung_NN (ohne Endung); ohne Content-Stück "Allgemein". */
function rohName(creator, nummer, bezeichnung, laufnummer) {
  const teile = [namensTeil(creator) || 'Creator', nummer ? `Video-${nummer}` : 'Allgemein'];
  const b = bezeichnungsTeil(bezeichnung);
  if (b) teile.push(b);
  teile.push(String(laufnummer).padStart(2, '0'));
  return teile.join('_');
}

/** Laufnummer zählt je Content-Stück und Bezeichnung: Kueche_01, Kueche_02, App_01. */
function naechsteLaufnummer(zeilen, videoId, bezeichnung) {
  const b = bezeichnungsTeil(bezeichnung);
  const gleich = (zeilen || []).filter((z) => (z.video_id || null) === (videoId || null) && bezeichnungsTeil(z.bezeichnung) === b);
  return 1 + gleich.reduce((m, z) => Math.max(m, Number(z.laufnummer) || 0), 0);
}

/** Feedbackschleife des nächsten Uploads: Zurückgeben verbraucht keine, jede angefragte Überarbeitung eine. */
function schleifeVon(rueckmeldungen) {
  return Math.min(MAX_SCHLEIFE, 1 + (rueckmeldungen || []).filter((r) => r.ueberarbeitung).length);
}

/**
 * Darf der Creator die Hauptdatei (Video, Raw Cut) gerade hochladen? -> Sperrgrund oder null.
 * Gesperrt, solange eine Hauptdatei in Sichtung ist oder eine angenommene ohne spätere Überarbeitung vorliegt.
 */
function hauptSperre(dateien, rueckmeldungen) {
  const liste = dateien || [];
  if (liste.some((d) => d.sichtung === 'in_sichtung')) return 'Das Team sieht sich deine Datei gerade an.';
  const neueste = liste.reduce((m, d) => (!m || d.created_at > m ? d.created_at : m), null);
  const ueberarbeitung = (rueckmeldungen || []).some((r) => r.ueberarbeitung && (!neueste || r.created_at > neueste));
  if (liste.some((d) => d.sichtung === 'angenommen') && !ueberarbeitung) return 'Deine Abgabe ist schon angenommen.';
  return null;
}

module.exports = {
  ZIEL, MAX_BYTES, MAX_SCHLEIFE,
  pruefeDatei, namensTeil, bezeichnungsTeil, rohName, naechsteLaufnummer, schleifeVon, hauptSperre,
};
