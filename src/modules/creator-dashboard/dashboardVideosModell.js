// dashboardVideosModell.js
// Tab Videos in Creator-Sprache (Paper 05 · Videos): Status-Tags, Rückmeldungs-Texte, Spalten
// je Lieferart, Zellinhalte und Dateiregeln. Ohne DOM; die Zustände rechnet die Edge Function.

import { datumKurz } from './dashboardUebersicht.js';
import { formatBytes } from '../video-browser/videoBrowserFormat.js';

export const MAX_BYTES = 10 * 1024 * 1024 * 1024;
const VIDEO = ['mp4', 'mov', 'avi', 'mkv', 'webm'];
const BILD = ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif', 'gif', 'bmp', 'tiff', 'tif', 'avif'];

/** Erlaubte Endungen je Upload-Ziel (wie dashboard/medienRegeln.js). */
export const ENDUNGEN = {
  video: VIDEO,
  rawcut: VIDEO,
  bilder: BILD,
  story: [...VIDEO, ...BILD],
  rohmaterial: [...VIDEO, ...BILD, 'zip'],
  ersetzen: [...VIDEO, ...BILD, 'zip'],
};

export const STATUS = {
  offen: { text: 'Offen', ton: 'neutral' },
  sichtung: { text: 'In Sichtung', ton: 'info' },
  neu: { text: 'Bitte neu hochladen', ton: 'fehler' },
  ueberarbeitung: { text: 'Überarbeitung angefragt', ton: 'warnung' },
  kunde: { text: 'Beim Kunden', ton: 'info' },
  freigegeben: { text: 'Freigegeben', ton: 'erfolg' },
  rawcut_uebernommen: { text: 'Raw Cut übernommen', ton: 'erfolg' },
  roh_uebernommen: { text: 'Rohmaterial übernommen', ton: 'erfolg' },
};

const FEHLT = {
  fertig: 'Video fehlt. Lade es bis zur Content-Abgabe hoch.',
  raw_cut: 'Raw Cut fehlt. Lade ihn bis zur Content-Abgabe hoch.',
  rohmaterial: 'Rohmaterial fehlt. Lade es unten hoch und wähle dieses Content-Stück.',
};
const IN_SICHTUNG = {
  fertig: 'Das Team sieht sich dein Video an. Du bekommst hier Bescheid.',
  raw_cut: 'Das Team sieht sich deinen Raw Cut an. Du bekommst hier Bescheid.',
  rohmaterial: 'Das Team sieht sich dein Rohmaterial an. Du bekommst hier Bescheid.',
};
const SCHNITT = 'Das Team schneidet jetzt dein Video. Du musst hier nichts mehr tun.';
const STANDARD = {
  kunde: 'Dein Video liegt beim Kunden. Wir melden uns, sobald er es freigibt.',
  freigegeben: 'Fertig. Poste das Video zum Posting-Datum und trag danach deine Insights ein.',
  rawcut_uebernommen: SCHNITT,
  roh_uebernommen: SCHNITT,
};

/** Text in der Spalte Rückmeldung: die Rückmeldung des Teams, sonst der Satz zum Zustand. */
export function rueckmeldungText(stueck, lieferart) {
  if (stueck.rueckmeldung?.text) return `${datumKurz(stueck.rueckmeldung.am)} · ${stueck.rueckmeldung.text}`;
  if (stueck.zustand === 'sichtung') return IN_SICHTUNG[lieferart];
  if (STANDARD[stueck.zustand]) return STANDARD[stueck.zustand];
  return FEHLT[lieferart];
}

const LIEFERART_TEXT = { fertig: 'fertiges Video', raw_cut: 'Raw Cut', rohmaterial: 'Rohmaterial' };

/** „Lieferart Raw Cut, Rohmaterial enthalten. Lade je Content-Stück …“ */
export function untertitel(daten) {
  const teile = [`Lieferart ${LIEFERART_TEXT[daten.lieferart]}`];
  if (daten.lieferart !== 'rohmaterial' && daten.rohmaterialEnthalten) teile.push('Rohmaterial enthalten');
  const schnitt = daten.lieferart === 'rohmaterial' ? ' Den Schnitt übernehmen wir.' : '';
  return `${teile.join(', ')}.${schnitt} Lade je Content-Stück deine vereinbarten Abgaben hoch.`;
}

export const hauptSpalte = (lieferart) => (lieferart === 'fertig' ? 'Fertiges Video' : lieferart === 'raw_cut' ? 'Raw Cut' : null);
export const hauptZiel = (lieferart) => (lieferart === 'fertig' ? 'video' : 'rawcut');

export const KNOPF = { auswaehlen: 'Datei auswählen', ueberarbeitung: 'Überarbeitung hochladen', neu: 'Neu hochladen' };

export const groesseText = (bytes) => formatBytes(bytes).replace('.', ',');

const summe = (dateien) => dateien.reduce((s, d) => s + (Number(d.groesse) || 0), 0);

/**
 * Inhalt einer Upload-Zelle. -> { art: 'knopf', label } | { art: 'datei', name, unterzeile } | { art: 'leer' }
 * Darf der Creator hochladen und fehlt die Abgabe, steht dort der Knopf; sonst die Datei.
 */
export function zelle(spalte, { wort = null, zustand = null } = {}) {
  if (!spalte) return { art: 'leer' };
  const dateien = spalte.dateien || [];
  if (spalte.knopf && spalte.darfHochladen) return { art: 'knopf', label: KNOPF[spalte.knopf] };
  if (!dateien.length) return spalte.darfHochladen ? { art: 'knopf', label: KNOPF.auswaehlen } : { art: 'leer' };
  const neueste = dateien[0];
  const name = dateien.length > 1 && wort ? `${dateien.length} ${wort[1]}` : neueste.name;
  const unterzeile = zustand === 'freigegeben'
    ? 'freigegeben'
    : [datumKurz(neueste.am), groesseText(summe(dateien))].filter(Boolean).join(' · ');
  return { art: 'datei', name, unterzeile };
}

export const BILDER_WORT = ['Bild', 'Bilder'];
export const STORY_WORT = ['Story', 'Stories'];

/** Clientseitige Prüfung vor dem Upload: gleiche Texte wie creatorUploadSeite.js. */
export function pruefeDatei(ziel, file) {
  const ext = (String(file?.name || '').match(/\.([a-z0-9]{1,5})$/i)?.[1] || '').toLowerCase();
  if (!(ENDUNGEN[ziel] || []).includes(ext)) return 'Dieser Dateityp ist hier nicht erlaubt';
  if (file.size > MAX_BYTES) return 'Datei zu groß';
  return null;
}

export const acceptVon = (ziel) => (ENDUNGEN[ziel] || []).map((e) => `.${e}`).join(',');

/** Zeile „Bereits hochgeladen“: Content-Stück als Kicker + Titel, Allgemein ohne Kicker. */
export function rohStueck(datei) {
  if (!datei.videoId) return { kicker: null, titel: 'Allgemein' };
  return { kicker: datei.videoNummer ? `Video ${datei.videoNummer}` : null, titel: datei.videoTitel || '' };
}

export const stueckLabel = (s) => [s.nummer ? `Video ${s.nummer}` : null, s.titel].filter(Boolean).join(' · ');
export const stueckKicker = (s) => [s.nummer ? `Video ${s.nummer}` : null, s.format].filter(Boolean).join(' · ');
