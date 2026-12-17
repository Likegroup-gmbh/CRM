// Spalten der Gast-Tabelle (Link-Zugang und Code-Gäste).
// Masterliste: Name, dann die Standardspalten, die das Team eingeblendet hat (liste.spalten, Schlüssel
// wie in MASTERLISTE_SPALTEN), dann Kundenfeedback, dazu die eigenen Spalten „Für Kunden sichtbar“
// hinter ihrer Standardspalte, sonst am Ende. Instagram und TikTok sind je eine Zelle für Profil
// und Follower; sie steht da, sobald eines von beiden sichtbar ist.
// Casting (liste.spalten fehlt): feste Spalten wie bisher.

import { CASTING_SPALTEN } from '../../../supabase/functions/share-view/leser/spalten.ts';
import { formatEngagement } from '../creator-auswahl/castingEngagement.js';
import { eigenerWertHtml, mailHtml, nameHtml, profilHtml, tagsHtml, textHtml } from './linkZugangZellen.js';

const NAME = {
  id: 'name',
  kopf: 'Name',
  klasse: 'link-zugang__col-name',
  td: (zeile) => `<td class="link-zugang__name">${nameHtml(zeile)}</td>`,
};

/** Reihenfolge wie bisher in der Gast-Tabelle; schluessel: Spalten des Teams, die in diese Zelle münden. */
const STANDARD = [
  {
    id: 'instagram',
    schluessel: ['ml-col-ig', 'ml-col-follower-ig'],
    kopf: 'Instagram',
    klasse: 'link-zugang__col-plattform',
    td: (z) => `<td><div class="link-zugang__plattform">${profilHtml(z.instagram, z.followerInstagram)}</div></td>`,
  },
  {
    id: 'tiktok',
    schluessel: ['ml-col-tt', 'ml-col-follower-tt'],
    kopf: 'TikTok',
    klasse: 'link-zugang__col-plattform',
    td: (z) => `<td><div class="link-zugang__plattform">${profilHtml(z.tiktok, z.followerTiktok)}</div></td>`,
  },
  {
    id: 'engagement',
    schluessel: ['ml-col-engagement'],
    kopf: 'Engagement',
    klasse: 'link-zugang__col-engagement',
    td: (z) => `<td>${textHtml(formatEngagement(z.engagement))}</td>`,
  },
  {
    id: 'ort',
    schluessel: ['ml-col-ort'],
    kopf: 'Ort',
    klasse: 'link-zugang__col-ort',
    td: (z) => `<td>${textHtml(z.ort)}</td>`,
  },
  {
    id: 'branchen',
    schluessel: ['ml-col-branchen'],
    kopf: 'Branchen',
    klasse: 'link-zugang__col-branchen',
    td: (z) => `<td class="link-zugang__branchen">${tagsHtml(z.branchen)}</td>`,
  },
  {
    id: 'art',
    schluessel: ['ml-col-art'],
    kopf: 'Creator Art',
    klasse: 'link-zugang__col-text',
    td: (z) => `<td>${tagsHtml(z.art)}</td>`,
  },
  {
    id: 'sprachen',
    schluessel: ['ml-col-sprachen'],
    kopf: 'Sprachen',
    klasse: 'link-zugang__col-text',
    td: (z) => `<td>${tagsHtml(z.sprachen)}</td>`,
  },
  {
    id: 'mail',
    schluessel: ['ml-col-mail'],
    kopf: 'Mail',
    klasse: 'link-zugang__col-text',
    td: (z) => `<td>${mailHtml(z.mail)}</td>`,
  },
  {
    id: 'telefon',
    schluessel: ['ml-col-telefon'],
    kopf: 'Telefon',
    klasse: 'link-zugang__col-text',
    td: (z) => `<td>${textHtml(z.telefon)}</td>`,
  },
];

/** Standardspalte des Teams → Zelle der Gast-Tabelle, hinter der eine eigene Spalte steht. */
const ANKER_ZELLE = {
  'ml-col-ig': 'instagram',
  'ml-col-bild': 'instagram',
  'ml-col-follower-ig': 'instagram',
  'ml-col-tt': 'tiktok',
  'ml-col-follower-tt': 'tiktok',
  'ml-col-engagement': 'engagement',
  'ml-col-ort': 'ort',
  'ml-col-branchen': 'branchen',
  'ml-col-art': 'art',
  'ml-col-sprachen': 'sprachen',
  'ml-col-mail': 'mail',
  'ml-col-telefon': 'telefon',
  'ml-col-feedback': 'feedback',
};

function feedbackSpalte(feedbackHtml) {
  return {
    id: 'feedback',
    kopf: 'Kundenfeedback',
    klasse: 'link-zugang__col-feedback',
    td: (zeile) => `<td class="link-zugang__feedback">${feedbackHtml(zeile)}</td>`,
  };
}

function eigeneSpalte(spalte) {
  return {
    id: `custom:${spalte.id}`,
    kopf: spalte.name,
    klasse: 'link-zugang__col-text',
    td: (zeile) => `<td class="link-zugang__eigen">${eigenerWertHtml(spalte.typ, zeile.eigene?.[spalte.id])}</td>`,
  };
}

/**
 * @param {{ spalten?: string[], eigene?: Array<{ id: string, name: string, typ: string, anker: string|null }> }} liste
 * @param {{ feedbackHtml?: ((zeile: object) => string)|null }} [optionen]
 * @returns {Array<{ id: string, kopf: string, klasse: string, td: (zeile: object) => string }>}
 */
export function gastSpalten(liste, { feedbackHtml = null } = {}) {
  const sichtbar = new Set(Array.isArray(liste?.spalten) ? liste.spalten : CASTING_SPALTEN);
  const basis = STANDARD.filter((spalte) => spalte.schluessel.some((s) => sichtbar.has(s)));
  if (feedbackHtml) basis.push(feedbackSpalte(feedbackHtml));

  const vorhanden = new Set(basis.map((spalte) => spalte.id));
  const hinter = new Map();
  const ende = [];
  for (const eigene of Array.isArray(liste?.eigene) ? liste.eigene : []) {
    const ziel = ANKER_ZELLE[eigene.anker];
    if (!ziel || !vorhanden.has(ziel)) {
      ende.push(eigeneSpalte(eigene));
      continue;
    }
    hinter.set(ziel, [...(hinter.get(ziel) || []), eigeneSpalte(eigene)]);
  }

  return [NAME, ...basis.flatMap((spalte) => [spalte, ...(hinter.get(spalte.id) || [])]), ...ende];
}
