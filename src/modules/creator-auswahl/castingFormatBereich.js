// castingFormatBereich.js
// Mittlerer Teil einer Casting-Zeile: Einladung bis Gesamtpreis. Mit Formatzeilen
// (castingFormatZellen.js) oder, abgeschaltet, mit den Plattformzeilen von vorher.
// Kopf (castingTableRender) und Zeile folgen derselben Spaltenfolge.

import { escapeHtml } from '../../core/format.js';
import { SOURCING_SPALTEN_LABELS } from './sourcingSpaltenKatalog.js';
import {
  renderPlattformZelle,
  renderLinkInstagramInhalt,
  renderLinkTiktokInhalt,
  renderReichweiteStoryInhalt
} from './castingPlattformZellen.js';
import {
  renderPreisFreitextInhalt,
  renderAutoViewsInhalt,
  renderAutoCpmInhalt,
  beschreibeAusreisser,
  reelsPreisTooltip,
  viewsTooltip
} from './castingPreisZellen.js';
import { renderFollowerInhalt, renderEngagementInhalt } from './castingItemZellen.js';
import { tiktokEngagement } from './castingEngagement.js';
import { renderEinladungZelle } from './castingEinladungZelle.js';
import {
  renderPlattformFormatZelle,
  renderFormatFollowerZelle,
  renderFormatEngagementZelle,
  renderFormatViewsZelle,
  renderFormatPreisZelle,
  renderFormatCpmZelle,
  renderFormatKlicksZelle,
  renderFormatCtrZelle
} from './castingFormatZellen.js';

/**
 * Formatzeilen statt Plattformzeilen. Follower, Engagement und Views nutzen dieselben
 * Spaltenschluessel; false zeichnet wieder die Plattformzeilen.
 */
export const FORMATZEILEN_AKTIV = true;

/** Spaltenfolge der Plattformzeilen */
const PLATTFORM_FOLGE = [
  'cp-col-link', 'cp-col-follower', 'cp-col-engagement',
  'cp-col-views-12', 'cp-col-cpm-12', 'cp-col-views-30', 'cp-col-cpm-30',
  'cp-col-preis-video', 'cp-col-reichweite-story', 'cp-col-story-preis', 'cp-col-pricing'
];

/** Spaltenfolge der Formatzeilen; die abgeschalteten Plattformspalten behalten ihren Platz */
const FORMAT_FOLGE = [
  'cp-col-plattform', 'cp-col-link', 'cp-col-follower', 'cp-col-engagement',
  'cp-col-views-12', 'cp-col-cpm-12', 'cp-col-views-30', 'cp-col-cpm-30',
  'cp-col-preis-stueck', 'cp-col-prognose-cpm-12', 'cp-col-prognose-cpm-30',
  'cp-col-link-klicks', 'cp-col-link-ctr',
  'cp-col-einladung',
  'cp-col-preis-video', 'cp-col-reichweite-story', 'cp-col-story-preis', 'cp-col-pricing'
];

export const BEREICH_SPALTEN = FORMATZEILEN_AKTIV ? FORMAT_FOLGE : PLATTFORM_FOLGE;

