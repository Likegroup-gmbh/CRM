// customDatePickerZeitraum.js
// Zeitraum im Datumspanel von CustomDatePicker (Paper „Datumspanel“ mit `bis`): zwei Felder Von und Bis
// markieren dieselbe Spanne, die Tage dazwischen grau, Start und Ende schwarz. Die Spanne steht als
// `data-range-von`/`data-range-bis` an beiden Pickern, renderCalendar fragt sie je Tag ab.

const pickerVon = (input) => input?.closest?.('[data-custom-datepicker]') || null;

/**
 * Spanne an beide Picker schreiben (nach jeder Änderung von Von oder Bis aufrufen).
 * Fehlt ein Datum, wird nur der vorhandene Rand markiert.
 */
export function setzeZeitraum(inputVon, inputBis) {
  const von = inputVon?.dataset.isoValue || '';
  const bis = inputBis?.dataset.isoValue || '';
  [pickerVon(inputVon), pickerVon(inputBis)].filter(Boolean).forEach((picker) => {
    if (von) picker.dataset.rangeVon = von;
    else delete picker.dataset.rangeVon;
    if (bis) picker.dataset.rangeBis = bis;
    else delete picker.dataset.rangeBis;
  });
}

/** Klassen eines Tages (`iso`) für die Spanne des Pickers; ohne Spanne keine. */
export function zeitraumKlassen(picker, iso) {
  const von = picker?.dataset.rangeVon || '';
  const bis = picker?.dataset.rangeBis || '';
  if (!von && !bis) return [];
  if (iso === von || iso === bis) return ['is-range-edge'];
  return von && bis && iso > von && iso < bis ? ['is-in-range'] : [];
}
