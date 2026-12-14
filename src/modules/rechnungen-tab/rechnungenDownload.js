// rechnungenDownload.js
// Popover „Rechnungen herunterladen“ unter dem Ghost der Werkzeugleiste (Paper „13 · Rechnungen ·
// Herunterladen offen“ und „Herunterladen · Varianten“). Einzeln lädt jede Datei nacheinander,
// Gesammelt fügt alle Belege zu einer PDF zusammen. Optik in rechnungen-tab.css.

import { renderSeitenButton } from '../../core/components/SeitenButton.js';
import { bindSegmentSwitches, renderSegmentSwitch } from '../../core/components/SegmentSwitch.js';
import { escapeHtml as esc } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';
import { belegeVon, ladeEinzeln, sammelPdf } from '../rechnung/rechnungBelege.js';
import { pruefeRechnungenRecht } from './rechnungenRecht.js';

export const MODUS = { einzeln: 'einzeln', gesammelt: 'gesammelt' };
const SEGMENT_ID = 'rechnungen-download-modus';

const HINWEIS = {
  einzeln: 'Jede Datei wird einzeln heruntergeladen, nacheinander. Rechnungen ohne Beleg werden übersprungen.',
  gesammelt: 'Alle Belege werden zu einer PDF zusammengefügt, sortiert nach Rechnungsname. Rechnungen ohne Beleg werden übersprungen.'
};

const zahl = (n, eins, viele) => `${n} ${n === 1 ? eins : viele}`;

/** Dateiname ohne Zeichen, die Betriebssysteme nicht mögen. */
export function sammelDateiname(name) {
  const sauber = String(name || 'Produktion').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim();
  return `Rechnungen – ${sauber || 'Produktion'}.pdf`;
}

/**
 * @param {{ umfang: string, rechnungen: Array, dateiname: string }} quelle
 * @param {{ modus: string, laeuft: boolean }} zustand
 */
export function downloadPopoverHtml({ umfang, rechnungen, dateiname }, { modus, laeuft }) {
  const { belege, ohneBeleg } = belegeVon(rechnungen);
  const gesammelt = modus === MODUS.gesammelt;
  const zeile = (label, wert) => `
    <div class="rechnungen-download__zeile"><dt>${esc(label)}</dt><dd>${wert}</dd></div>`;
  const fussText = gesammelt ? dateiname : zahl(belege.length, 'Datei', 'Dateien');
  let knopf = gesammelt ? 'PDF erstellen' : `${zahl(belege.length, 'Datei', 'Dateien')} laden`;
  if (laeuft) knopf = gesammelt ? 'PDF wird erstellt …' : 'Wird geladen …';

  return `
    <div class="rechnungen-download__kopf">
      <h3 class="rechnungen-download__titel" id="rechnungen-download-titel">Rechnungen herunterladen</h3>
      <p class="rechnungen-download__sub">Die Belege (PDF) dieser Kampagne.</p>
    </div>
    <div class="rechnungen-download__inhalt">
      <dl class="rechnungen-download__zeilen">
        ${zeile('Umfang', esc(umfang))}
        ${zeile('Rechnungen', String(rechnungen.length))}
        ${zeile('Belege im Download', esc(zahl(belege.length, 'PDF-Datei', 'PDF-Dateien')))}
        ${zeile('Ohne Beleg', ohneBeleg.length ? esc(zahl(ohneBeleg.length, 'Rechnung', 'Rechnungen')) : '–')}
        ${zeile('Download', renderSegmentSwitch({
          id: SEGMENT_ID,
          options: [{ value: MODUS.einzeln, label: 'Einzeln' }, { value: MODUS.gesammelt, label: 'Gesammelt' }],
          value: gesammelt ? MODUS.gesammelt : MODUS.einzeln
        }))}
      </dl>
      <p class="rechnungen-download__hinweis">${icon('information-circle')}<span>${esc(gesammelt ? HINWEIS.gesammelt : HINWEIS.einzeln)}</span></p>
    </div>
    <div class="rechnungen-download__fuss">
      <span class="rechnungen-download__datei" title="${esc(fussText)}">${esc(fussText)}</span>
      ${renderSeitenButton({
        label: knopf,
        icon: 'herunterladen',
        variant: 'main',
        disabled: laeuft || belege.length === 0,
        klasse: laeuft ? 'rechnungen-download__start--laeuft' : '',
        attrs: { 'data-rechnungen-download-start': '' }
      })}
    </div>`;
}

function toast(text, typ) {
  window.toastSystem?.show?.(text, typ);
}

