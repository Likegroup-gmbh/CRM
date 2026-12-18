// sourcingSpaltenKatalog.js
// Standardspalten der Casting-Tabelle: Reihenfolge, Anker, Labels, abgeschaltete und TikTok-Spalten

/**
 * Das 30er-Fenster (Ø Views 30, Prognose-CPM 30, Preis 30 in der Detailansicht, Views im
 * Abruf-Toast) ist vorerst nirgends sichtbar. Abruf, Berechnung und DB-Felder (ig_views_30,
 * cpm_ig_30, tt_views_30) laufen unverändert weiter. `true` blendet alles wieder ein.
 */
export const FENSTER_30_SICHTBAR = false;

/** Standardspalten des 30er-Fensters, die mit dem Schalter verschwinden (Preis 30 ist ohnehin aus) */
const FENSTER_30_SPALTEN = ['cp-col-views-30', 'cp-col-prognose-cpm-30'];

/**
 * Views fuer Toast und Anzeige: mit 30er-Fenster der belastbarere 30er-Schnitt (reicht
 * es dafuer nicht, der 12er), sonst nur der 12er.
 */
export function sichtbareViews(views30, views12) {
  return FENSTER_30_SICHTBAR ? views30 ?? views12 : views12;
}

/**
 * Spalten, die projektweit abgeschaltet sind: sie werden weder gerendert noch
 * im Sichtbarkeits-Drawer angeboten. Zell-Markup und DB-Felder bleiben
 * erhalten - einen Eintrag hier entfernen und die Spalte ist wieder da.
 *
 * Link, TKP-Preis 12/30, Preis Video, Reichweite Story, Preis Story und Gesamtpreis
 * sind in den Formatzeilen aufgegangen (Plattform, Preis/Stück, Prognose-CPM).
 * Einladung ist ausgeblendet (Stand der Creator-Anfrage), Zelle und Daten bleiben.
 */
export const DEAKTIVIERTE_SPALTEN = [
  'cp-col-einladung',
  'cp-col-ek', 'cp-col-vk',
  'cp-col-link', 'cp-col-cpm-12', 'cp-col-cpm-30',
  'cp-col-preis-video', 'cp-col-reichweite-story', 'cp-col-story-preis', 'cp-col-pricing',
  ...(FENSTER_30_SICHTBAR ? [] : FENSTER_30_SPALTEN)
];

/** TikTok-Spalten, in reinen Instagram- und UGC-Listen ausgeblendet */
export const TIKTOK_SPALTEN = [
  'cp-col-link-tt', 'cp-col-follower-tt', 'cp-col-engagement-tt',
  'cp-col-views-tt-12', 'cp-col-cpm-tt-12', 'cp-col-views-tt-30', 'cp-col-cpm-tt-30',
  'cp-col-preis-tt-video', 'cp-col-preis-tt-story', 'cp-col-pricing-tt'
];

/**
 * TikTok-Zeilen fuer die Werte des Profilabrufs (ADR 0083). Gespeicherte Listen
 * ohne TikTok kennen sie noch nicht, siehe migrateHiddenColumns.
 */
export const TIKTOK_ABRUF_ZEILEN = [
  'cp-col-engagement-tt',
  'cp-col-views-tt-12', 'cp-col-cpm-tt-12', 'cp-col-views-tt-30', 'cp-col-cpm-tt-30'
];

/**
 * Basiszeilen je Plattform: Link, Follower und Engagement. Hat ein Eintrag einen Link der
 * Plattform, zeigt die Tabelle sie, auch wenn das Preset der Liste sie ausblendet.
 */
export const BASIS_ZEILEN = Object.freeze({
  instagram: ['cp-col-link-ig', 'cp-col-follower-ig', 'cp-col-engagement-ig'],
  tiktok: ['cp-col-link-tt', 'cp-col-follower-tt', 'cp-col-engagement-tt']
});