function plattformZellen(ctx, item, { hide, canWrite }) {
  const preis = (spalte, instagram, tiktok) => () => renderPlattformZelle(ctx, spalte, {
    instagram: renderPreisFreitextInhalt(ctx, item, instagram),
    tiktok: renderPreisFreitextInhalt(ctx, item, tiktok)
  }, { hide, klassen: 'cell-textarea' });

  const fenster = (n) => {
    const igViews = item[`ig_views_${n}`];
    const igOhneTrials = item.ig_stats?.ohne_trials?.[`views_${n}`];
    const ttViews = item[`tt_views_${n}`];
    return {
      [`cp-col-views-${n}`]: () => renderPlattformZelle(ctx, `cp-col-views-${n}`, {
        instagram: renderAutoViewsInhalt(igViews, beschreibeAusreisser(item.ig_stats, n), igOhneTrials),
        tiktok: renderAutoViewsInhalt(ttViews, beschreibeAusreisser(item.tt_stats, n, 'Video'))
      }, { hide, klassen: 'cell-textarea' }),
      [`cp-col-cpm-${n}`]: () => renderPlattformZelle(ctx, `cp-col-cpm-${n}`, {
        instagram: renderAutoCpmInhalt(ctx, igViews, igOhneTrials),
        tiktok: renderAutoCpmInhalt(ctx, ttViews)
      }, { hide, klassen: 'cell-textarea' })
    };
  };

  return {
    'cp-col-link': () => renderPlattformZelle(ctx, 'cp-col-link', {
      instagram: renderLinkInstagramInhalt(item, canWrite),
      tiktok: renderLinkTiktokInhalt(item, canWrite)
    }, { hide, mitIcon: true }),
    'cp-col-follower': () => renderPlattformZelle(ctx, 'cp-col-follower', {
      instagram: renderFollowerInhalt(ctx, item, 'follower_instagram'),
      tiktok: renderFollowerInhalt(ctx, item, 'follower_tiktok')
    }, { hide }),
    'cp-col-engagement': () => renderPlattformZelle(ctx, 'cp-col-engagement', {
      instagram: renderEngagementInhalt(item),
      tiktok: renderEngagementInhalt(item, tiktokEngagement(item))
    }, { hide }),
    ...fenster(12),
    ...fenster(30),
    'cp-col-preis-video': preis('cp-col-preis-video', 'preis_reels', 'preis_tiktok_video'),
    'cp-col-reichweite-story': () => renderPlattformZelle(ctx, 'cp-col-reichweite-story', {
      instagram: renderReichweiteStoryInhalt(item, canWrite)
    }, { hide, klassen: 'cell-textarea' }),
    'cp-col-story-preis': preis('cp-col-story-preis', 'preis_story', 'preis_tiktok_story'),
    'cp-col-pricing': preis('cp-col-pricing', 'pricing', 'pricing_tiktok')
  };
}

function formatZellen(ctx, item, { hide }) {
  return {
    'cp-col-einladung': () => renderEinladungZelle(ctx, item, { hide }),
    'cp-col-plattform': () => renderPlattformFormatZelle(ctx, item, { hide }),
    'cp-col-follower': () => renderFormatFollowerZelle(ctx, item, { hide }),
    'cp-col-engagement': () => renderFormatEngagementZelle(ctx, item, { hide }),
    'cp-col-views-12': () => renderFormatViewsZelle(ctx, item, 12, { hide }),
    'cp-col-views-30': () => renderFormatViewsZelle(ctx, item, 30, { hide }),
    'cp-col-preis-stueck': () => renderFormatPreisZelle(ctx, item, { hide }),
    'cp-col-prognose-cpm-12': () => renderFormatCpmZelle(ctx, item, 12, { hide }),
    'cp-col-prognose-cpm-30': () => renderFormatCpmZelle(ctx, item, 30, { hide }),
    'cp-col-link-klicks': () => renderFormatKlicksZelle(ctx, item, { hide }),
    'cp-col-link-ctr': () => renderFormatCtrZelle(ctx, item, { hide })
  };
}

const ENGAGEMENT_TITEL = 'Likes und Kommentare je Post. Instagram: geteilt durch Follower, zweite Zeile ohne Trial-Reels, wenn das Gate greift. TikTok: geteilt durch Views. Ohne Werbung, Posts jünger als 4 Tage und Ausreißer.';

