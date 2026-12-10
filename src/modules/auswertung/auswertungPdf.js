// auswertungPdf.js
// „PDF-Export“ der Auswertung (Produktions-Tab und Kampagnenseite), wie der PDF-Export des Kalenders:
// der Knopf (auswertungPdfKnopf.js) öffnet ein Popover mit dem, was ins PDF kommt, „PDF erstellen“
// druckt das Report-PDF (ADR 0080) über dieselbe Strecke wie PDF-Vorlagen. Gedruckt wird die Sicht
// beim Öffnen (Ebene, Kategorie, Filter, auswertungPdfModell.js); Blättern danach ändert das PDF nicht.
// Den Ist-CPM gibt es nur mit Preis-Sicht, dort vorgewählt und im Popover abwählbar.

import { escapeHtml as esc } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';
import { renderSeitenButton } from '../../core/components/SeitenButton.js';
import { bindSegmentSwitches, renderSegmentSwitch } from '../../core/components/SegmentSwitch.js';
import { oeffneLeistenPopover } from '../kampagne/kampagneKalenderPopover.js';
import { ladeKalenderKopf } from '../kalender-pdf/kalenderPdfQuelle.js';
import { posterLinks } from '../report-pdf/reportPdfQuelle.js';
import { posterRefs, reportPdfVm } from '../report-pdf/reportPdfModell.js';
import { dateinameFuer, erzeugeReportPdf } from '../report-pdf/reportPdfJob.js';
import { MAX_JE_SEITE } from '../report-pdf/reportPdfSeiten.js';
import { bestaetigtePosts } from './auswertungKennzahlen.js';
import { plural } from './auswertungFormat.js';
import { PDF_KNOPF, pdfLaeuft, setzePdfLaeuft } from './auswertungPdfKnopf.js';
import { filterText, kategorieLabel, pdfKopf, pdfModell } from './auswertungPdfModell.js';

const TITEL_ID = 'auswertung-pdf-titel';
const CPM_ATTR = 'data-auswertung-pdf-cpm';
const CPM_OPTIONEN = [{ value: 'mit', label: 'Mit' }, { value: 'ohne', label: 'Ohne' }];
const HINWEIS_KUNDE = 'Nur bestätigte Posts, nach Posting-Datum sortiert.';
const HINWEIS = `${HINWEIS_KUNDE} Das PDF geht an den Kunden: Kosten stehen nie darin.`;
const HINWEIS_CPM = ' Der Ist-CPM (VK je 1.000 Aufrufe) nur mit „Mit“.';
const HINWEIS_CPM_KUNDE = ' Der Ist-CPM (Kosten je 1.000 Aufrufe) nur mit „Mit“.';

const toast = (type, text) => window.toastSystem?.show?.(text, type);

const zeileHtml = (label, wert) => `
      <div class="kk-pdf__zeile"><dt>${esc(label)}</dt><dd>${esc(wert)}</dd></div>`;

function hinweis({ team, zeigeKosten }) {
  const cpm = team ? HINWEIS_CPM : HINWEIS_CPM_KUNDE;
  return (team ? HINWEIS : HINWEIS_KUNDE) + (zeigeKosten ? cpm : '');
}

function popoverHtml({ modell, m, sicht, zeigeKosten, mitCpm, team }) {
  const posts = bestaetigtePosts(m.posts).length;
  const cpm = zeigeKosten ? `
      <div class="kk-pdf__zeile"><dt>Ist-CPM</dt><dd>${renderSegmentSwitch({ id: 'Ist-CPM', options: CPM_OPTIONEN, value: mitCpm ? 'mit' : 'ohne', attr: CPM_ATTR })}</dd></div>` : '';
  return `
    <div class="kk-popover__kopf">
      <div class="kk-popover__titelblock">
        <h3 class="kk-popover__titel" id="${TITEL_ID}">Auswertung als PDF exportieren</h3>
        <p class="kk-popover__text">Das PDF zeigt genau das, was du gerade siehst.</p>
      </div>
    </div>
    <dl class="kk-pdf__werte">
      ${zeileHtml('Ebene', m.titel)}
      ${zeileHtml('Kategorie', kategorieLabel(sicht.kategorie))}
      ${zeileHtml('Filter', filterText(modell, sicht))}
      ${zeileHtml('Posts im PDF', posts ? plural(posts, 'Post', 'Posts') : 'keine')}${cpm}
    </dl>
    <p class="kk-pdf__hinweis">${icon('information-circle')}<span>${esc(hinweis({ team, zeigeKosten }))}</span></p>
    <div class="kk-popover__fuss">
      <span class="kk-pdf__datei" data-auswertung-pdf-datei></span>
      ${renderSeitenButton({
        icon: 'herunterladen', label: 'PDF erstellen', variant: 'main',
        disabled: !posts, title: posts ? '' : 'In dieser Sicht gibt es keinen bestätigten Post.',
        attrs: { 'data-auswertung-pdf-erstellen': '' }
      })}
    </div>`;
}