/**
 * Gemeinsame Spalten mit gestapelten Plattformzeilen (Instagram oben, TikTok
 * darunter). Der Schluessel der Spalte steht fuer Reihenfolge, Anker eigener
 * Spalten und den Spalten-Toggle. Die Zeilen-Schluessel sind die alten
 * Plattform-Spalten: sie stehen weiter in hidden_columns und werden von den
 * Presets (sourcingSpaltenPreset) gesetzt, ein Eintrag blendet nur diese Zeile aus.
 */
export const PLATTFORM_ZEILEN = {
  'cp-col-plattform': [
    { plattform: 'instagram', key: 'cp-col-link-ig' },
    { plattform: 'tiktok', key: 'cp-col-link-tt' }
  ],
  'cp-col-link': [
    { plattform: 'instagram', key: 'cp-col-link-ig' },
    { plattform: 'tiktok', key: 'cp-col-link-tt' }
  ],
  'cp-col-follower': [
    { plattform: 'instagram', key: 'cp-col-follower-ig' },
    { plattform: 'tiktok', key: 'cp-col-follower-tt' }
  ],
  'cp-col-engagement': [
    { plattform: 'instagram', key: 'cp-col-engagement-ig' },
    { plattform: 'tiktok', key: 'cp-col-engagement-tt' }
  ],
  'cp-col-views-12': [
    { plattform: 'instagram', key: 'cp-col-views-ig-12' },
    { plattform: 'tiktok', key: 'cp-col-views-tt-12' }
  ],
  'cp-col-cpm-12': [
    { plattform: 'instagram', key: 'cp-col-cpm-ig-12' },
    { plattform: 'tiktok', key: 'cp-col-cpm-tt-12' }
  ],
  'cp-col-views-30': [
    { plattform: 'instagram', key: 'cp-col-views-ig-30' },
    { plattform: 'tiktok', key: 'cp-col-views-tt-30' }
  ],
  'cp-col-cpm-30': [
    { plattform: 'instagram', key: 'cp-col-cpm-ig-30' },
    { plattform: 'tiktok', key: 'cp-col-cpm-tt-30' }
  ],
  'cp-col-preis-video': [
    { plattform: 'instagram', key: 'cp-col-preis-reels' },
    { plattform: 'tiktok', key: 'cp-col-preis-tt-video' }
  ],
  'cp-col-story-preis': [
    { plattform: 'instagram', key: 'cp-col-preis-story' },
    { plattform: 'tiktok', key: 'cp-col-preis-tt-story' }
  ],
  'cp-col-pricing': [
    { plattform: 'instagram', key: 'cp-col-pricing-ig' },
    { plattform: 'tiktok', key: 'cp-col-pricing-tt' }
  ]
};

/**
 * Reine Instagram-Spalten. Schluessel der Spalte und der Zeile sind dieselben;
 * in Listen mit TikTok steht darunter eine leere TikTok-Zeile, damit die
 * Hoehe zu den gestapelten Spalten passt.
 */
export const INSTAGRAM_SPALTEN = ['cp-col-reichweite-story'];

/**
 * Alte Anker eigener Spalten auf die gemeinsame Spalte, in der sie aufgegangen
 * sind. Gespeicherte custom_column_order-Eintraege nennen noch die alten Namen,
 * und aus der Zeit des 8er-Fensters stehen dort noch die 8er-Keys.
 */
export const ANKER_ALIASE = {
  'cp-col-link-ig': 'cp-col-link',
  'cp-col-link-tt': 'cp-col-link',
  'cp-col-follower-ig': 'cp-col-follower',
  'cp-col-follower-tt': 'cp-col-follower',
  'cp-col-engagement-ig': 'cp-col-engagement',
  'cp-col-cpm-8': 'cp-col-cpm-12',
  'cp-col-cpm-ig-8': 'cp-col-cpm-12',
  'cp-col-cpm-ig-30': 'cp-col-cpm-30',
  'cp-col-preis-reels': 'cp-col-preis-video',
  'cp-col-preis-tt-video': 'cp-col-preis-video',
  'cp-col-preis-story': 'cp-col-story-preis',
  'cp-col-preis-tt-story': 'cp-col-story-preis'
};

