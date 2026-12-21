// KennzahlGruppen.js
// Kennzahlen in Gruppen nebeneinander (Paper „Kampagne · 00 Übersicht“: Produktionen „Kennzahlen
// Entwurf 2“, Auswertung „Kennzahlen Entwurf 3“). Je Gruppe ein Kopf mit Frage und optionalem
// Status, ein Hauptwert mit geteiltem Balken und Legende, darunter die Nebenwerte. Die Aufrufer
// rechnen und formatieren, hier wird nur gebaut und escaped. Optik in kennzahl-gruppen.css.

import { escapeHtml as esc } from '../format.js';
import { renderCardHintHtml } from '../budget/cardHints.js';

/**
 * @typedef {{ farbe: string, anteil: number }} Segment - anteil in Prozent der Balkenbreite
 * @typedef {{ farbe?: string, wert?: string, wertFarbe?: string, text?: string }} Eintrag
 * @typedef {{ segmente: Segment[], legende?: Eintrag[], werte?: Eintrag[], text?: string, label?: string }} Balken
 *   legende: Punkt + hervorgehobener Wert + Text; werte: nur farbige Werte mit „·“; text: graue Zeile
 * @typedef {{ label?: string, wert: string, attrs?: string, wertKlasse?: string, hint?: object|null, sub?: string,
 *   subTon?: 'warnung'|'fehler', balken?: Balken|null, zusatzHtml?: string, labelRechtsHtml?: string }} Kennzahl -
 *   attrs: fertige data-Attribute am Wert; zusatzHtml: fertiges, vom Aufrufer escaptes HTML unter der Unterzeile;
 *   labelRechtsHtml: fertiges, escaptes HTML rechts in der Label-Zeile
 * @typedef {{ key: string, titel: string, frage?: string, status?: { text: string, ton: string }|null,
 *   aktionHtml?: string, haupt: Kennzahl, neben?: Kennzahl[] }} Gruppe - status.ton: info, erfolg, warnung, fehler, neutral;
 *   aktionHtml: fertiges, escaptes HTML rechts im Kopf (z. B. ein Button)
 */

const STATUS_TOENE = ['info', 'erfolg', 'warnung', 'fehler', 'neutral'];
const anteil = (n) => Math.max(0, Math.min(100, Number(n) || 0));

function eintragHtml({ farbe, wert, wertFarbe, text }) {
  const punkt = farbe ? `<span class="kennzahl-legende__punkt" style="--kz-farbe:${farbe}" aria-hidden="true"></span>` : '';
  const stil = wertFarbe ? ` style="--kz-wert:${wertFarbe}"` : '';
  const zahl = wert ? `<strong${stil}>${esc(wert)}</strong>` : '';
  return `<li>${punkt}<span>${[zahl, text ? esc(text) : ''].filter(Boolean).join(' ')}</span></li>`;
}

/** Legende mit Punkten, auch außerhalb der Gruppen (z. B. rechts in einer Werkzeugleiste). */
export function renderKennzahlLegende(eintraege) {
  return `<ul class="kennzahl-legende">${eintraege.map(eintragHtml).join('')}</ul>`;
}

function werteHtml(werte) {
  const teile = werte.map(({ wert, wertFarbe }) => `<span${wertFarbe ? ` style="--kz-wert:${wertFarbe}"` : ''}>${esc(wert)}</span>`);
  return `<p class="kennzahl__balkentext kennzahl__balkentext--werte">${teile.join(' · ')}</p>`;
}

// Was die Segmente nicht füllen, ist eine eigene graue Pille: der Balken hat keinen Grund, die Lücken
// zwischen den Pillen bleiben weiß (Paper „Kennzahlen Entwurf 2“).
const REST_FARBE = 'var(--gray-200)';
const REST_MIN = 0.05;

