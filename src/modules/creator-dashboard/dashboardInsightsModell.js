// dashboardInsightsModell.js
// Tab Insights (Paper 06 · Insights), rein: Zustände, Text der Abgabe je Content-Stück,
// Kopf im Drawer, Dateigrößen und Prüfung von Link und Screenshot vor dem Upload.

import { datumKurz } from './dashboardUebersicht.js';

export const ZUSTAND = {
  offen: { klasse: 'is-neutral', label: 'Offen' },
  eingereicht: { klasse: 'is-info', label: 'Eingereicht' },
  bestaetigt: { klasse: 'is-erfolg', label: 'Bestätigt' },
};

export const EINLEITUNG = 'Je Content-Stück siehst du, was schon abgegeben ist. Link und Screenshots pflegst du im Drawer.';
export const HINWEIS = 'Link-Posts gelten sofort als bestätigt. Screenshots prüft das Team.';
export const GESPERRT = 'Bestätigt. Änderungen laufen über das Team.';
export const SCREENSHOT_INHALT = [
  'Reichweite und Wiedergaben',
  'Likes, Kommentare, Gespeichert, Geteilt',
  'Zeitraum mindestens 7 Tage nach dem Posting',
];
export const BILD_ACCEPT = 'image/png,image/jpeg,image/webp,image/gif';
export const MAX_SCREENSHOTS = 6;
const MAX_BYTES = 10 * 1024 * 1024;

const anzahl = (n) => `${n} ${n === 1 ? 'Screenshot' : 'Screenshots'}`;

/** „2 Screenshots · 04.12.2026“, „Link · …“, bei Stories „3 Screenshots · nur Screenshots bei Stories“. */
export function abgabeText(z) {
  const n = z.screenshots?.length || 0;
  if (!z.link && !n) return null;
  if (z.nurScreenshots) return `${anzahl(n)} · nur Screenshots bei Stories`;
  const was = [z.link ? 'Link' : '', n ? anzahl(n) : ''].filter(Boolean).join(' und ');
  return z.am ? `${was} · ${datumKurz(z.am)}` : was;
}

/** „Video 2 · Instagram Reel“ */
export const kopfZeile = (z) => [z.label, z.format].filter(Boolean).join(' · ');

/** „1,2 MB“, unter 0,1 MB in KB. */
export function groesseText(bytes) {
  if (!Number.isFinite(bytes)) return '';
  if (bytes < 100 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

export function linkFehler(link) {
  const text = String(link || '').trim();
  if (!text) return null;
  return /^https:\/\/\S+$/i.test(text) ? null : 'Der Link muss mit https:// beginnen.';
}

export function screenshotFehler(file) {
  if (!BILD_ACCEPT.split(',').includes(file?.type)) return 'Bitte JPG oder PNG hochladen.';
  if (file.size > MAX_BYTES) return 'Die Datei ist zu groß (max. 10 MB).';
  return null;
}
