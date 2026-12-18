// dashboardVertragModell.js
// Tab Vertrag ohne DOM: Texte je Zustand (Paper 03 · Vertrag), Schritte, Vertragsdetails.
// Zustand kommt fertig aus der Edge Function (vertragAnsicht.ts).

import { datumKurz, lieferartLabel } from './dashboardUebersicht.js';

const ZUSTAENDE = {
  herunterladen: {
    pille: { text: 'Du bist dran', ton: 'warnung' },
    titel: 'Lade deinen Vertrag herunter',
    text: 'Lade den Vertrag herunter und unterschreib ihn digital oder ausgedruckt. Danach lädst du ihn hier als PDF hoch und wir prüfen die Unterschrift.',
    schritte: ['aktiv', 'offen', 'offen'],
    herunterladen: true,
    upload: { titel: 'Unterschriebenes PDF hierher ziehen', knopf: 'PDF auswählen' }
  },
  unterschreiben: {
    pille: { text: 'Du bist dran', ton: 'warnung' },
    titel: 'Lade den unterschriebenen Vertrag hoch',
    text: 'Du hast den Vertrag heruntergeladen. Unterschreib ihn digital oder ausgedruckt und lade ihn hier als PDF hoch. Danach prüfen wir die Unterschrift.',
    schritte: ['fertig', 'offen', 'aktiv'],
    upload: { titel: 'Unterschriebenes PDF hierher ziehen', knopf: 'PDF auswählen' }
  },
  erneut: {
    pille: { text: 'Bitte erneut hochladen', ton: 'fehler' },
    titel: 'Lade den Vertrag noch einmal hoch',
    text: 'Wir konnten deinen Vertrag noch nicht bestätigen. Lies die Rückmeldung, korrigiere den Vertrag und lade ihn noch einmal hoch.',
    schritte: ['fertig', 'offen', 'aktiv'],
    upload: { titel: 'Korrigiertes PDF hierher ziehen', knopf: 'Erneut hochladen' }
  },
  pruefung: {
    pille: { text: 'Wird geprüft', ton: 'info' },
    titel: 'Wir prüfen deine Unterschrift',
    text: 'Danke, dein unterschriebener Vertrag ist da. Wir prüfen die Unterschrift und melden uns, sobald er bestätigt ist.',
    schritte: ['fertig', 'fertig', 'fertig'],
    upload: null
  },
  unterschrieben: {
    pille: { text: 'Unterschrieben', ton: 'erfolg' },
    titel: 'Dein Vertrag ist bestätigt',
    text: 'Sobald ein Video hochgeladen ist, kannst du deine Rechnung stellen.',
    schritte: ['fertig', 'fertig', 'fertig'],
    upload: null
  }
};

export const SCHRITTE = ['Herunterladen', 'Unterschreiben', 'Hochladen'];

export function vertragZustandTexte(zustand) {
  return ZUSTAENDE[zustand] || ZUSTAENDE.herunterladen;
}

/** "08.12.2026 um 14:20 Uhr" */
export function datumMitZeit(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const zeit = d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  return `${datumKurz(iso)} um ${zeit} Uhr`;
}

/** Unterzeile der Datei-Karte: wann hochgeladen bzw. bestätigt. */
export function dateiUnterzeile(vertrag) {
  if (!vertrag?.datei) return '';
  if (vertrag.zustand === 'unterschrieben') return vertrag.datei.am ? `Bestätigt am ${datumKurz(vertrag.datei.am)}` : 'Bestätigt';
  const wann = datumMitZeit(vertrag.datei.am);
  return wann ? `Hochgeladen am ${wann}` : 'Hochgeladen';
}

const CONTENT_ICON = { 'UGC-Video': 'icon-video', Video: 'icon-video', Reel: 'play-circle', 'Feed-Post': 'photo', Story: 'device-phone', Foto: 'photo' };

/** Seitenspalte: Gebuchter Content und Konditionen als { iconKey, label, wert }. Leere Werte fallen weg. */
export function vertragDetails(v) {
  const gebucht = (v.gebucht || []).map((z) => ({
    iconKey: CONTENT_ICON[z.art] || 'icon-video', label: z.art, wert: `${z.anzahl} Stück`
  }));
  if (v.rohmaterial) gebucht.push({ iconKey: 'folder-open', label: 'Rohmaterial', wert: 'enthalten' });
  if (v.contentAbgabe) gebucht.push({ iconKey: 'calendar-days', label: 'Content-Abgabe', wert: datumKurz(v.contentAbgabe) });

  const lieferart = lieferartLabel(v.typ, v.lieferart);
  const konditionen = [
    lieferart && { iconKey: 'arrow-up-tray', label: 'Lieferart', wert: lieferart },
    v.untertitel !== null && v.untertitel !== undefined && { iconKey: 'chat-bubble-left', label: 'Untertitel', wert: v.untertitel ? 'ja' : 'nein' },
    v.korrekturschleifen !== null && v.korrekturschleifen !== undefined && { iconKey: 'arrow-path', label: 'Korrekturschleifen', wert: String(v.korrekturschleifen) },
    v.anlieferung && { iconKey: 'arrows-expand-diagonal', label: 'Anlieferung', wert: v.anlieferung },
    v.zahlungsziel && { iconKey: 'currency-euro', label: 'Zahlungsziel', wert: v.zahlungsziel }
  ].filter(Boolean);

  const untertitel = [v.name, v.vom ? `vom ${datumKurz(v.vom)}` : ''].filter(Boolean).join(' · ');
  return { untertitel, gebucht, konditionen };
}
