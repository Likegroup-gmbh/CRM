// kalenderPdfBeispiel.js
// Beispieldaten des Kalender-PDF für PDF-Vorlagen: Zeilen wie loadPostingVideos sie liefert, durch
// dasselbe kalenderModell wie der Kalender der Kampagnenseite. Drei Produktionen mit gemeinsamem
// Namensanfang, ein Video ohne Produktion, Titel lang, kurz und leer, Creator mit langem Namen, mit und
// ohne Profilbild, Plattform mit Typ (UGC …), Videos ohne Poster und ohne Posting-Datum, und ein voller
// Tag, damit die Wochenzeile mitwächst. Feste Werte, kein Zufall.

import { kalenderModell } from '../kampagne/kampagneKalenderModell.js';
import { BEISPIEL_CREATOR, avatarSvg, posterSvg } from '../report-pdf/reportPdfBeispiel.js';

export const BEISPIEL_ANKER = '2026-11-01';
const VOLLER_TAG = 10;
const VOLL = 7;

const PRODUKTIONEN = [
  { id: 'beispiel-food', name: 'Herbst-Kampagne – Food' },
  { id: 'beispiel-beauty', name: 'Herbst-Kampagne – Beauty' },
  { id: 'beispiel-tech', name: 'Herbst-Kampagne – Tech' }
];

const FORMATE = [
  ['Instagram Reel', 'UGC'], ['TikTok'], ['Instagram Reel', 'Influencer'], ['Instagram Story', 'IGC'],
  ['YouTube Short', 'Partnership Ad']
];

const TITEL = [
  'Unboxing im Herbstlook',
  'Morgenroutine mit Produkt',
  '',
  'Drei Rezepte in 30 Sekunden',
  'Get ready with me – Herbst-Edition für den Feierabend mit der ganzen Familie',
  ''
];

const ohnePoster = (i) => i % 7 === 5;
// Jeder dritte Creator hat kein Profilbild: dann steht sein Anfangsbuchstabe im Avatar
const ohneProfilbild = (creatorIndex) => creatorIndex % 3 === 2;
const ohneDatum = (i) => i % 9 === 8;
const ohneProduktion = (i) => i % 13 === 12;

function postingDatum(i) {
  if (ohneDatum(i)) return null;
  // 11 und 27 teilerfremd: die übrigen Videos treffen nacheinander jeden Tag vom 2. bis 28.
  const tag = i < VOLL ? VOLLER_TAG : 2 + ((i * 11) % 27);
  return `2026-11-${String(tag).padStart(2, '0')}`;
}

function zeile(i) {
  const c = BEISPIEL_CREATOR[i % BEISPIEL_CREATOR.length];
  const produktion = ohneProduktion(i) ? null : PRODUKTIONEN[i % PRODUKTIONEN.length];
  const [vorname, ...rest] = c.name.split(' ');
  const creatorIndex = i % BEISPIEL_CREATOR.length;
  const koopId = `beispiel-koop-${i % BEISPIEL_CREATOR.length}-${produktion?.id || 'ohne'}`;
  return {
    id: `beispiel-video-${i}`,
    kooperation_id: koopId,
    position: null,
    titel: TITEL[i % TITEL.length],
    thema: null,
    video_name: null,
    posting_datum: postingDatum(i),
    created_at: new Date(Date.UTC(2026, 9, 1, 0, i)).toISOString(),
    content_format: FORMATE[i % FORMATE.length],
    content_art: null,
    kooperation: {
      id: koopId,
      name: c.name,
      produktion_id: produktion?.id || null,
      briefing_id: null,
      kampagne_id: 'beispiel-kampagne',
      creator: {
        vorname,
        nachname: rest.join(' '),
        profilbild_thumb_url: ohneProfilbild(creatorIndex) ? null : avatarSvg(creatorIndex, c.name)
      },
      linie: null
    }
  };
}

/**
 * @param {number} anzahl - Kooperationsvideos
 * @returns {{ modell: ReturnType<typeof kalenderModell>, anker: string, titel: string,
 *   untertitel: string, kunde: { name: string, logoUrl: null }, posterUrls: Map<string, string> }}
 */
export function kalenderBeispiel(anzahl) {
  const n = Math.max(0, Math.floor(Number(anzahl) || 0));
  const rows = Array.from({ length: n }, (_, i) => zeile(i));
  const posterUrls = new Map();
  rows.forEach((r, i) => {
    if (!ohnePoster(i)) posterUrls.set(r.id, posterSvg(i, '9:16', r.kooperation.name));
  });
  return {
    modell: kalenderModell(rows, { produktionen: PRODUKTIONEN }),
    anker: BEISPIEL_ANKER,
    titel: 'Herbst-Kampagne 2026',
    untertitel: 'Alle Produktionen',
    kunde: { name: 'Beispielkunde', logoUrl: null },
    posterUrls
  };
}
