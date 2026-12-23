// volumenAbweichung.js
// Findet Auftraege, deren Kampagnen ein anderes Volumen tragen als der
// Auftrag selbst. Auftragsdetails lesen auftrag.nettobetrag, die Kampagne
// ihre Kopie kampagne.volumen. Weichen beide ab, zeigen die Seiten
// verschiedene Budgets (Telekom AOC: 225.000 € gegen 240.000 €).
//
// Kampagnen ohne Volumen zaehlen als 0. Haben alle Kampagnen kein Volumen,
// nutzt die Kampagne den Auftrag und es gibt nichts abzugleichen.

import { calculateBudgetOverview } from './calculateBudgetOverview.js';

const TOLERANZ = 0.01;

function betrag(v) {
  return parseFloat(v) || 0;
}

function gruppiere(liste, key) {
  const map = new Map();
  liste.forEach(x => {
    const k = x?.[key];
    if (!k) return;
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(x);
  });
  return map;
}

// Freier Betrag wie auf Auftragsdetails: UGC ueber die Budget-Overview,
// Influencer als Creator-Budget minus VK. Negativ = ueberbucht (ADR 0007).
function freierBetrag(overview) {
  return overview.variant === 'ugc'
    ? overview.verfuegbaresBudget
    : overview.totalBudget - overview.usedVkBudget;
}

/**
 * @param {object} params
 * @param {Array} params.auftraege
 * @param {Array} params.kampagnen - mit volumen
 * @param {Array} [params.kooperationen] - mit creator_id (Platzhalter-Filter)
 * @param {Array} [params.videos]
 * @param {Array} [params.details] - auftrag_details
 * @returns {Array<{auftrag, kampagnen, netto, kampagnenVolumen, differenz, frei}>}
 *   differenz = Kampagnen − Auftrag, sortiert nach Betrag der Differenz
 */
export function findeVolumenAbweichungen({
  auftraege = [],
  kampagnen = [],
  kooperationen = [],
  videos = [],
  details = [],
} = {}) {
  const kampagnenByAuftrag = gruppiere(kampagnen, 'auftrag_id');
  const koopsByKampagne = gruppiere(kooperationen, 'kampagne_id');
  const videosByKoop = gruppiere(videos, 'kooperation_id');
  const detailsByAuftrag = new Map(details.map(d => [d.auftrag_id, d]));

  const treffer = [];
  auftraege.forEach(auftrag => {
    const eigene = kampagnenByAuftrag.get(auftrag.id) || [];
    if (!eigene.some(k => k.volumen != null)) return;

    const netto = betrag(auftrag.nettobetrag);
    const kampagnenVolumen = eigene.reduce((s, k) => s + betrag(k.volumen), 0);
    const differenz = kampagnenVolumen - netto;
    if (Math.abs(differenz) <= TOLERANZ) return;

    const koops = eigene.flatMap(k => koopsByKampagne.get(k.id) || []);
    const overview = calculateBudgetOverview({
      auftrag,
      details: detailsByAuftrag.get(auftrag.id) || null,
      kooperationen: koops,
      videos: koops.flatMap(k => videosByKoop.get(k.id) || []),
      kampagnen: eigene,
    });

    treffer.push({
      auftrag,
      kampagnen: eigene,
      netto,
      kampagnenVolumen,
      differenz,
      frei: freierBetrag(overview),
    });
  });

  return treffer.sort((a, b) => Math.abs(b.differenz) - Math.abs(a.differenz));
}
