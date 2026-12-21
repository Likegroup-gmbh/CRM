// dashboardSkripte.js
// Kooperation · Skripte (Paper 04 · Skripte): Tabelle der Skripte mit Kundenfreigabe, ein Klick öffnet
// das Skript zum Lesen (dashboardSkriptLesen.js) mit den Rückfragen rechts
// (dashboardSkriptRueckfragen.js). PDF wie das Anschreiben-PDF des Teams, mit Hook-Varianten.

import { escapeHtml } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';
import { kooperationsKopfHtml } from './dashboardKooperationKopf.js';
import { abschnittKopfHtml } from './dashboardRohmaterial.js';
import { skriptKicker, skriptLesenHtml } from './dashboardSkriptLesen.js';
import { bindeRueckfragen, rueckfragenHtml } from './dashboardSkriptRueckfragen.js';

const FREIGEGEBEN = '<span class="cdash-tag is-erfolg">Freigegeben</span>';

const untertitel = (n) => `${n} ${n === 1 ? 'Skript' : 'Skripte'} mit Kundenfreigabe`;

function listeHtml(skripte) {
  return `
    <div class="cdash-skripte__kopf">
      ${abschnittKopfHtml('Skripte', untertitel(skripte.length))}
      <button type="button" class="mdc-btn mdc-btn--cancel mdc-btn--sm" data-alle-pdf>${icon('arrow-down-tray', { size: 14 })}<span>Alle herunterladen</span></button>
    </div>
    <div class="cdash-vtab cdash-stabelle">
      <table class="cdash-vtab__tabelle">
        <thead><tr>
          <th class="cdash-vtab__kopf is-skript">Skript</th>
          <th class="cdash-vtab__kopf is-status">Status</th>
          <th class="cdash-vtab__kopf is-oeffnen"></th>
        </tr></thead>
        <tbody>${skripte.map((s) => `
          <tr class="cdash-stabelle__zeile" data-skript="${escapeHtml(s.id)}" tabindex="0">
            <td class="cdash-vtab__zelle is-skript">
              <span class="cdash-vtab__titel">${escapeHtml(s.titel)}</span>
              ${skriptKicker(s) ? `<span class="cdash-stabelle__unterzeile">${escapeHtml(skriptKicker(s))}</span>` : ''}
            </td>
            <td class="cdash-vtab__zelle is-status">${FREIGEGEBEN}</td>
            <td class="cdash-vtab__zelle is-oeffnen">${icon('chevron-right', { size: 16 })}</td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>`;
}

function wahlHtml(skripte, gewaehlt) {
  const aktuell = skripte.find((s) => s.id === gewaehlt);
  return `
    <div class="cdash-skriptwahl" data-wahl>
      <button type="button" class="cdash-skriptwahl__knopf" data-wahl-knopf aria-haspopup="listbox" aria-expanded="false">
        <span class="cdash-skriptwahl__text">${escapeHtml(aktuell?.titel || 'Skript wählen')}</span>
        ${icon('chevron-down', { size: 14 })}
      </button>
      <div class="cdash-skriptwahl__panel" data-wahl-panel hidden role="listbox">
        <button type="button" class="cdash-skriptwahl__eintrag" data-wahl-alle>Alle Skripte</button>
        <div class="cdash-skriptwahl__trenner"></div>
        ${skripte.map((s) => `
          <button type="button" class="cdash-skriptwahl__eintrag${s.id === gewaehlt ? ' is-aktiv' : ''}" data-wahl-skript="${escapeHtml(s.id)}" role="option">
            <span class="cdash-skriptwahl__titel">${escapeHtml(s.titel)}</span>${FREIGEGEBEN}
          </button>`).join('')}
      </div>
    </div>`;
}

function detailHtml(skripte, gewaehlt) {
  return `
    <div class="cdash-skripte__kopf">
      <div class="cdash-skripte__links">
        ${abschnittKopfHtml('Skripte', untertitel(skripte.length))}
        ${wahlHtml(skripte, gewaehlt)}
      </div>
      <button type="button" class="mdc-btn mdc-btn--cancel mdc-btn--sm" data-pdf>${icon('arrow-down-tray', { size: 14 })}<span>Als PDF</span></button>
    </div>
    <div class="cdash-skripte__spalten" data-spalten><div class="cdash-laden">Wird geladen …</div></div>`;
}

async function pdfLaden(details, liste, creator, dateiname) {
  const { downloadSkriptePdf } = await import('../skripte/skriptPdfDownload.js');
  const verknuepfungen = new Map(details.map((s) => {
    const eintrag = liste.find((e) => e.id === s.id);
    return [s.id, creator ? [{ position: eintrag?.videos?.[0] ?? 0, kooperation: { creator } }] : []];
  }));
  await downloadSkriptePdf(details, { dateiname, verknuepfungenNachId: verknuepfungen, mitHookVarianten: true });
}

async function mitKnopf(knopf, arbeit) {
  const label = knopf.querySelector('span');
  const vorher = label.textContent;
  knopf.disabled = true;
  label.textContent = 'Wird erstellt …';
  try {
    await arbeit();
  } finally {
    knopf.disabled = false;
    label.textContent = vorher;
  }
}

/**
 * @param {{ inhalt: HTMLElement, links: HTMLElement }} rahmen
 * @param {object} koop - Kopf der Kooperation
 * @param {{ skripte: object[] }} daten - Antwort der Aktion `skripte` (Liste)
 * @param {{ onZurueck, ichName, laden: (opts) => Promise<object|null>, senden: (skriptId, body) => Promise<object> }} opts
 * @returns {() => void} Aufräumen
 */
export function renderSkripte(rahmen, koop, daten, opts) {
  const { inhalt: ziel, links } = rahmen;
  const skripte = daten.skripte || [];
  let aufraeumen = () => {};
  let lauf = 0;
  links.innerHTML = '';
  ziel.innerHTML = `
    <article class="cdash-seite cdash-seite--band">
      ${kooperationsKopfHtml(koop)}
      <section class="cdash-abschnitt cdash-skripte" data-skripte></section>
    </article>`;
  ziel.querySelector('[data-zurueck]').addEventListener('click', opts.onZurueck);
  const bereich = ziel.querySelector('[data-skripte]');

  const zeigeListe = () => {
    lauf += 1;
    aufraeumen();
    aufraeumen = () => {};
    bereich.innerHTML = listeHtml(skripte);
    bereich.querySelectorAll('[data-skript]').forEach((zeile) => {
      zeile.addEventListener('click', () => zeigeSkript(zeile.dataset.skript));
      zeile.addEventListener('keydown', (e) => { if (e.key === 'Enter') zeigeSkript(zeile.dataset.skript); });
    });
    const alle = bereich.querySelector('[data-alle-pdf]');
    alle.addEventListener('click', () => mitKnopf(alle, async () => {
      const antwort = await opts.laden({ alle: true });
      if (antwort?.details?.length) await pdfLaden(antwort.details, skripte, antwort.creator, `Skripte ${koop.name || ''}`.trim());
    }));
  };

  const bindeWahl = () => {
    const wahl = bereich.querySelector('[data-wahl]');
    const knopf = wahl.querySelector('[data-wahl-knopf]');
    const panel = wahl.querySelector('[data-wahl-panel]');
    const schliessen = () => { panel.hidden = true; knopf.setAttribute('aria-expanded', 'false'); };
    knopf.addEventListener('click', () => {
      panel.hidden = !panel.hidden;
      knopf.setAttribute('aria-expanded', String(!panel.hidden));
    });
    const aussen = (e) => { if (!wahl.contains(e.target)) schliessen(); };
    const taste = (e) => { if (e.key === 'Escape') schliessen(); };
    document.addEventListener('click', aussen);
    document.addEventListener('keydown', taste);
    panel.querySelector('[data-wahl-alle]').addEventListener('click', zeigeListe);
    panel.querySelectorAll('[data-wahl-skript]').forEach((b) => b.addEventListener('click', () => zeigeSkript(b.dataset.wahlSkript)));
    return () => {
      document.removeEventListener('click', aussen);
      document.removeEventListener('keydown', taste);
    };
  };

  async function zeigeSkript(skriptId) {
    aufraeumen();
    const dieser = ++lauf;
    const eintrag = skripte.find((s) => s.id === skriptId);
    bereich.innerHTML = detailHtml(skripte, skriptId);
    const wahlWeg = bindeWahl();
    aufraeumen = wahlWeg;
    const antwort = await opts.laden({ skriptId });
    const skript = antwort?.details?.[0];
    const spalten = bereich.querySelector('[data-spalten]');
    if (dieser !== lauf || !skript || !spalten) return;
    spalten.innerHTML = `
      <div class="cdash-skripte__haupt">${skriptLesenHtml(skript, eintrag)}</div>
      ${rueckfragenHtml(antwort.rueckfragen || [], opts.ichName)}`;
    const rueckfragenWeg = bindeRueckfragen(spalten.querySelector('.cdash-fragen'), spalten.querySelector('[data-lesen]'), {
      rueckfragen: antwort.rueckfragen || [],
      ichName: opts.ichName,
      senden: (body) => opts.senden(skriptId, body),
    });
    aufraeumen = () => { wahlWeg(); rueckfragenWeg(); };
    const pdf = bereich.querySelector('[data-pdf]');
    pdf.addEventListener('click', () => mitKnopf(pdf, () => pdfLaden([skript], skripte, antwort.creator)));
    window.scrollTo({ top: Math.min(window.scrollY, bereich.offsetTop), behavior: 'auto' });
  }

  zeigeListe();
  return () => aufraeumen();
}
