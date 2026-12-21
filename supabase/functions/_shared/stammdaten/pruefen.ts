// Prüfen und Normalisieren der Stammdaten aus „Meine Daten“. Läuft im Dashboard vor dem Speichern
// (Fehler am Feld) und in der Edge Function als verbindliche Prüfung. Nur übergebene Spalten
// werden geprüft und gespeichert, damit gleichzeitige Änderungen im CRM erhalten bleiben.

import { STAMMDATEN_SPALTEN } from './felder.ts';

export const FEHLER = {
  mail: 'Bitte gib eine gültige E-Mail-Adresse ein.',
  telefonnummer: 'Bitte gib eine gültige Telefonnummer ein.',
  plz: 'Bitte gib eine gültige PLZ ein.',
  geburtsdatum: 'Bitte gib ein gültiges Datum ein (TT.MM.JJJJ).',
  instagram: 'Bitte gib einen gültigen Instagram-Namen ein.',
  tiktok: 'Bitte gib einen gültigen TikTok-Namen ein.',
  zuLang: 'Dieser Eintrag ist zu lang.',
};

const MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const TELEFON = /^\+?[0-9 ()\/-]+$/;
const PLZ = /^[A-Za-z0-9 -]{3,10}$/;
const HANDLE = { instagram: /^[A-Za-z0-9._]{1,30}$/, tiktok: /^[A-Za-z0-9._]{2,24}$/ };
const BOOL_SPALTEN = new Set(['rechnungsadresse_abweichend', 'hat_kinder', 'hat_haustier']);
const LANG = new Set(['kinder_beschreibung', 'haustier_beschreibung']);

type Werte = Record<string, unknown>;

function leerZuNull(wert: unknown): string | null {
  if (wert == null) return null;
  const t = String(wert).trim().replace(/\s+/g, ' ');
  return t === '' ? null : t;
}

// „@name“, „instagram.com/name/“ oder „tiktok.com/@name?x“ ergeben „name“
export function handleNormalisieren(wert: unknown): string | null {
  let t = leerZuNull(wert);
  if (!t) return null;
  t = t.replace(/^https?:\/\//i, '').replace(/^(www\.)?(instagram\.com|tiktok\.com)\//i, '');
  t = t.split(/[?#]/)[0].replace(/\/+$/, '').replace(/^@/, '');
  return t || null;
}

export function datumGueltig(iso: string, heute = new Date()): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return false;
  return +m[1] >= 1900 && d.getTime() <= heute.getTime();
}

function boolOderNull(wert: unknown): boolean | null {
  return wert === true || wert === false ? wert : null;
}

export function stammdatenPruefen(eingabe: Werte, heute = new Date()): { werte: Werte; fehler: Record<string, string> } {
  const werte: Werte = {};
  const fehler: Record<string, string> = {};
  for (const spalte of STAMMDATEN_SPALTEN) {
    if (!(spalte in (eingabe ?? {}))) continue;
    const roh = eingabe[spalte];
    if (BOOL_SPALTEN.has(spalte)) {
      werte[spalte] = boolOderNull(roh);
      continue;
    }
    const wert = spalte === 'instagram' || spalte === 'tiktok' ? handleNormalisieren(roh) : leerZuNull(roh);
    werte[spalte] = wert;
    if (wert && wert.length > (LANG.has(spalte) ? 200 : 120)) fehler[spalte] = FEHLER.zuLang;
  }

  if ('mail' in werte && !(typeof werte.mail === 'string' && MAIL.test(werte.mail))) fehler.mail = FEHLER.mail;
  const tel = werte.telefonnummer;
  if (typeof tel === 'string' && (!TELEFON.test(tel) || tel.replace(/\D/g, '').length < 6)) {
    fehler.telefonnummer = FEHLER.telefonnummer;
  }
  for (const spalte of ['lieferadresse_plz', 'rechnungsadresse_plz']) {
    const plz = werte[spalte];
    if (typeof plz === 'string' && !PLZ.test(plz)) fehler[spalte] = FEHLER.plz;
  }
  const geb = werte.geburtsdatum;
  if (typeof geb === 'string' && !datumGueltig(geb, heute)) fehler.geburtsdatum = FEHLER.geburtsdatum;
  for (const spalte of ['instagram', 'tiktok'] as const) {
    const h = werte[spalte];
    if (typeof h === 'string' && !HANDLE[spalte].test(h)) fehler[spalte] = FEHLER[spalte];
  }

  if ('hat_kinder' in werte && werte.hat_kinder !== true) werte.kinder_beschreibung = null;
  if ('hat_haustier' in werte && werte.hat_haustier !== true) werte.haustier_beschreibung = null;
  if ('rechnungsadresse_abweichend' in werte && werte.rechnungsadresse_abweichend !== true) {
    werte.rechnungsadresse_abweichend = false;
    for (const s of Object.keys(werte)) {
      if (s.startsWith('rechnungsadresse_') && s !== 'rechnungsadresse_abweichend') delete werte[s];
    }
    for (const s of Object.keys(fehler)) if (s.startsWith('rechnungsadresse_')) delete fehler[s];
  }
  return { werte, fehler };
}