/**
 * Alle Standardspalten in Renderreihenfolge. Hinter dem Namen steht der CPM-Block:
 * Plattform, Follower, Engagement, Views, Preis/Stück, Prognose-CPM, Link-Klicks und
 * Link-CTR (je Format, castingFormate.js; Follower und Engagement je Plattform).
 *
 * Dahinter Warum passend?, Creator-Angebot (intern), Kundenentscheidung, Buchungsstatus,
 * Rückmeldung Kunde, Location und Mail; Creator Art (standardmaessig ausgeblendet) steht
 * dahinter. Die abgeschalteten Spalten (DEAKTIVIERTE_SPALTEN, u. a. Einladung) behalten ihren Platz.
 */
export const SOURCING_SPALTEN = [
  'cp-col-drag', 'cp-col-name',
  'cp-col-plattform', 'cp-col-link', 'cp-col-follower', 'cp-col-engagement',
  'cp-col-views-12', 'cp-col-cpm-12', 'cp-col-views-30', 'cp-col-cpm-30',
  'cp-col-preis-stueck', 'cp-col-prognose-cpm-12', 'cp-col-prognose-cpm-30',
  'cp-col-link-klicks', 'cp-col-link-ctr',
  'cp-col-einladung',
  'cp-col-preis-video',
  'cp-col-reichweite-story', 'cp-col-story-preis',
  'cp-col-pricing', 'cp-col-notiz', 'cp-col-angebot-intern', 'cp-col-kunden-feedback', 'cp-col-status',
  'cp-col-feedback', 'cp-col-location', 'cp-col-mail', 'cp-col-typ',
  'cp-col-ek', 'cp-col-vk',
  'cp-col-actions'
];

/**
 * Standardspalten, hinter denen eine eigene Spalte verankert werden darf.
 * Die linken Sticky-Spalten fehlen bewusst: dort wuerden die festen
 * left-Offsets aus dem CSS brechen. Die Aktionen bleiben immer ganz rechts.
 */
export const SOURCING_ANKER_SPALTEN = SOURCING_SPALTEN.filter(
  col => !['cp-col-drag', 'cp-col-name', 'cp-col-actions'].includes(col)
);

/**
 * Anzeigenamen der Standardspalten. Eine Quelle fuer Drawer, Positionsmenue
 * und Tooltips – Reihenfolge kommt aus SOURCING_SPALTEN.
 * Drag, Name und Aktionen fehlen bewusst: die sind immer sichtbar bzw. nicht
 * als Anker nutzbar.
 */
export const SOURCING_SPALTEN_LABELS = {
  'cp-col-einladung': 'Einladung (nur intern)',
  'cp-col-plattform': 'Plattform',
  'cp-col-preis-stueck': 'Preis/Stück (intern)',
  'cp-col-prognose-cpm-12': 'Prognose-CPM 12',
  'cp-col-prognose-cpm-30': 'Prognose-CPM 30',
  'cp-col-link-klicks': 'Ø Link-Klicks',
  'cp-col-link-ctr': 'Link-CTR',
  'cp-col-notiz': 'Warum passend?',
  'cp-col-angebot-intern': 'Creator-Angebot (intern)',
  'cp-col-typ': 'Creator Art',
  'cp-col-status': 'Buchungsstatus',
  'cp-col-kunden-feedback': 'Kundenentscheidung',
  'cp-col-location': 'Location',
  'cp-col-mail': 'Mail (nur intern)',
  'cp-col-link': 'Link',
  'cp-col-follower': 'Follower',
  'cp-col-engagement': 'Engagement',
  'cp-col-views-12': 'Ø Views 12 / Reichweite',
  'cp-col-cpm-12': 'Preis 12 Videos',
  'cp-col-views-30': 'Ø Views 30',
  'cp-col-cpm-30': 'Preis 30 Videos',
  'cp-col-preis-video': 'Preis Video',
  'cp-col-reichweite-story': 'Reichweite Story (Instagram)',
  'cp-col-story-preis': 'Preis Story',
  'cp-col-pricing': 'Gesamtpreis',
  'cp-col-ek': 'EK (Einkaufspreis)',
  'cp-col-vk': 'VK (Verkaufspreis)',
  'cp-col-feedback': 'Rückmeldung Kunde'
};
