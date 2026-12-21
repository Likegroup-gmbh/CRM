// auswertungTabelle.js
// Post-Tabelle des Reports je Creator (ADR 0081), aufgebaut wie die Kooperationstabelle: je Creator
// ein <tbody>, Rang und Creator stehen einmal links über alle seine Zeilen. Darin die bestätigten
// Posts nach der Sortierung mit dem Poster der geposteten Datei (ohne Finale Version das der
// jüngsten Feedbackschleife), für das Team danach alle Einheiten
// ohne bestätigte Auswertung (ein Entwurf mit seinem Link und den schon gelesenen Zahlen). Eine
// bestätigte Zeile öffnet per Klick oder Enter das Detail-Panel, eine offene Erfassen. Die Filter
// (auswertungFilter) gelten für beide Arten von Zeilen; ist einer aktiv, nennt der Kopf die
// Kennzahlen der gefilterten Posts. Reihenfolge, Stand und Rang rechnet auswertungGruppen.

import { renderTableIdentity } from '../../core/format/tableIdentity.js';
import { renderVerknuepfungPill } from '../../core/ui/verknuepfungPill.js';
import { icon } from '../../core/icons/IconSystem.js';
import { getPoster } from '../../core/media/PosterCache.js';
import { interaktionen, messTage, postsJeEinheit } from './auswertungKennzahlen.js';
import { STANDARD_SORT, creatorGruppen, creatorRaenge } from './auswertungGruppen.js';
import { filterLage, renderFilterLeiste } from './auswertungFilter.js';
import { renderCpmZelle } from './auswertungCpmZelle.js';
import { gruppenZeilen, spiegelLabel, spiegelPlattform } from './auswertungSpiegelung.js';
import { renderTabellenKopf, spaltenAnzahl, tabellenSub } from './auswertungTabellenKopf.js';
import { pdfExportHtml } from './auswertungPdfKnopf.js';
import { renderAlleAbrufen } from './auswertungAlleAbrufen.js';
import { LEER, dateiFormat, datum, esc, exakt, plattformLink, plural, sekunden } from './auswertungFormat.js';

export { tabellenSub };

export const ART_ICON = { video: 'film', story: 'video', still: 'photo' };

const zahl = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Offene Zeilen zeigen die schon gelesenen Rohwerte; Interaktionen erst nach dem Bestätigen. */
function statZellen(post, { voll }) {
  const td = (text) => `<td class="auswertung-zahl">${esc(text)}</td>`;
  const roh = (key) => td(exakt(zahl(post?.metrics?.[key])));
  return [
    roh('views'),
    roh('likes'),
    roh('comments'),
    roh('reach'),
    td(voll ? exakt(interaktionen(post)) : LEER),
    td(sekunden(zahl(post?.metrics?.avgWatchSec))),
    roh('linkClicks'),
    roh('stickerTaps')
  ].join('');
}

/** Datei fürs Poster: die gepostete Finale Version, sonst die erste, ohne Finale die Vorschau. */
export function postDatei(einheit, post) {
  const dateien = einheit?.dateien || [];
  return dateien.find(d => d.id === post?.dateiId) || dateien[0] || einheit?.vorschau || null;
}

function poster(einheit, datei) {
  const key = datei ? ` data-poster="${esc(datei.id)}"` : '';
  return `<span class="auswertung-poster"${key}>${icon(ART_ICON[einheit?.art] || 'film', { size: 16 })}</span>`;
}

