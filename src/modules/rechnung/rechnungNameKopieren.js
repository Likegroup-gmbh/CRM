// rechnungNameKopieren.js
// Namenszelle der Rechnungstabelle: oben der Name (Kooperation — Kampagne,
// bei Contracting der Vertrag), darunter die gespeicherte Nummer mit
// Kopier-Button (Inline-Feedback: Icon -> Haken, wie beim Adresse-Kopieren).
// Der Name wird nur angezeigt, gespeichert ist die Nummer. Kopiert werden
// beide, weil der Name in der Zelle abgeschnitten sein kann.

import { escapeHtml } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';
import { KampagneUtils } from '../kampagne/KampagneUtils.js';

const KOPIEREN_ICON = icon('document-duplicate');
const HAKEN_ICON = icon('check');
const FEEDBACK_MS = 1500;

export function rechnungAnzeigename(r) {
  if (r?.rechnungstyp === 'contracting') return String(r.auftrag?.auftragsname || '').trim() || null;
  const koop = String(r?.kooperation?.name || '').trim();
  const kampagne = r?.kampagne ? KampagneUtils.getDisplayName(r.kampagne) : '';
  if (koop && kampagne) return `${koop} — ${kampagne}`;
  return koop || kampagne || null;
}

export function renderRechnungName(r) {
  const nr = String(r?.rechnung_nr ?? '').trim();
  const name = rechnungAnzeigename(r);
  const nameZeile = name && name !== nr
    ? `<span class="rechnung-name" title="${escapeHtml(name)}">${escapeHtml(name)}</span>`
    : '';
  if (!nr) return nameZeile || '-';
  const kopie = escapeHtml(nameZeile ? `${name}\n${nr}` : nr);
  const hinweis = nameZeile ? 'Name und Nummer kopieren' : 'Rechnungsnummer kopieren';
  return `<span class="rechnung-nr-zelle">${nameZeile}<span class="rechnung-nr-zeile"><span class="rechnung-nr">${escapeHtml(nr)}</span><button type="button" class="rechnung-nr-kopieren" data-action="rechnung-nr-kopieren" data-copy="${kopie}" title="${hinweis}" aria-label="${hinweis}">${KOPIEREN_ICON}</button></span></span>`;
}

export function bindRechnungNameKopieren(root, signal) {
  root.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-action="rechnung-nr-kopieren"]');
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(btn.dataset.copy || '');
    } catch {
      window.toastSystem?.show('Rechnungsname konnte nicht kopiert werden', 'error');
      return;
    }
    btn.classList.add('is-kopiert');
    btn.innerHTML = HAKEN_ICON;
    clearTimeout(btn._feedbackTimer);
    btn._feedbackTimer = setTimeout(() => {
      btn.classList.remove('is-kopiert');
      btn.innerHTML = KOPIEREN_ICON;
    }, FEEDBACK_MS);
  }, { signal });
}
