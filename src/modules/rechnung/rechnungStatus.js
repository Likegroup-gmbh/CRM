// rechnungStatus.js
// Status und Status-Tabs der Creator-Rechnungen, geteilt von der Rechnungsliste
// und dem Tab „Rechnungen“ der Produktion.

export const SKONTO_STATUS_TAB = 'skonto';

export const STATUS_OPTIONS = [
  { id: 'Offen', name: 'Offen' }, { id: 'Rückfrage', name: 'Rückfrage' },
  { id: 'Bezahlt', name: 'Bezahlt' }, { id: 'An Qonto gesendet', name: 'An Qonto gesendet' },
  { id: 'Marc an Qonto gesendet', name: 'Marc an Qonto gesendet' }
];

export const STATUS_TABS = [
  { id: 'alle', label: 'Alle' },
  ...STATUS_OPTIONS.map(o => ({ id: o.id, label: o.name })),
  { id: SKONTO_STATUS_TAB, label: 'Skonto' }
];

export function rechnungMatchesStatusTab(rechnung, tabId) {
  if (!tabId || tabId === 'alle') return true;
  if (tabId === SKONTO_STATUS_TAB) return rechnung?.skonto === true;
  return rechnung?.status === tabId;
}