/** Unterzeile nennt die Produktion (Ebene Kampagne) bzw. die Linie (Produktion mit mehreren Linien). */
function videoZelle(einheit, post, { kampagne, mitLinien }, spiegel = false) {
  const datei = postDatei(einheit, post);
  const titel = einheit?.titel || einheit?.label || 'Ohne Titel';
  const wo = einheit?.titel ? einheit.label : einheit?.bezug && `zu ${einheit.bezug}`;
  const herkunft = kampagne ? einheit?.produktion?.name : mitLinien ? einheit?.linie?.name : '';
  const sub = [spiegel && 'Spiegelung', wo, post && dateiFormat(einheit, post.dateiId), herkunft].filter(Boolean).join(' · ');
  return renderTableIdentity({
    avatarHtml: poster(einheit, datei),
    nameHtml: `<span class="auswertung-tabelle__titel" title="${esc(titel)}">${esc(titel)}</span>`,
    subHtml: sub ? `<span class="auswertung-tabelle__sub">${esc(sub)}</span>` : ''
  });
}

const darfCreatorOeffnen = () => window.canViewPage?.('creator') !== false
  && window.currentUser?.permissions?.creator?.can_view !== false;

/**
 * Profilbild (Thumb vor Hauptbild, sonst Initial) und Name; mit Recht verlinkt der Name den Creator.
 * Keine Unterzeile: Aufrufe und Stand stehen in den Post-Zeilen.
 */
function creatorZelle(gruppe) {
  const { creator } = gruppe;
  const name = creator?.name || '';
  const href = creator?.id ? `/creator/${creator.id}` : '';
  let nameHtml = '<span class="auswertung-tabelle__titel auswertung-tabelle__ohne">Ohne Creator</span>';
  if (name) {
    nameHtml = href && darfCreatorOeffnen()
      ? renderVerknuepfungPill({ kind: 'creator', label: name, href, attrs: 'data-auswertung-creator' })
      : `<span class="auswertung-tabelle__titel" title="${esc(name)}">${esc(name)}</span>`;
  }
  return renderTableIdentity({
    url: creator?.avatarUrl,
    name,
    iconHtml: name ? '' : icon('user', { size: 16 }),
    nameHtml
  });
}

function rangHtml(rang) {
  if (!rang) return LEER;
  return `<span class="auswertung-rang${rang <= 3 ? ' auswertung-rang--top' : ''}">${rang}</span>`;
}

/**
 * Ist-CPM nur mit Preis-Sicht, eine Zelle je Video: die erste Zeile eines Blocks reicht über das
 * Original und seine Spiegelungen, die übrigen Zeilen haben keine eigene. Offene Zeilen ohne Block
 * haben noch keinen.
 */
function cpmZelle(ctx, post, lage) {
  if (!ctx.cpm || !lage.start) return '';
  const inhalt = post
    ? renderCpmZelle(ctx.cpm.get(post.id), { leer: 'keine Kosten am Video', stufen: ctx.stufen })
    : renderCpmZelle(null, { leer: 'noch keine bestätigten Zahlen' });
  const span = lage.groesse > 1 ? ` rowspan="${lage.groesse}"` : '';
  return `<td class="auswertung-tabelle__cpm"${span}>${inhalt}</td>`;
}

/** Plus unten an der Zeile, nur am Original und nur, solange die Einheit das Gegenstück nicht hat. */
function spiegelKnopf(ctx, post, lage) {
  if (!ctx.spiegeln || !lage.start) return '';
  const plattform = spiegelPlattform(post, ctx.postsJeEinheit.get(post.einheitId));
  if (!plattform) return '';
  const label = spiegelLabel(plattform);
  return `
    <button type="button" class="auswertung-spiegeln" data-auswertung-spiegeln="${esc(post.id)}" data-plattform="${esc(plattform)}" aria-label="${esc(label)}">
      <span class="auswertung-spiegeln__plus">${icon('plus', { size: 12 })}</span>
      <span class="auswertung-spiegeln__label">${esc(label)}</span>
    </button>`;
}

const SPIEGEL_KLASSE = ' auswertung-zeile--spiegel';

