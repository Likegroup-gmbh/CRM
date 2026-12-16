// spaltenFeldtypen.js
// Typen und Ebenen eigener Spalten, wie sie das Spalten-Formular anbietet.
// Welche davon eine Tabelle kennt, gibt ihre Spaltenpflege vor (pflege.typen).

export const FELDTYPEN = [
  { value: 'text', label: 'Text' },
  { value: 'comment', label: 'Kommentar' },
  { value: 'link', label: 'Link' },
  { value: 'date', label: 'Datum' },
  { value: 'boolean', label: 'Ja/Nein' },
  { value: 'dropdown', label: 'Dropdown' },
  { value: 'number', label: 'Zahl' },
  { value: 'upload', label: 'Upload' }
];

// Beim Bearbeiten darf der Typ nur innerhalb dieser Gruppe wechseln: die Werte
// liegen als reiner Text vor, alle anderen Typen haetten inkompatible Daten
// (Checkbox, Datum, Zahl, Dropdown-Optionen, Upload-Assets).
export const TEXT_ARTIGE_TYPEN = ['text', 'comment', 'link'];

export const EBENEN = [
  { value: 'kooperation', label: 'Pro Kooperation', hinweis: 'Ein Wert pro Zeile.' },
  { value: 'video', label: 'Pro Video', hinweis: 'Ein Wert je Video, gestapelt.' }
];

export function feldtypLabel(value) {
  return FELDTYPEN.find(typ => typ.value === value)?.label || value;
}

/** Typen, die das Formular zeigt: neu alle der Tabelle, beim Bearbeiten nur erlaubte Wechsel. */
export function waehlbareTypen(erlaubt, spalte = null) {
  const typen = FELDTYPEN.filter(typ => erlaubt.includes(typ.value));
  if (!spalte) return typen;
  if (!TEXT_ARTIGE_TYPEN.includes(spalte.field_type)) return typen.filter(typ => typ.value === spalte.field_type);
  return typen.filter(typ => TEXT_ARTIGE_TYPEN.includes(typ.value));
}

/** Kunde darf nur ausfüllen, was er sieht, und nie einen Upload. */
export function kundeDarfAusfuellen({ field_type: typ, visible_for_kunden: sichtbar }) {
  return Boolean(sichtbar) && typ !== 'upload';
}
