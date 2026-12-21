// rechnungZellen.js
// Zellen einer Rechnungszeile, die Rechnungsliste und Tab „Rechnungen“ der Produktion teilen.

import { avatarBubbles } from '../../core/components/AvatarBubbles.js';
import { renderVerknuepfungPill } from '../../core/ui/verknuepfungPill.js';
import { rechnungNettoGesamt, rechnungZusatzkosten } from '../../core/budget/rechnungNettoGesamt.js';
import { escapeHtml } from '../../core/format.js';
import { ZUR_PRUEFUNG, ZURUECKGEWIESEN, istEingereicht } from './rechnungStatus.js';

const currencyFormatter = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
const dateFormatter = new Intl.DateTimeFormat('de-DE');

export function formatRechnungCurrency(v) { return v == null ? '-' : currencyFormatter.format(v); }
export function formatRechnungDate(v) { return v ? dateFormatter.format(new Date(v)) : '-'; }

export function getRechnungRowClass(rechnung, today) {
  if (rechnung.status === 'Bezahlt') return 'rechnung-row-paid';
  if (rechnung.zahlungsziel) {
    const d = new Date(rechnung.zahlungsziel);
    d.setHours(0, 0, 0, 0);
    if (d < today) return 'rechnung-row-overdue';
  }
  return '';
}

export function renderRechnungCreatedBy(user) {
  if (!user || !user.name) return '-';
  return avatarBubbles.renderBubbles([{
    name: user.name, type: 'person', id: user.id,
    entityType: 'mitarbeiter', profile_image_url: user.profile_image_url
  }]);
}

export function renderRechnungKooperation(r) {
  return r.kooperation?.id
    ? renderVerknuepfungPill({ kind: 'kooperation', label: r.kooperation.name || '-', attrs: `data-table="kooperation" data-id="${r.kooperation.id}"` })
    : '-';
}

export function renderRechnungCreator(r) {
  return [r.creator?.vorname, r.creator?.nachname].filter(Boolean).join(' ') || '-';
}

/** Netto gesamt; bei Zusatzkosten mit Unterzeile, damit das Honorar ablesbar bleibt. */
export function renderRechnungNettoGesamt(r) {
  if (istEingereicht(r) || (r?.nettobetrag == null && r?.netto_gesamt == null)) return '-';
  const zusatz = rechnungZusatzkosten(r);
  const unterzeile = zusatz > 0
    ? `<div class="rechnung-netto-zusatz">davon Zusatzkosten ${formatRechnungCurrency(zusatz)}</div>`
    : '';
  return `${formatRechnungCurrency(rechnungNettoGesamt(r))}${unterzeile}`;
}

/** Status; Zur Prüfung ist ein Knopf, der den Drawer „Rechnung prüfen“ öffnet (rechnungPruefung.js). */
export function renderRechnungStatus(r, { kannPruefen = false } = {}) {
  if (r?.status === ZUR_PRUEFUNG) {
    return kannPruefen
      ? `<button type="button" class="status-badge status-info rechnung-status-pruefen" data-rechnung-pruefen="${escapeHtml(r.id)}" title="Rechnung prüfen">${ZUR_PRUEFUNG}</button>`
      : `<span class="status-badge status-info">${ZUR_PRUEFUNG}</span>`;
  }
  if (r?.status === ZURUECKGEWIESEN) {
    const grund = r.zurueckgewiesen_grund ? ` title="${escapeHtml(r.zurueckgewiesen_grund)}"` : '';
    return `<span class="status-badge status-error"${grund}>${ZURUECKGEWIESEN}</span>`;
  }
  return escapeHtml(r?.status || '-');
}

export function renderRechnungPreisProVideo(r) {
  return r.videoanzahl && r.nettobetrag ? formatRechnungCurrency(r.nettobetrag / r.videoanzahl) : '-';
}

export function renderRechnungKsk(r) {
  if (r.rechnungstyp === 'contracting') {
    return r.ksk_pflichtig ? '<span class="status-badge status-erfolg">Ja</span>' : '<span class="status-badge status-inactive">Nein</span>';
  }
  return (parseFloat(r.ksk_betrag) || 0) > 0
    ? `<span title="KSK-Selbstzahler: Betrag geht an den Creator — keine separate Abgabe an die Künstlersozialkasse">${formatRechnungCurrency(r.ksk_betrag)} · Creator führt selbst ab</span>`
    : '—';
}
