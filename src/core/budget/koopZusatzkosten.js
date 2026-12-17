// koopZusatzkosten.js
// Reine Rechnung fuer den Zusatzkosten-Sync Rechnung -> Kooperation (ADR 0100).
// Zusatzkosten der Kooperation = Summe ueber alle ihre Creatorrechnungen.
// Brutto-Zusatzkosten sind durchlaufender Posten: sie zaehlen voll, ohne
// USt-Rueckrechnung, und tragen keine USt. Netto-Zusatzkosten bekommen den
// Satz der jeweiligen Seite.

const UST_SATZ_DEFAULT = 19;
const STANDARD_SAETZE = [19, 7, 0];

function betrag(value) {
  const n = parseFloat(value);
  return Number.isFinite(n) ? n : 0;
}

function round2(value) {
  return Math.round(value * 100) / 100;
}

function koopKsk(koop) {
  return koop?.ksk_selbstzahler ? betrag(koop?.ksk_betrag) : 0;
}

// Die gespeicherte USt enthaelt die USt auf Netto-Zusatzkosten, aber nicht auf
// Brutto-Zusatzkosten. Der echte Satz liegt also zwischen ust/(basis+zusatz)
// und ust/basis. Ein Standardsatz in diesem Intervall gewinnt, sonst der
// naechstgelegene Wert. So driftet der Satz bei wiederholtem Sync nicht.
function satzAusGespeicherterUst(ust, basis, zusatz) {
  if (!Number.isFinite(ust) || basis + zusatz <= 0) return UST_SATZ_DEFAULT;
  if (ust === 0) return 0;
  const min = (ust / (basis + zusatz)) * 100;
  const max = basis > 0 ? (ust / basis) * 100 : Infinity;
  const imIntervall = STANDARD_SAETZE.find(s => s >= min - 0.05 && s <= max + 0.05);
  if (imIntervall != null) return imIntervall;
  return STANDARD_SAETZE.reduce((best, s) => (Math.abs(s - min) < Math.abs(best - min) ? s : best));
}

export function ekUstSatz(koop, ustProzent) {
  const direct = parseFloat(ustProzent);
  if (Number.isFinite(direct) && direct >= 0) return direct;

  // Basis inkl. KSK-Aufschlag, da einkaufspreis_ust den KSK-Anteil enthaelt
  return satzAusGespeicherterUst(
    parseFloat(koop?.einkaufspreis_ust),
    betrag(koop?.einkaufspreis_netto) + koopKsk(koop),
    betrag(koop?.einkaufspreis_zusatzkosten)
  );
}

export function vkUstSatz(koop) {
  return satzAusGespeicherterUst(
    parseFloat(koop?.verkaufspreis_ust),
    betrag(koop?.verkaufspreis_netto),
    betrag(koop?.verkaufspreis_zusatzkosten)
  );
}

/** Summe der Rechnungs-Zusatzkosten, getrennt nach netto und brutto erfasst. */
export function zusatzAusRechnungen(rechnungen = []) {
  return (rechnungen || []).reduce((acc, r) => {
    const z = betrag(r?.zusatzkosten);
    if (r?.zusatzkosten_brutto === true) acc.brutto += z;
    else acc.netto += z;
    return acc;
  }, { netto: 0, brutto: 0 });
}

export function hatZusatzkosten(zusatz) {
  return (zusatz?.netto || 0) !== 0 || (zusatz?.brutto || 0) !== 0;
}

function preisBlock(netto, zusatz, ustSatz, ksk = 0) {
  // ksk = KSK-Selbstzahler-Aufschlag (nur EK-Seite): Teil des Entgelts,
  // gehoert in USt-Basis und Gesamtsumme
  const steuerbar = netto + zusatz.netto + ksk;
  const ust = round2(steuerbar * ((ustSatz || 0) / 100));
  return {
    zusatz: round2(zusatz.netto + zusatz.brutto),
    ust,
    gesamt: round2(steuerbar + ust + zusatz.brutto),
  };
}

/**
 * Neue EK-/VK-Felder der Kooperation fuer die Zusatzkosten aller Rechnungen.
 * @returns {{ ek: object, vk: object, ekUstSatz: number, vkUstSatz: number }}
 */
export function berechneKoopZusatzkosten(koop, zusatz, ustProzent) {
  const ekSatz = ekUstSatz(koop, ustProzent);
  const vkSatz = vkUstSatz(koop);
  const ek = preisBlock(betrag(koop?.einkaufspreis_netto), zusatz, ekSatz, koopKsk(koop));
  const vk = preisBlock(betrag(koop?.verkaufspreis_netto), zusatz, vkSatz);
  return {
    ek: {
      einkaufspreis_zusatzkosten: ek.zusatz,
      einkaufspreis_ust: ek.ust,
      einkaufspreis_gesamt: ek.gesamt,
    },
    vk: {
      verkaufspreis_zusatzkosten: vk.zusatz,
      verkaufspreis_ust: vk.ust,
      verkaufspreis_gesamt: vk.gesamt,
    },
    ekUstSatz: ekSatz,
    vkUstSatz: vkSatz,
  };
}
