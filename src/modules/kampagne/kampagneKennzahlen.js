// kampagneKennzahlen.js
// Kennzahlen der Kampagnenübersicht als drei Gruppen (Paper „Kampagne · 00 Übersicht · Produktionen ·
// Kennzahlen Entwurf 2 · Farbig & geteilt“): Budget, Verbrauch, Buchungen. Influencer rechnet mit dem
// Creator-Topf (creator_budget − VK), UGC mit der Budget-Overview wie die Auftragsdetails.
// Der Agenturanteil steht hier nicht (Renderer bleiben in EkVkAgencyFeeHelper.js). Der KSK-Anteil sitzt
// intern in der Gruppe Verbrauch neben dem offenen Budget.

import { CARD_HINTS } from '../../core/budget/cardHints.js';
import { KampagneUtils } from './KampagneUtils.js';

const FARBE = {
  blau: 'var(--blue-500)', blauHell: 'var(--blue-200)', blauText: 'var(--blue-700)',
  gruen: 'var(--green-500)', gruenText: 'var(--green-700)',
  grau: 'var(--gray-200)', dunkel: 'var(--gray-800)',
  bernstein: 'var(--amber-400)', bernsteinText: 'var(--amber-700)',
  warnung: 'var(--amber-500)', fehler: 'var(--red-500)', fehlerText: 'var(--red-700)'
};

const num = n => KampagneUtils.num(Math.round(n || 0));
const pct = (teil, ganz) => (ganz > 0 ? (teil / ganz) * 100 : 0);
const dezimal = v => v.toLocaleString('de-DE', { maximumFractionDigits: 1 });
const videos = n => (n === 1 ? '1 Video' : `${num(n)} Videos`);

/** data-Attribute am Wert, damit updateSummaryCardsDOM den Wert hochzählen kann. */
function zahlAttrs(key, zahl, format, gesamt) {
  const g = gesamt == null ? '' : ` data-summary-gesamt="${gesamt}"`;
  return `data-summary-value="${key}" data-summary-zahl="${Number(zahl) || 0}" data-summary-format="${format}"${g}`;
}

function euroWert(fmt, key, label, zahl, extra = {}) {
  return { label, wert: fmt(zahl), attrs: zahlAttrs(key, zahl, 'euro'), ...extra };
}

function verbrauchStatus(benutzt, gesamt) {
  if (gesamt <= 0) return null;
  if (benutzt > gesamt) return { text: 'Überschritten', ton: 'fehler' };
  if (benutzt >= gesamt * 0.9) return { text: 'Fast ausgeschöpft', ton: 'warnung' };
  return { text: 'Im Rahmen', ton: 'erfolg' };
}

/** Balken „ausgegeben | noch frei“; über dem Topf rot mit dem Betrag drüber. */
function verbrauchBalken(fmt, benutzt, gesamt, wort) {
  const frei = gesamt - benutzt;
  const status = verbrauchStatus(benutzt, gesamt);
  const farbe = status?.ton === 'fehler' ? FARBE.fehler : status?.ton === 'warnung' ? FARBE.warnung : FARBE.gruen;
  const anteil = Math.min(100, pct(benutzt, gesamt));
  return {
    label: `${Math.round(anteil)} % ${wort}`,
    segmente: [{ farbe, anteil }, { farbe: FARBE.grau, anteil: 100 - anteil }],
    legende: [
      { farbe, wert: fmt(benutzt), wertFarbe: status?.ton === 'fehler' ? FARBE.fehlerText : FARBE.gruenText, text: wort },
      frei < 0
        ? { farbe: FARBE.fehler, wert: fmt(-frei), wertFarbe: FARBE.fehlerText, text: 'drüber' }
        : { farbe: FARBE.grau, wert: fmt(frei), text: 'noch frei' }
    ]
  };
}

/** KSK-Topf aus den Auftragsdetails (Paper „KSK-Anteil“). Nur intern: das ist Kalkulationswissen. */
function kskKachel(kskTopf, { fmt, hint }) {
  const hatTopf = kskTopf > 0;
  return euroWert(fmt, 'ksk-anteil', 'KSK-Anteil', kskTopf, {
    hint: hint(CARD_HINTS.ksk),
    wert: hatTopf ? fmt(kskTopf) : '–',
    sub: hatTopf ? CARD_HINTS.ksk.hint : 'kein KSK-Topf im Auftrag'
  });
}

