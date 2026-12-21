// Wächter für ADR 0098: Der Standard einer Spalte gilt nur, solange niemand sie
// umgeschaltet hat. Ändert ein Update den Standard einer bestehenden Spalte, kippt
// die Ansicht in jedem Datensatz ohne Eintrag. Genau das hat früher eigene
// Einstellungen scheinbar „zurückgesetzt“.
//
// Neue Spalte: hier in `sichtbar` oder `versteckt` eintragen, Standard frei wählbar.
// Bestehende Spalte umstellen: nur mit Migration, die für Datensätze ohne Eintrag
// den alten Stand festschreibt (Muster: Masterliste-Backfill in
// supabase/migrations/20270113_spalten_sichtbarkeit_patchen.sql).

import { describe, expect, it } from 'vitest';
import { getDefaultColumnIds, isColumnPreferredVisible } from '../modules/kampagne/columns/ColumnRegistry.js';
import { STRATEGIE_FIXED_COLUMNS, isFixedColumnVisible } from '../modules/strategie/strategieColumns.js';
import { SOURCING_SPALTEN } from '../modules/creator-auswahl/sourcingSpaltenKatalog.js';
import { STANDARD_VERSTECKT_BEIM_LESEN } from '../modules/creator-auswahl/sourcingSpaltenSichtbarkeit.js';
import { MASTERLISTE_SPALTEN, spalteSichtbar } from '../modules/creator/masterliste.js';

const EINGEFROREN = {
  kooperation: {
    sichtbar: [
      'col-nr', 'col-creator', 'col-status', 'col-vertrag', 'col-produkt', 'col-content-format',
      'col-anzahl-videos', 'col-video-name', 'col-ek-video', 'col-vk-video', 'col-extra-kosten',
      'col-idee-strategie', 'col-skript', 'col-video-content-deadline', 'col-posting-datum',
      'col-upload-feedback', 'col-freigabe', 'col-link-live', 'col-actions'
    ],
    versteckt: [
      'col-koop-name', 'col-tags', 'col-nutzungsrechte', 'col-start-datum', 'col-video-nr',
      'col-video-script-deadline', 'col-video-typ', 'col-thema', 'col-organic-paid',
      'col-lieferadresse', 'col-telefon', 'col-paket-tracking', 'col-drehort', 'col-link-skript',
      'col-skript-freigegeben', 'col-link-content', 'col-stills',
      'col-feedback-cj-1', 'col-feedback-kunde-1', 'col-feedback-cj-2', 'col-feedback-kunde-2',
      'col-feedback-cj-3', 'col-feedback-kunde-3',
      'col-caption', 'col-finale-version', 'col-stats-views', 'col-stats-likes', 'col-stats-comments'
    ]
  },
  // Persona, Dauer, Prio, Status und Umsetzen sind mit Entwurf O4 bewusst ohne
  // Backfill ausgeblendet: Die neue Tabelle soll überall gelten. Wer eine davon
  // ausdrücklich eingeblendet hat (show:fixed:…), behält sie.
  konzept: {
    sichtbar: ['creator', 'konzept', 'hook', 'beschreibung', 'produkt', 'kundenfeedback', 'entscheidung'],
    versteckt: [
      'umsetzungsvorgabe', 'kundenadaption', 'transkript', 'caption', 'anmerkung',
      'bild', 'plattform', 'persona', 'dauer', 'prio', 'status', 'umgesetzt'
    ]
  },
  casting: {
    sichtbar: [
      'cp-col-drag', 'cp-col-name', 'cp-col-plattform', 'cp-col-link', 'cp-col-follower',
      'cp-col-engagement', 'cp-col-views-12', 'cp-col-cpm-12', 'cp-col-views-30', 'cp-col-cpm-30',
      'cp-col-preis-stueck', 'cp-col-prognose-cpm-12', 'cp-col-prognose-cpm-30', 'cp-col-link-klicks',
      'cp-col-link-ctr', 'cp-col-einladung', 'cp-col-preis-video', 'cp-col-reichweite-story',
      'cp-col-story-preis', 'cp-col-pricing', 'cp-col-notiz', 'cp-col-kunden-feedback', 'cp-col-feedback',
      'cp-col-status', 'cp-col-location', 'cp-col-mail', 'cp-col-typ', 'cp-col-ek', 'cp-col-vk',
      'cp-col-actions',
      // neu (Creator-Angebot, intern): ohne Eintrag sichtbar, nur fürs Team
      'cp-col-angebot-intern'
    ],
    versteckt: []
  },
  masterliste: {
    sichtbar: [
      'ml-col-ig', 'ml-col-follower-ig', 'ml-col-engagement', 'ml-col-tt', 'ml-col-follower-tt',
      'ml-col-ort', 'ml-col-branchen', 'ml-col-feedback'
    ],
    versteckt: ['ml-col-art', 'ml-col-sprachen', 'ml-col-mail', 'ml-col-telefon']
  }
};

const KONZEPT_OHNE_FUNNEL = STRATEGIE_FIXED_COLUMNS.map(col => col.key).filter(key => key !== 'funnel');

const AKTUELL = {
  kooperation: { keys: getDefaultColumnIds(), sichtbar: (key) => isColumnPreferredVisible(key, []) },
  konzept: { keys: KONZEPT_OHNE_FUNNEL, sichtbar: (key) => isFixedColumnVisible([], key, null) },
  casting: { keys: SOURCING_SPALTEN, sichtbar: (key) => !STANDARD_VERSTECKT_BEIM_LESEN.has(key) },
  masterliste: {
    keys: MASTERLISTE_SPALTEN.filter(col => !col.fixed).map(col => col.key),
    sichtbar: (key) => spalteSichtbar([], key)
  }
};

describe('Spalten-Standards sind eingefroren (ADR 0098)', () => {
  for (const [tabelle, { sichtbar, versteckt }] of Object.entries(EINGEFROREN)) {
    it(`${tabelle}: bestehende Spalten behalten ihren Standard`, () => {
      const { sichtbar: istSichtbar } = AKTUELL[tabelle];
      for (const key of sichtbar) {
        expect(istSichtbar(key), `${tabelle}/${key} war standardmäßig sichtbar. Umstellen nur mit Migration, siehe Kopf dieser Datei.`).toBe(true);
      }
      for (const key of versteckt) {
        expect(istSichtbar(key), `${tabelle}/${key} war standardmäßig ausgeblendet. Umstellen nur mit Migration, siehe Kopf dieser Datei.`).toBe(false);
      }
    });

    it(`${tabelle}: neue Spalten sind hier eingetragen`, () => {
      const bekannt = new Set([...sichtbar, ...versteckt]);
      const neu = AKTUELL[tabelle].keys.filter(key => !bekannt.has(key));
      expect(neu, `Neue Spalten in ${tabelle}: in EINGEFROREN eintragen (sichtbar oder versteckt).`).toEqual([]);
    });
  }

  it('konzept: Funnel-Stufe folgt weiter dem Konzept-Kontext', () => {
    expect(isFixedColumnVisible([], 'funnel', { funnelStandardSichtbar: true })).toBe(true);
    expect(isFixedColumnVisible([], 'funnel', { funnelStandardSichtbar: false })).toBe(false);
  });
});
