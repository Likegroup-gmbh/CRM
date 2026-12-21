// dashboardRechnungSchritt.js
// Ablauf von Schritt 2 „PDF hochladen“: PDF wählen → ablegen → Liky liest → prüfen und korrigieren →
// einreichen. „Neu hochladen“ an einer zurückgewiesenen Rechnung startet denselben Ablauf für diese Zeile.

import { schritt2Html } from './dashboardRechnungSchrittHtml.js';
import { betragLesen, pruefePdf } from './dashboardRechnungenModell.js';

const LEER_WERTE = {
  rechnungsnummer: null, rechnungsdatum: null, nettobetrag: null, ust_prozent: null,
  zusatzkosten: 0, skonto: false, po_nummer: null,
};

function neuerZustand() {
  return {
    phase: 'leer', file: null, pfad: null, gelesen: null, likyFehler: false,
    werte: { ...LEER_WERTE }, erwartet: {}, bearbeiten: null, fehler: null, ersetzen: null,
  };
}

/** Wert aus der offenen Korrektur übernehmen; false, wenn die Eingabe nicht passt. */
function uebernimm(st, zeile) {
  const key = zeile.dataset.zeile;
  const roh = zeile.querySelector('[data-eingabe]')?.value ?? '';
  const w = st.werte;
  if (key === 'nettobetrag') {
    const n = betragLesen(roh);
    if (!(n > 0)) return false;
    w.nettobetrag = n;
  } else if (key === 'zusatz') {
    const n = roh.trim() ? betragLesen(roh) : 0;
    if (n === null) return false;
    w.zusatzkosten = n;
    w.skonto = zeile.querySelector('[data-skonto]')?.checked === true;
  } else if (key === 'ust_prozent') {
    w.ust_prozent = Number(roh);
  } else if (key === 'rechnungsdatum') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(roh)) return false;
    w.rechnungsdatum = roh;
  } else {
    if (!roh.trim()) return false;
    w[key] = roh.trim();
  }
  return true;
}

/**
 * @param {HTMLElement} karte - Element von Schritt 2
 * @param {{ sperre, zahlung: { tage } }} daten - Antwort der Aktion `rechnungen`
 * @param {{ ablegen, lesen, einreichen, onSperreTab, onEingereicht }} aktionen
 * @returns {{ neuHochladen: (rechnung) => void }}
 */
export function bindeSchritt2(karte, daten, aktionen) {
  let st = neuerZustand();
  const ansicht = { sperre: daten.sperre, tage: daten.zahlung?.tage ?? null };

  function zeichne() {
    karte.innerHTML = schritt2Html(st, ansicht);
  }

  async function starte(file) {
    if (!file) return;
    const problem = pruefePdf(file);
    if (problem) {
      st = { ...neuerZustand(), ersetzen: st.ersetzen, fehler: problem };
      zeichne();
      return;
    }
    st = { ...neuerZustand(), ersetzen: st.ersetzen, phase: 'liest', file };
    zeichne();
    const abgelegt = await aktionen.ablegen(file);
    if (st.file !== file) return;
    if (!abgelegt.ok) {
      st = { ...neuerZustand(), ersetzen: st.ersetzen, fehler: abgelegt.fehler };
      zeichne();
      return;
    }
    const gelesen = await aktionen.lesen(abgelegt.pfad);
    if (st.file !== file) return;
    if (!gelesen.ok) {
      st = { ...neuerZustand(), ersetzen: st.ersetzen, fehler: gelesen.fehler };
      zeichne();
      return;
    }
    const d = gelesen.data;
    st = {
      ...st,
      phase: 'gelesen',
      pfad: abgelegt.pfad,
      gelesen: d.gelesen,
      likyFehler: !d.gelesen,
      werte: d.gelesen ? { ...LEER_WERTE, ...d.gelesen } : { ...LEER_WERTE },
      erwartet: d.erwartet || {},
    };
    delete st.werte.marke_genannt;
    zeichne();
  }

  async function einreichen() {
    st = { ...st, phase: 'sendet', fehler: null };
    zeichne();
    const antwort = await aktionen.einreichen({
      pfad: st.pfad, werte: st.werte, fileName: st.file?.name, rechnungId: st.ersetzen?.id || null,
    });
    if (antwort.ok) {
      aktionen.onEingereicht({ nummer: antwort.data.nummer, faelligAm: antwort.data.faelligAm });
      return;
    }
    st = { ...st, phase: 'gelesen', fehler: antwort.fehler };
    zeichne();
  }

  karte.addEventListener('click', (e) => {
    const ziel = e.target.closest('button');
    if (!ziel || ziel.disabled) return;
    if (ziel.matches('[data-pdf-waehlen]')) karte.querySelector('[data-pdf-input]')?.click();
    else if (ziel.matches('[data-sperre-tab]')) aktionen.onSperreTab(ziel.dataset.sperreTab);
    else if (ziel.matches('[data-korrigieren]')) {
      st = { ...st, bearbeiten: ziel.closest('[data-zeile]').dataset.zeile };
      zeichne();
      karte.querySelector('[data-eingabe]')?.focus();
    } else if (ziel.matches('[data-abbrechen]')) {
      st = { ...st, bearbeiten: null };
      zeichne();
    } else if (ziel.matches('[data-uebernehmen]')) {
      const zeile = ziel.closest('[data-zeile]');
      if (!uebernimm(st, zeile)) {
        zeile.querySelector('[data-eingabe]')?.classList.add('is-fehler');
        return;
      }
      st = { ...st, bearbeiten: null };
      zeichne();
    } else if (ziel.matches('[data-einreichen]')) einreichen();
  });
  karte.addEventListener('change', (e) => {
    if (!e.target.matches('[data-pdf-input]')) return;
    starte(e.target.files?.[0]);
  });
  karte.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.matches('input[data-eingabe]')) {
      e.preventDefault();
      karte.querySelector('[data-uebernehmen]')?.click();
    } else if (e.key === 'Escape' && st.bearbeiten) {
      karte.querySelector('[data-abbrechen]')?.click();
    }
  });
  karte.addEventListener('dragover', (e) => {
    if (!e.target.closest('[data-ablage]')) return;
    e.preventDefault();
    e.target.closest('[data-ablage]').classList.add('is-ziel');
  });
  karte.addEventListener('dragleave', (e) => e.target.closest('[data-ablage]')?.classList.remove('is-ziel'));
  karte.addEventListener('drop', (e) => {
    if (!e.target.closest('[data-ablage]')) return;
    e.preventDefault();
    starte(e.dataTransfer?.files?.[0]);
  });

  zeichne();
  return {
    neuHochladen(rechnung) {
      if (ansicht.sperre) return;
      st = { ...neuerZustand(), ersetzen: { id: rechnung.id, nummer: rechnung.nummer } };
      zeichne();
      karte.scrollIntoView({ behavior: 'smooth', block: 'start' });
      karte.querySelector('[data-pdf-input]')?.click();
    },
  };
}