function buchungen({ usedVideos, totalVideos, usedCreators, totalCreators, hint }) {
  const fehlen = Math.max(0, totalVideos - usedVideos);
  const offeneCreator = Math.max(0, totalCreators - usedCreators);
  const anteil = totalVideos > 0 ? Math.min(100, pct(usedVideos, totalVideos)) : 0;
  let status = null;
  if (totalVideos > 0) {
    status = fehlen ? { text: `${videos(fehlen)} ${fehlen === 1 ? 'fehlt' : 'fehlen'}`, ton: 'warnung' } : { text: 'Vollständig', ton: 'erfolg' };
  }
  return {
    key: 'buchungen', titel: 'Buchungen', frage: 'Wie weit ist die Besetzung?', status,
    haupt: {
      label: 'Gebuchte Videos', hint: hint(CARD_HINTS.videos),
      wert: `${num(usedVideos)} von ${num(totalVideos)}`,
      attrs: zahlAttrs('videos', usedVideos, 'von', totalVideos),
      sub: 'Videos sind schon gebucht',
      balken: {
        label: `${num(usedVideos)} von ${num(totalVideos)} Videos gebucht`,
        segmente: [{ farbe: FARBE.dunkel, anteil }, { farbe: FARBE.bernstein, anteil: 100 - anteil }],
        legende: [
          { farbe: FARBE.dunkel, wert: videos(usedVideos), text: 'gebucht' },
          ...(fehlen ? [{ farbe: FARBE.bernstein, wert: videos(fehlen), wertFarbe: FARBE.bernsteinText, text: 'fehlen noch' }] : [])
        ]
      }
    },
    neben: [
      {
        label: 'Gebuchte Creator', hint: hint(CARD_HINTS.creators),
        wert: `${num(usedCreators)} von ${num(totalCreators)}`,
        attrs: zahlAttrs('creators', usedCreators, 'von', totalCreators),
        sub: offeneCreator ? `${num(offeneCreator)} Creator noch offen` : 'alle Creator gebucht',
        subTon: offeneCreator ? 'warnung' : undefined
      },
      {
        label: 'Videos je Creator', hint: hint(CARD_HINTS.videosJeCreator),
        wert: usedCreators ? dezimal(usedVideos / usedCreators) : '–',
        sub: usedCreators ? `${videos(usedVideos)} ÷ ${num(usedCreators)} Creator` : 'noch kein Creator gebucht'
      }
    ]
  };
}

function influencerGruppen(w, { fmt, hint, canSeePricing }) {
  const { volumen, totalBudget, usedBudget, extraKosten } = w;
  const offen = totalBudget - usedBudget;
  const rest = Math.max(0, volumen - totalBudget);
  const creatorAnteil = volumen > 0 ? Math.min(100, pct(totalBudget, volumen)) : 100;
  const b = buchungen({ ...w, hint });
  return [
    {
      key: 'budget', titel: 'Budget', frage: 'Wie viel steht zur Verfügung?',
      status: totalBudget > 0 ? { text: 'Steht fest', ton: 'info' } : { text: 'Noch offen', ton: 'warnung' },
      haupt: euroWert(fmt, 'total-budget', 'Creatorbudget', totalBudget, {
        hint: hint(CARD_HINTS.creatorbudget),
        sub: `von ${fmt(volumen)} Auftrag gehen an Creator`,
        balken: {
          label: `${Math.round(creatorAnteil)} % des Auftrags für Creator`,
          segmente: [{ farbe: FARBE.blau, anteil: creatorAnteil }, { farbe: FARBE.blauHell, anteil: 100 - creatorAnteil }],
          legende: [
            { farbe: FARBE.blau, wert: fmt(totalBudget), wertFarbe: FARBE.blauText, text: 'für Creator' },
            ...(rest > 0 ? [{ farbe: FARBE.blauHell, wert: fmt(rest), text: 'Rest vom Auftrag' }] : [])
          ]
        }
      }),
      neben: [
        euroWert(fmt, 'gesamt-netto', 'Gesamt Nettobetrag', volumen, { hint: hint(CARD_HINTS.volumen), sub: 'beauftragt' }),
        euroWert(fmt, 'extra-kosten-vk', 'Extra Kosten', extraKosten, { hint: hint(CARD_HINTS.zusatz), sub: 'reserviert, mindert den Rest' })
      ]
    },
    {
      key: 'verbrauch', titel: 'Verbrauch', frage: 'Wie viel ist schon gebucht?', status: verbrauchStatus(usedBudget, totalBudget),
      haupt: euroWert(fmt, 'spent-budget', 'Verbrauchtes Creatorbudget', usedBudget, {
        hint: hint(CARD_HINTS.verbrauchtCreator),
        sub: `von ${fmt(totalBudget)} Creatorbudget schon ausgegeben`,
        balken: verbrauchBalken(fmt, usedBudget, totalBudget, 'ausgegeben')
      }),
      neben: [
        euroWert(fmt, 'open-budget', 'Offenes Creator Budget', offen, {
          hint: hint(CARD_HINTS.offenCreator),
          sub: totalBudget > 0 ? `${Math.max(0, Math.round(pct(offen, totalBudget)))} % noch frei` : 'kein Creatorbudget',
          subTon: offen < 0 ? 'fehler' : undefined
        }),
        ...(canSeePricing ? [kskKachel(w.kskTopf, { fmt, hint })] : [])
      ]
    },
    b
  ];
}