function teileHtml(segmente) {
  const voll = segmente.filter(s => anteil(s.anteil) > 0);
  const rest = 100 - voll.reduce((summe, s) => summe + anteil(s.anteil), 0);
  const teile = rest > REST_MIN ? [...voll, { farbe: REST_FARBE, anteil: rest, rest: true }] : voll;
  return teile.map(s => `<span class="kennzahl-balken__teil${s.rest ? ' kennzahl-balken__teil--rest' : ''}" style="--kz-farbe:${s.farbe};flex-basis:${anteil(s.anteil).toFixed(2)}%"></span>`);
}

function balkenHtml(balken) {
  if (!balken) return '';
  const teile = teileHtml(balken.segmente);
  const label = balken.label ? ` role="img" aria-label="${esc(balken.label)}"` : ' aria-hidden="true"';
  return `
    <dd class="kennzahl__balken">
      <div class="kennzahl-balken"${label}>${teile.join('')}</div>
      ${balken.legende?.length ? renderKennzahlLegende(balken.legende) : ''}
      ${balken.werte?.length ? werteHtml(balken.werte) : ''}
      ${balken.text ? `<p class="kennzahl__balkentext">${esc(balken.text)}</p>` : ''}
    </dd>`;
}

function kennzahlHtml(k) {
  const subKlasse = k.subTon ? ` kennzahl__sub--${k.subTon}` : '';
  const label = k.label || k.labelRechtsHtml
    ? `<dt class="kennzahl__label"><span>${esc(k.label || '')}</span>${renderCardHintHtml(k.hint || null)}${k.labelRechtsHtml || ''}</dt>`
    : '';
  return `
    ${label}
    <dd class="kennzahl__wert${k.wertKlasse ? ` ${k.wertKlasse}` : ''}"${k.attrs ? ` ${k.attrs}` : ''}>${esc(k.wert)}</dd>
    ${k.sub ? `<dd class="kennzahl__sub${subKlasse}" title="${esc(k.sub)}">${esc(k.sub)}</dd>` : ''}
    ${k.zusatzHtml ? `<dd class="kennzahl__zusatz">${k.zusatzHtml}</dd>` : ''}`;
}

function statusHtml(status) {
  if (!status?.text) return '';
  const ton = STATUS_TOENE.includes(status.ton) ? status.ton : 'info';
  return `<span class="status-badge kennzahl-gruppe__status kennzahl-gruppe__status--${ton}">${esc(status.text)}</span>`;
}

function gruppeHtml(g, idPrefix) {
  const titelId = `${idPrefix}-${g.key}`;
  const neben = g.neben || [];
  return `
    <section class="kennzahl-gruppe" aria-labelledby="${titelId}" data-kennzahl-gruppe="${esc(g.key)}">
      <header class="kennzahl-gruppe__kopf">
        <h3 class="kennzahl-gruppe__titel" id="${titelId}">${esc(g.titel)}</h3>
        ${g.frage ? `<span class="kennzahl-gruppe__frage">· ${esc(g.frage)}</span>` : ''}
        ${statusHtml(g.status)}
        ${g.aktionHtml || ''}
      </header>
      <dl class="kennzahl kennzahl--haupt">${kennzahlHtml(g.haupt)}${balkenHtml(g.haupt.balken)}</dl>
      ${neben.length ? `<dl class="kennzahl-gruppe__neben">${neben.map(k => `<div class="kennzahl">${kennzahlHtml(k)}</div>`).join('')}</dl>` : ''}
    </section>`;
}

/**
 * @param {Gruppe[]} gruppen
 * @param {{ label?: string, idPrefix?: string, klasse?: string, attrs?: string }} [opts]
 * @returns {string} HTML
 */
export function renderKennzahlGruppen(gruppen, { label = 'Kennzahlen', idPrefix = 'kennzahlen', klasse = '', attrs = '' } = {}) {
  return `
    <section class="kennzahl-gruppen${klasse ? ` ${klasse}` : ''}" aria-label="${esc(label)}"${attrs ? ` ${attrs}` : ''}>
      ${gruppen.map(g => gruppeHtml(g, idPrefix)).join('')}
    </section>`;
}
