// KampagneDetailSummaryCards.js
// Kennzahlen der Kampagnenübersicht: Summen aus Kooperationen und Videos, Rendering als
// Kennzahl-Gruppen (kampagneKennzahlen.js) und Aktualisieren mit hochzählenden Werten.

import { KampagneUtils } from './KampagneUtils.js';
import { getCampaignTargetTotals } from '../projekt-erstellen/logic/CampaignBudgetFields.js';
import { animateNumber } from '../../core/animation/animateNumber.js';
import { calculateBudgetOverview, getBudgetCardVariant } from '../../core/budget/calculateBudgetOverview.js';
import { kskTopfWert } from '../../core/budget/EkVkAgencyFeeHelper.js';
import { renderKennzahlGruppen } from '../../core/components/KennzahlGruppen.js';
import { kampagneKennzahlGruppen } from './kampagneKennzahlen.js';
import { formatEuro } from '../produktion/budgetTabModel.js';
import { istPlatzhalter } from '../kooperation/platzhalter.js';

function resolveTargets(kampagneData) {
  return getCampaignTargetTotals({
    blocks: kampagneData?.campaignBlocks,
    auftragDetails: kampagneData?.auftragDetails,
    kampagne: kampagneData,
    preferKampagne: true
  });
}

function resolveKampagneBudget(kampagneData) {
  const auftrag = kampagneData?.auftrag || {};
  const auftragNetto = parseFloat(auftrag.nettobetrag) || 0;
  const volumenRaw = parseFloat(kampagneData?.volumen);
  const creatorRaw = parseFloat(kampagneData?.creator_budget);
  const hasVolumen = Number.isFinite(volumenRaw);
  const hasCreator = Number.isFinite(creatorRaw);
  const volumen = hasVolumen ? volumenRaw : auftragNetto;
  const creatorBudget = hasCreator
    ? creatorRaw
    : (parseFloat(auftrag.creator_budget || auftrag.nettobetrag) || 0);
  const isSlice = hasVolumen && Math.abs(volumenRaw - auftragNetto) > 0.01;
  return { volumen, creatorBudget, isSlice };
}

// UGC-Auftraege haben keinen festen Creator-Topf: die Restzahl muss dieselbe
// sein wie in den Auftragsdetails (netto − Extras − EK − Fee − KSK −
// Zusatzkosten), sonst rechnet der MA mit dem zu hohen creator_budget − VK.
function resolveUgcOverview(kampagneData, kooperationen, videos) {
  const { volumen, creatorBudget, isSlice } = resolveKampagneBudget(kampagneData);
  const auftrag = {
    ...(kampagneData?.auftrag || {}),
    nettobetrag: volumen,
    creator_budget: creatorBudget
  };
  const details = isSlice
    ? { ...(kampagneData?.auftragDetails || {}), extra_services: [], extra_services_enabled: false }
    : kampagneData?.auftragDetails;
  return calculateBudgetOverview({
    auftrag,
    details,
    kooperationen,
    videos
  });
}

export function calculateSummaryCards(kooperationen, videos) {
  const gebucht = (kooperationen || []).filter(koop => !istPlatzhalter(koop));
  const ids = new Set(gebucht.map(koop => koop.id));
  const zaehlVideos = (videos || []).filter(video => !video?.kooperation_id || ids.has(video.kooperation_id));
  const koopBudgetSum = zaehlVideos.reduce((sum, v) => sum + (parseFloat(v.verkaufspreis_netto) || 0), 0);
  const koopVideosUsed = gebucht.reduce((sum, koop) => sum + (parseInt(koop.videoanzahl, 10) || 0), 0);
  const extraKostenVkSum = gebucht.reduce((sum, koop) => sum + (parseFloat(koop.verkaufspreis_zusatzkosten) || 0), 0);
  const koopCreatorsUsed = gebucht.filter(koop => koop.creator_id).length;

  console.log('✅ KAMPAGNEDETAIL: Summary Cards berechnet:', { budget: koopBudgetSum, videos: koopVideosUsed, creators: koopCreatorsUsed, extraKosten: extraKostenVkSum });
  return { koopBudgetSum, koopVideosUsed, koopCreatorsUsed, extraKostenVkSum };
}

function zahlFormat(el) {
  if (el.dataset.summaryFormat !== 'von') return formatEuro;
  const gesamt = KampagneUtils.num(Number(el.dataset.summaryGesamt) || 0);
  return v => `${KampagneUtils.num(Math.round(v))} von ${gesamt}`;
}

/**
 * Kennzahlen neu setzen (Realtime, Tag-Filter). Mit `animate` zählen geänderte Werte vom alten
 * Stand auf den neuen.
 */
export function updateSummaryCardsDOM(kampagneData, koopBudgetSum, koopVideosUsed, koopCreatorsUsed, extraKostenVkSum, ekVkMarginSum, kskUmgebucht = 0, { animate = false, kooperationen, videos } = {}) {
  const alt = document.querySelector('[data-kampagne-kennzahlen]');
  if (!alt) return;
  const vorher = new Map([...alt.querySelectorAll('[data-summary-value]')].map(el => [el.dataset.summaryValue, el.textContent]));
  const huelle = document.createElement('div');
  huelle.innerHTML = renderSummaryCards(kampagneData, koopBudgetSum, koopVideosUsed, koopCreatorsUsed, extraKostenVkSum, ekVkMarginSum, kskUmgebucht, { kooperationen, videos });
  const neu = huelle.firstElementChild;
  alt.replaceWith(neu);
  if (!animate) return;
  neu.querySelectorAll('[data-summary-zahl]').forEach((el) => {
    const alterText = vorher.get(el.dataset.summaryValue);
    if (alterText == null || alterText === el.textContent) return;
    el.textContent = alterText;
    animateNumber(el, Number(el.dataset.summaryZahl), { format: zahlFormat(el) });
  });
}

export function renderSummaryCards(kampagneData, koopBudgetSum, koopVideosUsed, koopCreatorsUsed, extraKostenVkSum, ekVkMarginSum, kskUmgebucht = 0, { kooperationen, videos, isKunde = false } = {}) {
  const isUgc = getBudgetCardVariant(kampagneData?.auftragDetails) === 'ugc';
  const canSeePricing = !isKunde && (window.canSeePricing?.() ?? true);
  const { volumen, creatorBudget } = resolveKampagneBudget(kampagneData);
  const targets = resolveTargets(kampagneData);
  const werte = {
    volumen,
    // Creatorbudget (read-derived): creator_budget + KSK-Umbuchungen der Selbstzahler
    totalBudget: creatorBudget + (parseFloat(kskUmgebucht) || 0),
    usedBudget: koopBudgetSum || 0,
    extraKosten: extraKostenVkSum || 0,
    usedVideos: koopVideosUsed || 0,
    totalVideos: targets.videos || 0,
    usedCreators: koopCreatorsUsed || 0,
    totalCreators: targets.creators || 0,
    kskTopf: kskTopfWert(kampagneData?.auftragDetails),
    overview: isUgc ? resolveUgcOverview(kampagneData, kooperationen, videos) : null
  };
  const gruppen = kampagneKennzahlGruppen(werte, { fmt: formatEuro, canSeePricing });
  return renderKennzahlGruppen(gruppen, { idPrefix: 'kampagne-kennzahlen', attrs: 'data-kampagne-kennzahlen' });
}
