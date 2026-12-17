// auswertungAnsicht.js
// Gemeinsame Ansicht für Produktions-Tab und Kampagnenseite: Kopf, Unterreiter „Report | Erfassen“
// und Inhalt rendern, danach Filter, Sortieren, Zeilen und Sprünge binden. Den Zustand
// (Ansicht, Filter, Sortierung) hält der Aufrufer; Wechsel innerhalb der Ansicht schreiben hinein.

import { bindFilterSelects } from '../../core/filters/FilterSelect.js';
import { bindSegmentSwitches, renderSegmentSwitch, setSegmentValue, syncSegmentThumbs } from '../../core/components/SegmentSwitch.js';
import { bindSortableHeaders, syncSortHeaders } from '../../core/list/sortableHeader.js';
import { renderReport, reportLeer } from './auswertungReport.js';
import { KATEGORIEN, STANDARD_KATEGORIE, kategorieWert, modellDerKategorie } from './auswertungKategorien.js';
import { ladePoster, renderTabellenGruppen, tabellenSub } from './auswertungTabelle.js';
import { STANDARD_SORT } from './auswertungGruppen.js';
import { entferneFilterPanels, filterAusEvent, leererFilter } from './auswertungFilter.js';
import { liesZaehler, wechsleZeilen, zaehleHoch } from './auswertungMotion.js';
import { oeffnePostPanel } from './auswertungPanel.js';
import { neuerErfassenZustand, renderErfassen } from './auswertungPruefbereich.js';
import { esc, exakt } from './auswertungFormat.js';
import { auswertungLegendeHtml } from './auswertungKennzahlGruppen.js';
import { bindeAuswertungPdf } from './auswertungPdf.js';
import { stoppeAmpel } from './auswertungAmpelMotion.js';

export const ANSICHTEN = ['report', 'erfassen'];
const KATEGORIE_ATTR = 'data-auswertung-kategorie-seg';

/**
 * `ziel` ({ postId } oder { einheitId }) wählt beim nächsten Rendern von Erfassen den Eintrag.
 * `kategorie` (Gesamt, Instagram, TikTok, Stories) schneidet Kacheln und Tabelle des Reports zu.
 */
export function neuerZustand(teil = {}) {
  return {
    ansicht: 'report',
    ebene: 'produktion',
    kategorie: STANDARD_KATEGORIE,
    filter: leererFilter(),
    sort: { ...STANDARD_SORT },
    erfassen: neuerErfassenZustand(),
    ziel: null,
    ...teil
  };
}

/** Umschalter der Kategorien über Kacheln und Tabelle; bleibt beim Wechsel stehen, in Erfassen versteckt. */
/**
 * Auf der Kampagnenseite (ohne Unterreiter) steht der Umschalter als Werkzeugleiste in Z4, rechts die
 * Legende der Plattformen zu den Kennzahl-Balken. „Alle Videos neu abrufen“ sitzt dort im Posts-Kopf
 * rechts neben „PDF-Export“ (renderTabelle), im Produktions-Tab neben dem Ebenen-Umschalter.
 */
function kategorieLeiste(zustand, { unterreiter: mitUnterreiter = true, team = false } = {}, modell = null) {
  const schalter = renderSegmentSwitch({
    id: 'kategorie',
    options: KATEGORIEN.map(({ value, label }) => ({ value, label })),
    value: zustand.kategorie,
    attr: KATEGORIE_ATTR
  });
  // Nur im Report und nur, wenn er Posts zeigt; im leeren Report gäbe es nichts zu schneiden oder abzurufen
  const versteckt = zustand.ansicht === 'report' && !reportLeer(modell, team) ? '' : ' hidden';
  if (mitUnterreiter) return `<div class="auswertung-kategorien" data-auswertung-kategorien${versteckt}>${schalter}</div>`;
  return `
    <div class="auswertung-kategorien kampagne-werkzeugleiste" data-auswertung-kategorien${versteckt}>
      ${schalter}
      <div class="auswertung-kategorien__rechts">
        <div class="auswertung-legende" data-auswertung-legende aria-label="Aufrufe je Plattform">${auswertungLegendeHtml(modell)}</div>
      </div>
    </div>`;
}

/** Auswahl und Sichtbarkeit des Umschalters dem Zustand angleichen; der Thumb gleitet nur bei Klick. */
function gleicheKategorienAn(root, zustand, modell, { team = false } = {}) {
  const leiste = root.querySelector('[data-auswertung-kategorien]');
  if (!leiste) return;
  const legende = leiste.querySelector('[data-auswertung-legende]');
  if (legende) legende.innerHTML = auswertungLegendeHtml(modell);
  const zeigen = zustand.ansicht === 'report' && !reportLeer(modell, team);
  const warVersteckt = leiste.hidden;
  leiste.hidden = !zeigen;
  setSegmentValue(leiste.querySelector(`[${KATEGORIE_ATTR}]`), zustand.kategorie, { attr: KATEGORIE_ATTR });
  if (zeigen && warVersteckt) syncSegmentThumbs(leiste, { attr: KATEGORIE_ATTR });
}

