// kalenderPdfModell.js
// View-Model des Kalender-PDF aus dem Modell des Kalenders (kampagneKalenderModell.kalenderModell):
// der Zeitraum der Ansicht (Monat oder Woche) als Wochen mit Tagen, je Tag die geplanten Videos.
// Suche und ausgeblendete Produktionen wirken wie im Kalender (sichtbar). Alles kommt fertig
// formatiert heraus, die Vorlage in der Function braucht keine Datumsrechnung. Die Farbe einer
// Produktion steht als Index in PRODUKTION_FARBEN (-1: ohne Produktion), nicht als CSS-Wert.
// `format` nennt Plattform, Typ (UGC …) und Video-Nr. aus dem Content-Format, `bild` das Profilbild des Creators,
// `instagramUrl` den Link aufs Profil (leer ohne Account).

import {
  WEEKDAY_LABELS, addDays, addMonths, buildMonth, buildWeek, formatDateLocal, formatMonthTitle,
  formatWeekTitle, getWeekStart, isInPeriod, parseDateOnly
} from '../../core/calendarDates.js';
import { PRODUKTION_FARBEN, formatText, sichtbar } from '../kampagne/kampagneKalenderModell.js';

export const MODI = ['monat', 'woche'];
const VIEW = { monat: 'month', woche: 'week' };
const LANG = { weekday: 'long', day: 'numeric', month: 'long' };
const KURZ = { day: 'numeric', month: 'short' };

const modusVon = (modus) => (MODI.includes(modus) ? modus : 'monat');
const farbIndex = (farbe) => PRODUKTION_FARBEN.indexOf(farbe);
const videos = (n) => `${n} ${n === 1 ? 'Video' : 'Videos'}`;

export function zeitraumTitel(modus, anker) {
  const tag = parseDateOnly(anker);
  return modusVon(modus) === 'woche' ? formatWeekTitle(tag) : formatMonthTitle(tag);
}

/** Vorheriger (`schritt` -1) oder nächster (1) Zeitraum. */
export function verschiebeAnker(anker, modus, schritt) {
  const tag = parseDateOnly(anker);
  return modusVon(modus) === 'woche' ? addDays(getWeekStart(tag), 7 * schritt) : addMonths(tag, schritt);
}

/**
 * Geplante Videos im Zeitraum, nach Datum sortiert, nach Suche und Chips gefiltert.
 * @param {{ eintraege: object[] }} modell - kalenderModell
 */
export function imZeitraum(modell, { modus = 'monat', anker = new Date(), suche = '', ausgeblendet = new Set() } = {}) {
  const tag = parseDateOnly(anker);
  return sichtbar(modell, { suche, ausgeblendet }).geplant
    .filter(e => isInPeriod(parseDateOnly(e.postingDatum), tag, VIEW[modusVon(modus)]));
}

/**
 * Startzeitraum: der laufende, wenn darin etwas geplant ist, sonst der des nächsten geplanten
 * Videos, sonst der des letzten.
 */
export function startAnker(modell, modus, heute = new Date()) {
  const tag = parseDateOnly(heute);
  const geplant = sichtbar(modell).geplant;
  if (!geplant.length || imZeitraum(modell, { modus, anker: tag }).length) return tag;
  const iso = formatDateLocal(tag);
  const naechstes = geplant.find(e => e.postingDatum >= iso) || geplant[geplant.length - 1];
  return parseDateOnly(naechstes.postingDatum);
}

function eintragVm(e, posterUrls) {
  return {
    id: e.id,
    titel: e.titel || '',
    creator: e.creator,
    instagramUrl: e.instagramUrl || '',
    initial: String(e.creator || '?').trim().charAt(0).toUpperCase() || '?',
    bild: e.creatorBild || null,
    format: formatText(e),
    produktion: e.produktion.kurz,
    farbe: farbIndex(e.produktion.farbe),
    posterUrl: posterUrls.get(e.id) || null
  };
}

function tagVm(zelle, posterUrls) {
  return {
    iso: zelle.iso,
    tag: String(zelle.date.getDate()),
    kurz: zelle.date.toLocaleDateString('de-DE', KURZ),
    datum: zelle.date.toLocaleDateString('de-DE', LANG),
    imZeitraum: zelle.isCurrentMonth,
    eintraege: zelle.events.map(ev => eintragVm(ev.eintrag, posterUrls))
  };
}

/**
 * Im Monat stehen die Videos immer kompakt (für Poster sind die Zellen zu klein), in der Woche
 * als Karten mit Poster oder kompakt.
 * @param {{ eintraege: object[], produktionen: object[] }} modell - kalenderModell
 * @param {{ modus?: 'monat'|'woche', anker?: Date|string, dichte?: 'karten'|'kompakt', suche?: string,
 *   ausgeblendet?: Set<string|null>, titel?: string, untertitel?: string,
 *   kunde?: { name?: string, logoUrl?: string|null }|null, posterUrls?: Map<string, string> }} [ansicht]
 *   posterUrls: Video-ID → https- oder data-URL
 */
export function kalenderPdfVm(modell, {
  modus = 'monat', anker = new Date(), dichte = 'karten', suche = '', ausgeblendet = new Set(),
  titel = '', untertitel = '', kunde = null, posterUrls = new Map()
} = {}) {
  const m = modusVon(modus);
  const tag = parseDateOnly(anker) || parseDateOnly(new Date());
  const geplant = imZeitraum(modell, { modus: m, anker: tag, suche, ausgeblendet });
  const events = geplant.map(e => ({ date: e.postingDatum, eintrag: e }));
  const wochen = m === 'woche' ? [buildWeek(tag, events)] : buildMonth(tag, events);
  const anzahl = new Map();
  geplant.forEach(e => anzahl.set(e.produktion.id, (anzahl.get(e.produktion.id) || 0) + 1));
  return {
    titel: titel || 'Kalender',
    untertitel,
    kunde: kunde ? { name: kunde.name || '', logoUrl: kunde.logoUrl || null } : null,
    modus: m,
    dichte: m === 'woche' && dichte !== 'kompakt' ? 'karten' : 'kompakt',
    zeitraum: zeitraumTitel(m, tag),
    zaehler: geplant.length ? videos(geplant.length) : 'Keine Videos in diesem Zeitraum',
    wochentage: [...WEEKDAY_LABELS],
    produktionen: (modell?.produktionen || []).filter(p => anzahl.has(p.id))
      .map(p => ({ name: p.name, kurz: p.kurz, farbe: farbIndex(p.farbe), anzahl: anzahl.get(p.id) })),
    wochen: wochen.map(w => w.map(z => tagVm(z, posterUrls)))
  };
}