function ugcGruppen(w, { fmt, hint, canSeePricing }) {
  const o = w.overview;
  const volumen = o.auftragsvolumen || 0;
  const verplanbar = o.spendableBudget ?? volumen;
  const extras = Math.max(0, volumen - verplanbar);
  const verbraucht = o.verbrauchtesBudget || 0;
  const frei = o.verfuegbaresBudget || 0;
  const vkOhneEk = canSeePricing ? (o.vkOhneEk || 0) : 0;
  const anteilVerplanbar = volumen > 0 ? Math.min(100, pct(verplanbar, volumen)) : 100;
  const b = buchungen({ ...w, hint });
  return [
    {
      key: 'budget', titel: 'Budget', frage: 'Wie viel steht zur Verfügung?',
      status: volumen > 0 ? { text: 'Steht fest', ton: 'info' } : { text: 'Noch offen', ton: 'warnung' },
      haupt: euroWert(fmt, 'gesamt-netto', 'Auftragsvolumen', volumen, {
        hint: hint(CARD_HINTS.volumen),
        sub: extras > 0 ? `davon ${fmt(extras)} für Zusatzleistungen reserviert` : 'Nettobetrag des Auftrags',
        balken: {
          label: `${Math.round(anteilVerplanbar)} % verplanbar`,
          segmente: [{ farbe: FARBE.blau, anteil: anteilVerplanbar }, { farbe: FARBE.blauHell, anteil: 100 - anteilVerplanbar }],
          legende: [
            { farbe: FARBE.blau, wert: fmt(verplanbar), wertFarbe: FARBE.blauText, text: 'verplanbar' },
            ...(extras > 0 ? [{ farbe: FARBE.blauHell, wert: fmt(extras), text: 'Zusatzleistungen' }] : [])
          ]
        }
      }),
      neben: [
        ...(canSeePricing ? [euroWert(fmt, 'creator-anteil', 'Creator-Anteil', o.creatorAnteil || 0, { hint: hint(CARD_HINTS.creator), sub: 'Σ Einkaufspreise der Videos' })] : []),
        euroWert(fmt, 'extra-kosten-vk', 'Zusatzkosten', o.extraKostenVkSum || 0, { hint: hint(CARD_HINTS.zusatz), sub: 'Reise, Lizenzen, Tools, Versand' })
      ]
    },
    {
      key: 'verbrauch', titel: 'Verbrauch', frage: 'Wie viel ist schon gebucht?', status: verbrauchStatus(verbraucht, verplanbar),
      haupt: euroWert(fmt, 'spent-budget', 'Verbrauchtes Budget', verbraucht, {
        hint: hint(CARD_HINTS.verbraucht),
        sub: vkOhneEk > 0
          ? `davon ${fmt(vkOhneEk)} Verkaufspreis ohne Einkauf`
          : `von ${fmt(verplanbar)} Budget schon gebucht`,
        balken: verbrauchBalken(fmt, verbraucht, verplanbar, 'gebucht')
      }),
      neben: [
        euroWert(fmt, 'open-budget', 'Verfügbares Budget', frei, {
          hint: hint(CARD_HINTS.verfuegbar),
          sub: verplanbar > 0 ? `${Math.max(0, Math.round(pct(frei, verplanbar)))} % noch frei` : 'kein Budget',
          subTon: frei < 0 ? 'fehler' : undefined
        }),
        ...(canSeePricing ? [kskKachel(w.kskTopf, { fmt, hint })] : [])
      ]
    },
    b
  ];
}

/**
 * @param {object} werte - volumen, totalBudget, usedBudget, extraKosten, usedVideos, totalVideos,
 *   usedCreators, totalCreators, kskTopf; bei UGC zusätzlich `overview` (calculateBudgetOverview)
 * @param {{ fmt: (n: number) => string, canSeePricing: boolean }} opts
 * @returns {import('../../core/components/KennzahlGruppen.js').Gruppe[]}
 */
export function kampagneKennzahlGruppen(werte, { fmt, canSeePricing }) {
  // Formel-Tooltips nur intern: die Zusammensetzung ist Kalkulationswissen
  const hint = h => (canSeePricing ? h || null : null);
  return werte.overview
    ? ugcGruppen(werte, { fmt, hint, canSeePricing })
    : influencerGruppen(werte, { fmt, hint, canSeePricing });
}
