// kampagneKalenderPdfZeitraum.js
// Zeile „Zeitraum“ im PDF-Export der Kalender-Leiste (Paper „Components – Dropdown & Datum“, Abschnitt
// „Export Kalender mit Zeitraum“): wie angezeigt (Monat oder Woche, wie bisher), „Gesamte Kampagne“ (erstes
// bis letztes geplantes Video nach Suche und Chips) oder „Eigener Zeitraum“ mit den Zeilen Von und Bis
// (CustomDatePicker, tippbar, das Panel markiert die Spanne). „Videos im PDF“, Dateiname und „PDF erstellen“
// folgen der Wahl, ohne gültigen Zeitraum ist der Knopf gesperrt. Optik in kampagne-kalender-popover.css.

import { CustomDatePicker } from '../../core/components/CustomDatePicker.js';
import { setzeZeitraum } from '../../core/components/customDatePickerZeitraum.js';
import { renderTableSelect, tableSelect } from '../../core/components/TableSelect.js';
import { addDays, formatDateLocal, getMonthEnd, getMonthStart, getWeekStart, parseDateOnly } from '../../core/calendarDates.js';
import { imZeitraum, istZeitraum, kampagnenZeitraum, zeitraumTitel } from '../kalender-pdf/kalenderPdfModell.js';

export const ZEITRAUM_FELD = 'kk-pdf-zeitraum';
const DATUM = { von: 'kk-pdf-von', bis: 'kk-pdf-bis' };

/** Erster und letzter Tag des Zeitraums, den der Kalender zeigt (Vorbelegung für Von und Bis). */
export function angezeigteSpanne({ modus, anker }) {
  const tag = parseDateOnly(anker) || parseDateOnly(new Date());
  const [start, ende] = modus === 'woche'
    ? [getWeekStart(tag), addDays(getWeekStart(tag), 6)]
    : [getMonthStart(tag), getMonthEnd(tag)];
  return { von: formatDateLocal(start), bis: formatDateLocal(ende) };
}

/**
 * Ansicht fürs PDF nach der Wahl im Popover; null, wenn sie keinen Zeitraum ergibt.
 * @param {object} ansicht - Stand des Kalenders beim Öffnen (_pdfAnsicht)
 * @param {{ wahl: 'angezeigt'|'kampagne'|'eigen', von: string, bis: string }} wahl
 */
export function pdfAnsichtFuer(ansicht, { wahl, von, bis }, modell) {
  if (wahl === 'kampagne') {
    const spanne = kampagnenZeitraum(modell, ansicht);
    return spanne ? { ...ansicht, modus: 'zeitraum', ...spanne } : null;
  }
  if (wahl === 'eigen') {
    const eigen = { ...ansicht, modus: 'zeitraum', von, bis };
    return istZeitraum(eigen) ? eigen : null;
  }
  return ansicht;
}

function optionen(ansicht, modell, gesamtLabel) {
  const angezeigt = `${zeitraumTitel(ansicht.modus, ansicht.anker)} · ${ansicht.modus === 'woche' ? 'Woche' : 'Monat'}`;
  return [
    { value: 'angezeigt', label: angezeigt },
    { value: 'kampagne', label: gesamtLabel, disabled: !kampagnenZeitraum(modell, ansicht) },
    { value: 'eigen', label: 'Eigener Zeitraum' }
  ];
}

const datumHtml = (feld, label, wert) => `
      <div class="kk-pdf__zeile" data-kk-pdf-eigen hidden><dt>${label}</dt><dd class="kk-pdf__datum">${CustomDatePicker.render({
    inputId: DATUM[feld], field: DATUM[feld], label, variant: 'text', value: wert, inputClass: 'kk-pdf__datum-input'
  })}</dd></div>`;