/** Kopfzellen: [Label, Tooltip] je Spalte */
function kopfTexte({ tkpLabel }) {
  return {
    'cp-col-einladung': ['Einladung', 'Stand der Creator-Anfrage: eingeladen, Interesse oder kein Interesse'],
    'cp-col-plattform': ['Plattform', 'Profil-Link je Plattform, dazu die Formate. Stories: Stand der Insights, die der Creator schickt'],
    'cp-col-link': ['Link', ''],
    'cp-col-follower': ['Follower', ''],
    'cp-col-engagement': ['Engagement', ENGAGEMENT_TITEL],
    'cp-col-views-12': [SOURCING_SPALTEN_LABELS['cp-col-views-12'],
      `${viewsTooltip(12)}\nStories: Reichweite aus den Insights des Creators`],
    'cp-col-views-30': [SOURCING_SPALTEN_LABELS['cp-col-views-30'], viewsTooltip(30)],
    'cp-col-cpm-12': [SOURCING_SPALTEN_LABELS['cp-col-cpm-12'], reelsPreisTooltip(tkpLabel, 12)],
    'cp-col-cpm-30': [SOURCING_SPALTEN_LABELS['cp-col-cpm-30'], reelsPreisTooltip(tkpLabel, 30)],
    'cp-col-preis-stueck': ['Preis/Stück (intern)', 'Verhandelter Preis je Reel, Story oder Video. Kunden sehen ihn nicht.'],
    'cp-col-prognose-cpm-12': ['Prognose-CPM 12', 'Preis/Stück / Ø Views 12 × 1.000, bei Stories mit der Reichweite'],
    'cp-col-prognose-cpm-30': ['Prognose-CPM 30', 'Preis/Stück / Ø Views 30 × 1.000'],
    'cp-col-link-klicks': ['Ø Link-Klicks', 'Link-Klicks je Story aus den Insights des Creators'],
    'cp-col-link-ctr': ['Link-CTR', 'Link-Klicks / Reichweite der Story'],
    'cp-col-preis-video': ['Preis Video', 'Manuell gepflegt – der tatsächlich verhandelte Preis pro Video (Reel bzw. TikTok-Video)'],
    'cp-col-reichweite-story': ['Reichweite Story', 'Manuell gepflegt – Story-Reichweite liefert die Instagram-API für fremde Accounts nicht'],
    'cp-col-story-preis': ['Preis Story', 'Manuell gepflegt'],
    'cp-col-pricing': ['Gesamtpreis', 'Der verhandelte Gesamtpreis']
  };
}

/**
 * Kopfzellen des Bereichs, in derselben Folge wie die Zellen der Zeile.
 * @param {{hide: (col: string) => string, customAt: (col: string) => string, tkpLabel: string}} opts
 */
export function renderBereichKopf({ hide, customAt, tkpLabel }) {
  const texte = kopfTexte({ tkpLabel });
  return BEREICH_SPALTEN.map(col => {
    const [label, title] = texte[col];
    const titleAttr = title ? ` title="${escapeHtml(title)}"` : '';
    return `<th class="${col}" ${hide(col)}${titleAttr}>${escapeHtml(label)}</th>${customAt(col)}`;
  }).join('');
}

/**
 * Zellen des Bereichs samt eigener Spalten an ihren Ankern. Eine abgeschaltete
 * Plattformspalte steht als leere, versteckte Zelle da: ihre Eingabefelder stuenden
 * sonst doppelt in der Zeile (Profilabruf und Realtime greifen das erste Feld).
 * ctx.formatZeilen = false zeichnet die Plattformzeilen auch bei aktiven Formatzeilen.
 * @param {{hide: Function, vis: Function, customAt: Function, canWrite: boolean}} opts
 */
export function renderBereichZellen(ctx, item, { hide, vis, customAt, canWrite }) {
  const alt = plattformZellen(ctx, item, { hide, canWrite });
  if (!(ctx.formatZeilen ?? FORMATZEILEN_AKTIV)) {
    return PLATTFORM_FOLGE.map(col => `${alt[col]()}${customAt(col)}`).join('');
  }
  const neu = formatZellen(ctx, item, { hide });
  return FORMAT_FOLGE.map(col => {
    const zelle = neu[col]
      ? neu[col]()
      : (vis(col) ? alt[col]() : `<td class="${col}" style="display:none;"></td>`);
    return `${zelle}${customAt(col)}`;
  }).join('');
}