/** `kopf`: Rang- und Creator-Zelle, nur in der ersten Zeile der Gruppe. `lage` aus gruppenZeilen. */
function postZeile(post, einheit, ctx, kopf = '', lage = { start: true, groesse: 1, spiegel: false }) {
  const tage = messTage(post);
  const { spiegel } = lage;
  return `
    <tr class="auswertung-zeile${spiegel ? SPIEGEL_KLASSE : ''}" tabindex="0" data-post-id="${esc(post.id)}" aria-label="${esc(`${einheit?.label || 'Post'} öffnen`)}">
      ${kopf}
      <td class="auswertung-tabelle__post">${videoZelle(einheit, post, ctx, spiegel)}${spiegelKnopf(ctx, post, lage)}</td>
      <td>${plattformLink(post.plattform, post.link)}</td>
      <td>
        <div>${esc(datum(post.postedAt))}</div>
        ${tage != null ? `<div class="auswertung-tabelle__sub">gemessen nach ${esc(plural(tage, 'Tag', 'Tagen'))}</div>` : ''}
      </td>
      ${statZellen(post, { voll: true })}
      ${cpmZelle(ctx, post, lage)}
    </tr>`;
}

const istGeplant = (iso, heute) => Boolean(iso) && Date.parse(iso) > heute;

/** Unterzeile unter dem Datum einer offenen Zeile: woran es noch hängt. */
export function offenHinweis({ einheit, post, status }, heute = Date.now()) {
  if (status === 'pruefen') return 'Zahlen prüfen';
  if (status === 'optional') return 'Paid, kein Post erwartet';
  if (!einheit?.dateien?.length) return 'Noch keine Finale Version';
  const gepostet = post?.postedAt || einheit.gepostetAm;
  if (istGeplant(gepostet, heute)) return 'geplant';
  return gepostet ? 'Zahlen fehlen' : 'Noch nicht gepostet';
}

function offeneZeile(zeile, ctx, kopf = '', lage = { start: true, groesse: 1, spiegel: false }) {
  const { einheit, post } = zeile;
  const ziel = post ? `data-auswertung-erfassen="${esc(post.id)}"` : `data-auswertung-erfassen-einheit="${esc(einheit.id)}"`;
  const gepostet = post?.postedAt || einheit?.gepostetAm;
  const { spiegel } = lage;
  return `
    <tr class="auswertung-zeile auswertung-zeile--offen${spiegel ? SPIEGEL_KLASSE : ''}" tabindex="0" ${ziel} aria-label="${esc(`${einheit?.label || 'Post'} erfassen`)}">
      ${kopf}
      <td class="auswertung-tabelle__post">${videoZelle(einheit, post, ctx, spiegel)}</td>
      <td>${plattformLink(post?.plattform, post?.link)}</td>
      <td>
        <div>${esc(datum(gepostet))}</div>
        <div class="auswertung-tabelle__sub">${esc(offenHinweis(zeile))}</div>
      </td>
      ${statZellen(post, { voll: false })}
      ${cpmZelle(ctx, null, lage)}
    </tr>`;
}

function gruppeHtml(gruppe, ctx) {
  const zeilen = gruppenZeilen(gruppe);
  const n = zeilen.length;
  const kopf = `
      <td class="auswertung-tabelle__rang" rowspan="${n}" data-auswertung-gruppenkopf>${rangHtml(ctx.rang.get(gruppe.key))}</td>
      <td class="auswertung-tabelle__creator" rowspan="${n}" data-auswertung-gruppenkopf>${creatorZelle(gruppe)}</td>`;
  const html = zeilen.map((z, i) => (z.post
    ? postZeile(z.post, ctx.einheitenById.get(z.post.einheitId), ctx, i === 0 ? kopf : '', z)
    : offeneZeile(z.offen, ctx, i === 0 ? kopf : '', z))).join('');
  return `<tbody class="auswertung-gruppe" data-flip-id="${esc(`creator:${gruppe.key}`)}">${html}</tbody>`;
}