const zaehlerHtml = (offen) => (offen ? ` <span class="tab-count">${esc(exakt(offen))}</span>` : '');

function unterreiter(zustand, offen) {
  const tab = (id, label, zahl = '') => `
    <button type="button" class="tab-button${zustand.ansicht === id ? ' active' : ''}" role="tab" aria-selected="${zustand.ansicht === id}" data-auswertung-ansicht="${id}">
      ${label}${zahl}
    </button>`;
  return `<div class="tab-navigation auswertung-ansichten" role="tablist">${tab('report', 'Report')}${tab('erfassen', 'Erfassen', zaehlerHtml(offen))}</div>`;
}

/**
 * Nach einer Änderung an einem Post: Lead (Zahl zählt weiter) und Zähler am Unterreiter, ohne den
 * Inhalt neu zu zeichnen.
 */
export function aktualisiereStand(root, modell, zustand, kontext) {
  const tab = root?.querySelector('[data-auswertung-ansicht="erfassen"].tab-button');
  if (tab) tab.innerHTML = `Erfassen${zaehlerHtml(kontext.offenErfassen || 0)}`;
}

/**
 * @param {object} modell - baueModell
 * @param {object} zustand - neuerZustand
 * @param {{ team?: boolean, zeigeKosten?: boolean, spiegeln?: boolean, ampel?: boolean, unterreiter?: boolean,
 *   offenErfassen?: number }} kontext - `ampel`: Knopf „Ampel anpassen“ im Kopf von Wirkung & Kosten
 */
export function renderInhalt(modell, zustand, kontext) {
  if (zustand.ansicht === 'erfassen') return renderErfassen(modell, zustand);
  return renderReport(modell, {
    filter: zustand.filter,
    sort: zustand.sort,
    team: kontext.team,
    zeigeKosten: kontext.zeigeKosten,
    spiegeln: kontext.spiegeln,
    ampel: kontext.ampel,
    abrufen: !kontext.unterreiter,
    kategorie: zustand.kategorie,
    gruppiert: !kontext.unterreiter
  });
}

export function renderAnsicht(modell, zustand, kontext) {
  return `
    <div class="budget-tab auswertung" data-auswertung>
      ${kontext.unterreiter ? unterreiter(zustand, kontext.offenErfassen || 0) : ''}
      ${kategorieLeiste(zustand, kontext, modell)}
      <div class="auswertung-inhalt" data-auswertung-inhalt>${renderInhalt(modell, zustand, kontext)}</div>
    </div>`;
}

/** Nach dem Einsetzen: Zahlen zählen (von `vorher`, sonst 0), Poster laden. */
export function belebeAnsicht(root, modell, { vorher, posterCache }) {
  zaehleHoch(root, vorher);
  ladePoster(root, modell, posterCache);
}

/**
 * Inhalt und Lead ersetzen (Ebenenwechsel, Ansicht), Zähler laufen vom alten Wert weiter.
 * Der Rest der Ansicht (Unterreiter, Listener am Root) bleibt.
 */
export function ersetzeInhalt(root, modell, zustand, kontext, { posterCache }) {
  const vorher = liesZaehler(root);
  const inhalt = root.querySelector('[data-auswertung-inhalt]');
  stoppeAmpel(root);
  entferneFilterPanels();
  if (inhalt) inhalt.innerHTML = renderInhalt(modell, zustand, kontext);
  root.querySelectorAll('[data-auswertung-ansicht].tab-button').forEach((btn) => {
    const an = btn.dataset.auswertungAnsicht === zustand.ansicht;
    btn.classList.toggle('active', an);
    btn.setAttribute('aria-selected', String(an));
  });
  gleicheKategorienAn(root, zustand, modell, kontext);
  belebeAnsicht(root, modell, { vorher, posterCache });
}

/**
 * @param {HTMLElement} root - [data-auswertung]
 * @param {object} opts
 * @param {() => object} opts.modell - aktuelles Modell
 * @param {object} opts.zustand - wird bei Filter und Sortierung beschrieben
 * @param {{ team: boolean }} opts.kontext
 * @param {Map} opts.posterCache
 * @param {(ansicht: string, ziel?: { postId?: string, einheitId?: string }) => void} opts.onAnsicht
 * @param {(einheit: object, post: object) => void} [opts.onVideoTab]
 * @param {(kategorie: string) => void} [opts.onKategorie] - nach dem Wechsel der Kategorie (z. B. URL nachziehen)
 * @param {(post: object, plattform: string, knopf: HTMLElement) => void} [opts.onSpiegeln] - Plus an der Zeile, nur mit `kontext.spiegeln`
 * @param {string} [opts.kampagneId] - für Kopf und Logo von „PDF-Export“ (Team und Kunde; ohne ID kein Export)
 * @returns {() => void} cleanup
 */
