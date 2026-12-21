// dashboardSkriptLesen.js
// Kooperation · Skripte, Lese-Karte (Paper 04 · Skripte · Offen): Hook, Hauptteil und CTA mit der
// Regieanweisung als Label, je Abschnitt „Was zu sehen ist“, darunter die Hook-Varianten.
// Freie Blöcke des Skript-Dokuments stehen davor oder danach wie im Editor (interne fehlen schon
// in der Antwort der Edge Function).

import { escapeHtml } from '../../core/format.js';
import { renderInlineMd } from '../../core/utils/inlineFormat.js';
import { dokumentHtml } from '../skripte/editor/dokument/blockRenderer.js';
import { hatFreieBloecke, sichtbareBloecke } from '../skripte/editor/dokument/blockModell.js';
import { skriptBildPublicUrl } from '../skripte/editor/dokument/skriptBild.js';

export const SEKTIONEN = [
  { key: 'hook', label: 'Hook' },
  { key: 'hauptteil', label: 'Hauptteil' },
  { key: 'cta', label: 'CTA' },
];

const REGIE_ZEILE = /^\s*\*\*([^*\n]{1,40}?):\*\*\s*(.*)$/;
const regieSchluessel = (r) => String(r || '').toLowerCase().replace(/[\s-]/g, '');

/**
 * Text eines Abschnitts in Teile je Regieanweisung („**Talking Head:**“ als eigene Zeile).
 * Folgen zwei Teile mit derselben Anweisung aufeinander, werden sie ein Teil.
 * @returns {{ regie: string|null, absaetze: string[] }[]}
 */
export function regieTeile(md) {
  const teile = [];
  let aktuell = null;
  for (const zeile of String(md || '').replace(/\r\n?/g, '\n').split('\n')) {
    const m = zeile.match(REGIE_ZEILE);
    if (m) {
      const regie = m[1].trim();
      if (!aktuell || regieSchluessel(aktuell.regie) !== regieSchluessel(regie)) {
        aktuell = { regie, zeilen: [] };
        teile.push(aktuell);
      } else {
        aktuell.zeilen.push('');
      }
      if (m[2].trim()) aktuell.zeilen.push(m[2]);
      continue;
    }
    if (!aktuell) {
      aktuell = { regie: null, zeilen: [] };
      teile.push(aktuell);
    }
    aktuell.zeilen.push(zeile);
  }
  return teile
    .map((t) => ({ regie: t.regie, absaetze: absaetze(t.zeilen.join('\n')) }))
    .filter((t) => t.absaetze.length);
}

/** Absätze an Leerzeilen, Zeilenumbrüche darin bleiben. */
export function absaetze(text) {
  return String(text || '').split(/\n\s*\n/).map((a) => a.trim()).filter(Boolean);
}

const absatzHtml = (klasse, a) => `<p class="${klasse}">${renderInlineMd(a, { erweitert: true }).html}</p>`;

function markeHtml(sektion, regie) {
  return `
    <div class="cdash-skript__marke">
      ${sektion ? `<span class="cdash-skript__sektion">${escapeHtml(sektion)}</span>` : ''}
      ${regie ? `<span class="cdash-skript__regie">${escapeHtml(regie)}</span>` : ''}
    </div>`;
}

function abschnittHtml(skript, { key, label }) {
  const teile = regieTeile(skript[key]);
  const visuell = absaetze(skript[`${key}_visuell`]);
  if (!teile.length && !visuell.length) return '';
  const gesprochen = (teile.length ? teile : [{ regie: null, absaetze: [] }]).map((t, i) => `
    <div class="cdash-skript__block" data-sektion="${key}">
      ${markeHtml(i === 0 ? label : '', t.regie)}
      ${t.absaetze.map((a) => absatzHtml('cdash-skript__text', a)).join('')}
    </div>`).join('');
  const zuSehen = visuell.length ? `
    <div class="cdash-skript__block cdash-skript__block--visuell" data-sektion="${key}" data-visuell>
      ${markeHtml('', 'Was zu sehen ist')}
      ${visuell.map((a) => absatzHtml('cdash-skript__visuell', a)).join('')}
    </div>` : '';
  return gesprochen + zuSehen;
}

function hookVariantenHtml(skript) {
  const varianten = [1, 2, 3].map((n) => String(skript[`hook_variante_${n}`] || '').trim()).filter(Boolean);
  if (!varianten.length) return '';
  return `
    <div class="cdash-skript__block" data-sektion="hook" data-varianten>
      ${markeHtml('Hook-Varianten', '')}
      <ol class="cdash-skript__varianten">
        ${varianten.map((v, i) => `
          <li><span class="cdash-skript__nr">${i + 1}.</span><span>${renderInlineMd(v, { erweitert: true }).html}</span></li>`).join('')}
      </ol>
    </div>`;
}

/** „15-20“ → „15–20 Sek.“; steht schon eine Einheit drin, bleibt der Wert. */
export function laengeText(laenge) {
  const wert = String(laenge || '').trim();
  if (!wert) return '';
  if (/[a-z]/i.test(wert)) return wert;
  return `${wert.replace(/\s*-\s*/g, '–')} Sek.`;
}

/** „Video 1 · 15–20 Sek.“ bzw. „Video 1, 3“. */
export function skriptKicker(eintrag) {
  const videos = eintrag?.videos || [];
  const teile = [];
  if (videos.length) teile.push(`Video ${videos.join(', ')}`);
  const laenge = laengeText(eintrag?.laenge);
  if (laenge) teile.push(laenge);
  return teile.join(' · ');
}

/**
 * @param {object} skript - Detail aus der Aktion `skripte` (ohne interne Blöcke)
 * @param {object} eintrag - Listeneintrag ({ videos, laenge })
 */
export function skriptLesenHtml(skript, eintrag) {
  const sektionen = `
    <div class="cdash-skript__inhalt">
      ${SEKTIONEN.map((s) => abschnittHtml(skript, s)).join('')}
      ${hookVariantenHtml(skript)}
    </div>`;
  const bloecke = sichtbareBloecke(skript.dokument_bloecke);
  const inhalt = hatFreieBloecke(bloecke)
    ? dokumentHtml(bloecke, {
      skriptTabelleHtml: sektionen,
      bildUrl: (pfad) => skriptBildPublicUrl(globalThis.window?.supabase, pfad),
    })
    : sektionen;
  const kicker = skriptKicker(eintrag);
  return `
    <div class="cdash-skript" data-lesen>
      <div class="cdash-skript__kopf">
        ${kicker ? `<span class="cdash-skript__kicker">${escapeHtml(kicker)}</span>` : ''}
        <h3 class="cdash-skript__titel">${escapeHtml(skript.titel || 'Skript')}</h3>
      </div>
      ${inhalt}
    </div>`;
}