async function starteEinzeln(belege) {
  toast(`Starte Download von ${zahl(belege.length, 'Datei', 'Dateien')} …`, 'info');
  const { geladen, fehler } = await ladeEinzeln(belege);
  toast(fehler ? `${geladen} geladen, ${fehler} fehlgeschlagen` : `${zahl(geladen, 'Datei', 'Dateien')} heruntergeladen`, fehler ? 'warning' : 'success');
}

async function starteGesammelt(belege, dateiname) {
  const { aufgenommen, uebersprungen } = await sammelPdf(belege, dateiname);
  if (!aufgenommen) {
    toast('Keiner der Belege ließ sich lesen, es wurde keine PDF erstellt', 'error');
    return;
  }
  const rest = uebersprungen ? `, ${uebersprungen} übersprungen` : '';
  toast(`${zahl(aufgenommen, 'Beleg', 'Belege')} in einer PDF${rest}`, uebersprungen ? 'warning' : 'success');
}

/**
 * Popover am Wrapper .rechnungen-download (Button [data-rechnungen-download] + Host [data-rechnungen-download-popover]).
 * @param {HTMLElement} wurzel
 * @param {() => { umfang: string, rechnungen: Array, dateiname: string }} quelle - beim Öffnen und Neuzeichnen gelesen
 * @param {AbortSignal} signal
 */
export function bindDownloadPopover(wurzel, quelle, signal) {
  const knopf = wurzel?.querySelector('[data-rechnungen-download]');
  const host = wurzel?.querySelector('[data-rechnungen-download-popover]');
  if (!knopf || !host) return { schliessen: () => {}, zeichnen: () => {} };
  const zustand = { offen: false, modus: MODUS.einzeln, laeuft: false };
  let segmentLoesen = () => {};

  // Hinweis und Fuß tauschen, der Umschalter bleibt stehen (Fokus und Thumb-Animation)
  const teilNeu = () => {
    const neu = document.createElement('div');
    neu.innerHTML = downloadPopoverHtml(quelle(), zustand);
    for (const sel of ['.rechnungen-download__hinweis', '.rechnungen-download__fuss']) {
      const ziel = host.querySelector(sel);
      const ersatz = neu.querySelector(sel);
      if (ziel && ersatz) ziel.replaceWith(ersatz);
    }
  };

  const zeichnen = () => {
    segmentLoesen();
    host.innerHTML = downloadPopoverHtml(quelle(), zustand);
    segmentLoesen = bindSegmentSwitches(host, (_id, wert) => {
      if (zustand.laeuft) return;
      zustand.modus = wert;
      teilNeu();
    });
  };

  const schliessen = () => {
    if (!zustand.offen || zustand.laeuft) return;
    zustand.offen = false;
    segmentLoesen();
    segmentLoesen = () => {};
    host.hidden = true;
    host.innerHTML = '';
    knopf.setAttribute('aria-expanded', 'false');
  };

  const oeffnen = () => {
    zustand.offen = true;
    host.hidden = false;
    knopf.setAttribute('aria-expanded', 'true');
    zeichnen();
  };

  const starten = async () => {
    try {
      pruefeRechnungenRecht();
    } catch {
      schliessen();
      return;
    }
    const { rechnungen, dateiname } = quelle();
    const { belege } = belegeVon(rechnungen);
    if (!belege.length) return;
    if (zustand.modus === MODUS.einzeln) {
      schliessen();
      await starteEinzeln(belege);
      return;
    }
    zustand.laeuft = true;
    teilNeu();
    try {
      await starteGesammelt(belege, dateiname);
    } catch (error) {
      console.error('❌ Sammel-PDF fehlgeschlagen:', error);
      toast('Die PDF konnte nicht erstellt werden', 'error');
    } finally {
      zustand.laeuft = false;
      schliessen();
    }
  };

  knopf.addEventListener('click', (e) => {
    e.preventDefault();
    if (zustand.offen) schliessen();
    else oeffnen();
  }, { signal });
  host.addEventListener('click', (e) => {
    if (e.target.closest('[data-rechnungen-download-start]')) void starten();
  }, { signal });
  document.addEventListener('click', (e) => {
    if (zustand.offen && !e.composedPath().includes(wurzel)) schliessen();
  }, { signal });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && zustand.offen) {
      schliessen();
      knopf.focus();
    }
  }, { signal });
  signal.addEventListener('abort', () => segmentLoesen());

  return { schliessen, zeichnen: () => { if (zustand.offen) zeichnen(); } };
}