export function bindeAnsicht(root, { modell, zustand, kontext, posterCache, onAnsicht, onVideoTab, onKategorie, onSpiegeln, kampagneId }) {
  const abort = new AbortController();
  const { signal } = abort;
  const loesePdf = kampagneId ? bindeAuswertungPdf(root, { modell, zustand, kontext, kampagneId }) : null;

  /**
   * Kopfzeile sofort, Creator-Gruppen nach Sortierung oder Filter animiert: wegfallende blenden
   * aus, die übrigen gleiten an ihren Platz, neue blenden ein.
   */
  const zeichneTabelle = () => {
    const table = root.querySelector('[data-auswertung-table]');
    if (!table) return;
    const m = modellDerKategorie(modell(), zustand.kategorie);
    const sub = root.querySelector('[data-auswertung-tabelle-sub]');
    if (sub) sub.textContent = tabellenSub(m, { team: kontext.team, filter: zustand.filter });
    syncSortHeaders(root.querySelector('[data-auswertung-thead]'), zustand.sort);
    wechsleZeilen(table, renderTabellenGruppen(m, { sort: zustand.sort, team: kontext.team, filter: zustand.filter, zeigeKosten: kontext.zeigeKosten, spiegeln: kontext.spiegeln }), {
      huelle: table.closest('.auswertung-tabelle'),
      danach: () => ladePoster(table, m, posterCache)
    });
  };

  bindSortableHeaders(root, {
    signal,
    getSort: () => zustand.sort,
    defaultAscending: () => false,
    onChange: (sort) => {
      zustand.sort = sort;
      zeichneTabelle();
    }
  });

  // Kacheln und Tabelle ändern sich zusammen: den ganzen Inhalt neu setzen, Zähler laufen weiter
  const loeseKategorien = bindSegmentSwitches(root, (_id, wert) => {
    zustand.kategorie = kategorieWert(wert);
    ersetzeInhalt(root, modell(), zustand, kontext, { posterCache });
    onKategorie?.(zustand.kategorie);
  }, { attr: KATEGORIE_ATTR });

  bindFilterSelects(root, { signal });
  root.addEventListener('change', (e) => {
    const neu = filterAusEvent(e);
    if (!neu) return;
    zustand.filter = { ...zustand.filter, [neu.key]: neu.werte };
    zeichneTabelle();
  }, { signal });

  const oeffne = (zeile) => {
    const m = modell();
    const post = m.posts.find(p => p.id === zeile.dataset.postId);
    if (!post) return;
    oeffnePostPanel({
      post,
      einheit: m.einheitenById.get(post.einheitId),
      team: kontext.team,
      posterCache,
      zurueck: zeile,
      onErfassen: () => onAnsicht('erfassen', { postId: post.id }),
      onVideoTab
    });
  };

  root.addEventListener('click', (e) => {
    const creator = e.target.closest('a[data-auswertung-creator]');
    if (creator) {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      window.navigateTo?.(creator.getAttribute('href'));
      return;
    }
    const ansicht = e.target.closest('[data-auswertung-ansicht]');
    if (ansicht) { onAnsicht(ansicht.dataset.auswertungAnsicht); return; }
    // Rang und Creator gehören zur ganzen Gruppe, nicht zum Post der ersten Zeile
    if (e.target.closest('[data-auswertung-gruppenkopf]')) return;
    const spiegeln = e.target.closest('[data-auswertung-spiegeln]');
    if (spiegeln) {
      const post = modell().posts.find(p => p.id === spiegeln.dataset.auswertungSpiegeln);
      if (post && kontext.spiegeln) onSpiegeln?.(post, spiegeln.dataset.plattform, spiegeln);
      return;
    }
    const erfassen = e.target.closest('[data-auswertung-erfassen], [data-auswertung-erfassen-einheit]');
    if (erfassen) {
      onAnsicht('erfassen', { postId: erfassen.dataset.auswertungErfassen, einheitId: erfassen.dataset.auswertungErfassenEinheit });
      return;
    }
    const zeile = e.target.closest('tr[data-post-id]');
    if (zeile && !e.target.closest('a, button')) oeffne(zeile);
  }, { signal });

  root.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const zeile = e.target.closest('tr[data-post-id], tr.auswertung-zeile--offen');
    if (!zeile || e.target !== zeile) return;
    e.preventDefault();
    if (zeile.dataset.postId) oeffne(zeile);
    else zeile.click();
  }, { signal });

  return () => {
    abort.abort();
    loeseKategorien();
    loesePdf?.();
    entferneFilterPanels();
  };
}