/**
 * @param {HTMLElement} root - [data-auswertung]; das Popover hängt daran
 * @param {{ modell: () => object, zustand: object, kontext: { team?: boolean, zeigeKosten?: boolean }, kampagneId: string }} opts
 * @returns {() => void} cleanup
 */
export function bindeAuswertungPdf(root, { modell, zustand, kontext, kampagneId }) {
  const abort = new AbortController();
  let pop = null;
  let kopf = null;
  let mitCpm = true;

  /** Kampagne und Kundenlogo einmal; ein Fehlschlag wird beim nächsten Klick neu versucht. */
  const ladeKopf = () => {
    kopf ||= ladeKalenderKopf(kampagneId).catch((err) => {
      kopf = null;
      throw err;
    });
    return kopf;
  };

  const zeigeDateiname = async (el, m, sicht) => {
    const feld = el.querySelector('[data-auswertung-pdf-datei]');
    try {
      const { kampagne } = await ladeKopf();
      const name = dateinameFuer(pdfKopf(m, { kampagne, kategorie: sicht.kategorie }).titel);
      feld.textContent = name;
      feld.title = name;
    } catch {
      feld.textContent = '';
    }
  };

  /** Poster-Links leben nur Minuten: erst direkt vor dem Druck holen. */
  const exportiere = async (m, sicht, cpm) => {
    setzePdfLaeuft(true);
    try {
      const [{ kampagne, kunde }, posterUrls] = await Promise.all([ladeKopf(), posterLinks(posterRefs(m))]);
      const vm = reportPdfVm(m, { ...pdfKopf(m, { kampagne, kategorie: sicht.kategorie }), kunde, posterUrls, mitCpm: cpm });
      await erzeugeReportPdf({ vm, maxJeSeite: MAX_JE_SEITE });
    } catch (err) {
      console.error('Auswertung: PDF-Export fehlgeschlagen', err);
      toast('error', `Auswertungs-PDF fehlgeschlagen: ${err?.message || 'Unbekannt'}`);
    } finally {
      setzePdfLaeuft(false);
    }
  };

  const oeffne = (knopf) => {
    const basis = modell();
    if (pdfLaeuft() || !basis) return;
    const zeigeKosten = kontext.zeigeKosten === true;
    const sicht = { kategorie: zustand.kategorie, filter: { ...zustand.filter } };
    const m = pdfModell(basis, sicht);
    let loeseCpm = null;
    pop = oeffneLeistenPopover({
      pane: root,
      knopf,
      klasse: 'kk-popover--pdf auswertung-pdf',
      titelId: TITEL_ID,
      html: popoverHtml({ modell: basis, m, sicht, zeigeKosten, mitCpm, team: kontext.team === true }),
      ausrichtung: 'rechts',
      onZu: () => { loeseCpm?.(); pop = null; }
    });
    const { el } = pop;
    if (zeigeKosten) loeseCpm = bindSegmentSwitches(el, (_id, wert) => { mitCpm = wert === 'mit'; }, { attr: CPM_ATTR });
    el.querySelector('[data-auswertung-pdf-erstellen]').addEventListener('click', () => {
      pop?.schliesse();
      void exportiere(m, sicht, zeigeKosten && mitCpm);
    });
    void zeigeDateiname(el, m, sicht);
  };

  root.addEventListener('click', (e) => {
    const knopf = e.target.closest(`[${PDF_KNOPF}]`);
    if (!knopf || knopf.disabled) return;
    if (pop) pop.schliesse();
    else oeffne(knopf);
  }, { signal: abort.signal });

  return () => {
    abort.abort();
    pop?.schliesse();
  };
}