/**
 * Je Creator ein <tbody> (data-flip-id je Creator), ohne Zeilen ein Leer-<tbody>.
 * `zeigeKosten`: mit Preis-Sicht die Spalte „Ist-CPM“, eine Zelle je Video (auswertungCpm).
 * Die Markierung „Spiegelung“ sieht jeder; das Plus „Auf TikTok spiegeln“ (`spiegeln`) nur, wer erfassen darf, und nur mit `team`.
 * @param {{ sort?: object, team?: boolean, filter?: object, zeigeKosten?: boolean, spiegeln?: boolean }} opts - filter wie im Zustand
 */
export function renderTabellenGruppen(modell, { sort = STANDARD_SORT, team = false, filter, zeigeKosten = false, spiegeln = false } = {}) {
  const lage = filterLage(modell, filter);
  const gruppen = creatorGruppen(modell, { sort, team, filter: lage.filter });
  if (!gruppen.length) {
    let text = 'Noch keine Posts.';
    if (lage.aktiv) text = 'Keine Posts für diesen Filter.';
    else if (modell.kategorieLabel) text = `Noch keine Posts in ${modell.kategorieLabel}.`;
    return `<tbody data-flip-id="leer"><tr><td colspan="${spaltenAnzahl({ zeigeKosten })}" class="budget-tab__leer">${text}</td></tr></tbody>`;
  }
  const ctx = {
    kampagne: modell.kampagne,
    mitLinien: modell.mitLinien,
    einheitenById: modell.einheitenById,
    team,
    rang: creatorRaenge(modell),
    cpm: zeigeKosten ? modell.kostenAnteile || new Map() : null,
    stufen: modell.cpmStufen,
    spiegeln: team && spiegeln,
    postsJeEinheit: postsJeEinheit(modell.posts)
  };
  return gruppen.map(g => gruppeHtml(g, ctx)).join('');
}

/**
 * Rechts im Kopf: Filter, dahinter „PDF-Export“ (für Team und Kunde, auswertungPdf.js) und mit
 * `abrufen` „Alle Videos neu abrufen“ (Kampagnenseite, nur Team).
 */
export function renderTabelle(modell, { sort = STANDARD_SORT, team = false, filter, zeigeKosten = false, spiegeln = false, abrufen = false } = {}) {
  return `
    <div class="budget-tab__section-head auswertung-posts__kopf">
      <div>
        <h3 class="budget-tab__section-title">Posts</h3>
        <p class="budget-tab__section-sub" data-auswertung-tabelle-sub>${esc(tabellenSub(modell, { team, filter }))}</p>
      </div>
      <div class="auswertung-posts__aktionen">
        ${renderFilterLeiste(filterLage(modell, filter))}
        ${pdfExportHtml()}
        ${abrufen && team ? renderAlleAbrufen() : ''}
      </div>
    </div>
    <div class="data-table-container auswertung-tabelle">
      <table class="data-table" data-auswertung-table>
        <thead data-auswertung-thead>${renderTabellenKopf(sort, { zeigeKosten })}</thead>
        ${renderTabellenGruppen(modell, { sort, team, filter, zeigeKosten, spiegeln })}
      </table>
    </div>`;
}

/**
 * Poster in die Platzhalter hängen. Die Anfrage je Datei bleibt im `cache` (Promise), damit ein
 * Sortieren oder das Panel sie ohne zweiten Abruf zeigt. Fehlt ein Poster, bleibt das Icon.
 */
export function ladePoster(root, modell, cache) {
  const items = new Map(modell.einheiten.flatMap(e => [...(e.dateien || []), e.vorschau].filter(Boolean).map(d => [d.id, d.item])));
  root?.querySelectorAll('[data-poster]').forEach((slot) => {
    const id = slot.dataset.poster;
    if (!cache.has(id)) {
      const item = items.get(id);
      if (!item) return;
      cache.set(id, getPoster(item).catch(() => null));
    }
    cache.get(id).then((url) => {
      if (!url || !slot.isConnected || slot.querySelector('img')) return;
      const img = document.createElement('img');
      img.alt = '';
      img.decoding = 'async';
      img.src = url;
      slot.replaceChildren(img);
    });
  });
}