export function installKalenderPdfZeitraum(proto) {
  Object.assign(proto, {
    /** Zeilen Zeitraum, Von und Bis; setzt die Wahl auf „wie angezeigt“ zurück. */
    _pdfZeitraumHtml(ansicht) {
      const spanne = angezeigteSpanne(ansicht);
      this.pdfWahl = { wahl: 'angezeigt', ...spanne };
      const gesamt = this.scope?.()?.umfang === 'auswahl' ? 'Gesamte Produktion' : 'Gesamte Kampagne';
      return `
      <div class="kk-pdf__zeile"><dt>Zeitraum</dt><dd class="kk-pdf__zeitraum">${renderTableSelect({
        field: ZEITRAUM_FELD, itemId: 'pdf', input: ZEITRAUM_FELD, value: 'angezeigt', options: optionen(ansicht, this.modell, gesamt)
      })}</dd></div>${datumHtml('von', 'Von', spanne.von)}${datumHtml('bis', 'Bis', spanne.bis)}`;
    },

    /** Listener im offenen Popover; die Rückgabe löst sie wieder (beim Schließen). */
    _bindePdfZeitraum(el, ansicht) {
      const ac = new AbortController();
      const loeseDatum = CustomDatePicker.bind(el, ac.signal);
      tableSelect.init();
      document.addEventListener('table-select-change', (e) => {
        const { field, value, element } = e.detail || {};
        if (field !== ZEITRAUM_FELD || !el.contains(element)) return;
        this.pdfWahl = { ...this.pdfWahl, wahl: value };
        this._pdfZeitraumNeu(el, ansicht);
        if (value === 'eigen') el.querySelector(`#${DATUM.von}`)?.focus({ preventScroll: true });
      }, { signal: ac.signal });
      const datumGeaendert = (e) => {
        if (!e.target.closest?.('.kk-pdf__datum')) return;
        this._pdfDatumGeaendert(el, e.target.id === DATUM.von);
        this._pdfZeitraumNeu(el, ansicht);
      };
      el.addEventListener('input', datumGeaendert, { signal: ac.signal });
      el.addEventListener('change', datumGeaendert, { signal: ac.signal });
      this._pdfZeitraumNeu(el, ansicht);
      return () => {
        ac.abort();
        loeseDatum();
      };
    },

    /** Bis darf nicht vor Von liegen: Von nach Bis zieht Bis mit. */
    _pdfDatumGeaendert(el, vonGeaendert) {
      const von = el.querySelector(`#${DATUM.von}`);
      const bis = el.querySelector(`#${DATUM.bis}`);
      const vonIso = CustomDatePicker.getValue(von);
      if (vonGeaendert && vonIso) {
        CustomDatePicker.setMin(bis, vonIso);
        if (CustomDatePicker.getValue(bis) && CustomDatePicker.getValue(bis) < vonIso) CustomDatePicker.setValue(bis, vonIso);
      }
      this.pdfWahl = { ...this.pdfWahl, von: vonIso, bis: CustomDatePicker.getValue(bis) };
    },

    /** Gewählte Ansicht fürs PDF (null = ungültig). */
    _pdfGewaehlt(ansicht) {
      return pdfAnsichtFuer(ansicht, this.pdfWahl, this.modell);
    },

    _pdfZeitraumNeu(el, ansicht) {
      const eigen = this.pdfWahl.wahl === 'eigen';
      el.querySelectorAll('[data-kk-pdf-eigen]').forEach((z) => { z.hidden = !eigen; });
      const von = el.querySelector(`#${DATUM.von}`);
      const bis = el.querySelector(`#${DATUM.bis}`);
      CustomDatePicker.setMin(bis, CustomDatePicker.getValue(von));
      setzeZeitraum(von, bis);
      const gewaehlt = this._pdfGewaehlt(ansicht);
      el.querySelector('[data-kk-pdf-videos]').textContent = gewaehlt ? `${imZeitraum(this.modell, gewaehlt).length} geplant` : '–';
      el.querySelector('[data-kk-pdf-erstellen]').disabled = !gewaehlt;
      void this._zeigeDateiname(el, gewaehlt);
    }
  });
}
