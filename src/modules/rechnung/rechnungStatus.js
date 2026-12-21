// rechnungStatus.js
// Status und Status-Tabs der Creator-Rechnungen, geteilt von der Rechnungsliste
// und dem Tab „Rechnungen“ der Produktion.
// Zur Prüfung und Zurückgewiesen setzt nur das Creator-Dashboard bzw. der Drawer „Rechnung prüfen“,
// deshalb stehen sie nicht in STATUS_OPTIONS (Status ändern), wohl aber als Filter-Tab.

export const SKONTO_STATUS_TAB = 'skonto';
export const ZUR_PRUEFUNG = 'Zur Prüfung';
export const ZURUECKGEWIESEN = 'Zurückgewiesen';

export const STATUS_OPTIONS = [
  { id: 'Offen', name: 'Offen' }, { id: 'Rückfrage', name: 'Rückfrage' },
  { id: 'Bezahlt', name: 'Bezahlt' }, { id: 'An Qonto gesendet', name: 'An Qonto gesendet' },
  { id: 'Marc an Qonto gesendet', name: 'Marc an Qonto gesendet' }
];

export const STATUS_TABS = [
  { id: 'alle', label: 'Alle' },
  { id: ZUR_PRUEFUNG, label: ZUR_PRUEFUNG },
  ...STATUS_OPTIONS.map(o => ({ id: o.id, label: o.name })),
  { id: ZURUECKGEWIESEN, label: ZURUECKGEWIESEN },
  { id: SKONTO_STATUS_TAB, label: 'Skonto' }
];

/** Aus dem Creator-Dashboard eingereicht und noch nicht bestätigt: keine Beträge, nicht bearbeitbar. */
export function istEingereicht(rechnung) {
  return rechnung?.status === ZUR_PRUEFUNG || rechnung?.status === ZURUECKGEWIESEN;
}

/** Optionen fürs ⋯-Menü einer Zeile: eingereichte Rechnungen nur ansehen, herunterladen, löschen. */
export function rechnungAktionenOptionen(r, { statusOptions = STATUS_OPTIONS, isAdmin = false } = {}) {
  if (istEingereicht(r)) return { onlyActions: ['view', 'download', 'delete'] };
  return {
    statusOptions,
    currentStatus: { id: r?.status, name: r?.status },
    restrictToPaid: r?.status === 'Bezahlt' && !isAdmin
  };
}

export function rechnungMatchesStatusTab(rechnung, tabId) {
  if (!tabId || tabId === 'alle') return true;
  if (tabId === SKONTO_STATUS_TAB) return rechnung?.skonto === true;
  return rechnung?.status === tabId;
}
