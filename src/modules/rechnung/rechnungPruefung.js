// rechnungPruefung.js
// Drawer „Rechnung prüfen“ (Paper Pc15 · Rechnung prüfen): Der Creator hat im Dashboard eine Rechnung
// eingereicht (Status Zur Prüfung). Bestätigen übernimmt die Beträge, Zurückweisen schickt sie mit
// Grund zurück; die PDF bleibt liegen, bis der Creator neu hochlädt. Geöffnet über den Status-Knopf
// in Rechnungsliste und Tab „Rechnungen“.

import { openDrawer } from '../creator/creatorDrawer.js';
import { icon } from '../../core/icons/IconSystem.js';
import { escapeHtml as esc } from '../../core/format.js';
import { resolveCreatorRechnungsland } from '../../core/form/logic/events/RechnungEvents.js';
import { hydrateRechnungPdfs } from './Monatsblatt.js';
import { ZUR_PRUEFUNG } from './rechnungStatus.js';
import { formatDateDe as datum } from '../../core/calendarDates.js';
import {
  bestaetigenSpalten, grundText, herkunftText, pruefZeilen, untertitel, zurueckweisenKnopf, zurueckweisenSpalten,
  zurueckweisGruende
} from './rechnungPruefungModell.js';

const SPALTEN = 'id, rechnung_nr, status, zahlungsziel, land, videoanzahl, eingereicht_am, eingereicht_werte, '
  + 'creator:creator_id(vorname, nachname, lieferadresse_land, rechnungsadresse_abweichend, rechnungsadresse_land), '
  + 'kooperation:kooperation_id(videoanzahl)';

const benutzerId = () => window.currentUser?.id || null;

async function laden(id) {
  const { data, error } = await window.supabase.from('rechnung').select(SPALTEN).eq('id', id).maybeSingle();
  if (error) throw error;
  if (!data || data.status !== ZUR_PRUEFUNG || !data.eingereicht_werte) throw new Error('Die Rechnung wartet nicht mehr auf eine Prüfung.');
  await hydrateRechnungPdfs([data]);
  return data;
}

function groesse(bytes) {
  const n = Number(bytes) || 0;
  return n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
}

function dateiHtml(row) {
  const pdf = row.rechnung_pdfs?.[0];
  const w = row.eingereicht_werte;
  const name = pdf?.file_name || w.datei?.name || 'Rechnung.pdf';
  const meta = ['PDF', w.datei?.groesse ? groesse(w.datei.groesse) : null, row.eingereicht_am ? `eingereicht am ${datum(row.eingereicht_am)}` : null];
  const url = pdf?.open_url || pdf?.file_url;
  return `
    <div class="re-pruefen__datei">
      <span class="re-pruefen__datei-icon" aria-hidden="true">${icon('document-text', { size: 18 })}</span>
      <span class="re-pruefen__datei-text">
        <span class="re-pruefen__datei-name" title="${esc(name)}">${esc(name)}</span>
        <span class="re-pruefen__meta">${esc(meta.filter(Boolean).join(' · '))}</span>
      </span>
      ${url ? `<a class="mdc-btn mdc-btn--secondary mdc-btn--sm" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${icon('arrow-top-right-on-square', { size: 14 })}<span>Öffnen</span></a>` : ''}
    </div>`;
}

const zeileHtml = (z) => `
  <li class="re-pruefen__zeile">
    <span class="re-pruefen__status re-pruefen__status--${z.ok ? 'ok' : 'warnung'}" aria-hidden="true">${icon(z.ok ? 'check-circle' : 'exclamation-circle', { size: 16 })}</span>
    <span class="re-pruefen__zeile-text">
      <span class="re-pruefen__label">${esc(z.label)}</span>
      <span class="re-pruefen__wert">${esc(z.wert)}</span>
      ${z.hinweis ? `<span class="re-pruefen__meta">${esc(z.hinweis)}</span>` : ''}
    </span>
  </li>`;

const grundHtml = (g) => `
  <label class="re-pruefen__grund">
    <input type="checkbox" data-re-grund="${esc(g.text)}"${g.gewaehlt ? ' checked' : ''}>
    <span>${esc(g.text)}</span>
  </label>`;

function bodyHtml(row, vorname) {
  const w = row.eingereicht_werte;
  return `
    <div class="re-pruefen__inhalt">
      ${dateiHtml(row)}
      <div class="re-pruefen__block">
        <p class="re-pruefen__meta">${esc(herkunftText(w, vorname))}</p>
        <ul class="re-pruefen__zeilen">${pruefZeilen(w).map(zeileHtml).join('')}</ul>
      </div>
      <div class="re-pruefen__block">
        <h4 class="re-pruefen__titel">Grund fürs Zurückweisen</h4>
        <div class="re-pruefen__gruende">${zurueckweisGruende(w).map(grundHtml).join('')}</div>
      </div>
      <label class="re-pruefen__block">
        <span class="re-pruefen__label">Weitere Hinweise (optional)</span>
        <input type="text" class="re-pruefen__eingabe" data-re-hinweis maxlength="300" placeholder="${esc(`Erscheint für ${vorname} unter der Rechnung`)}">
      </label>
    </div>`;
}

const fussHtml = () => `
  <div class="drawer-footer re-pruefen__fuss">
    <button type="button" class="mdc-btn" data-re-bestaetigen>${icon('check-circle', { size: 16 })}<span>Bestätigen</span></button>
    <button type="button" class="mdc-btn" data-re-zurueckweisen><span>Zurückweisen</span></button>
  </div>`;

async function bestaetigen(row) {
  const spalten = bestaetigenSpalten(row, {
    benutzerId: benutzerId(),
    land: resolveCreatorRechnungsland(row.creator),
    videoanzahl: row.kooperation?.videoanzahl
  });
  const { data, error } = await window.supabase.from('rechnung').update(spalten)
    .eq('id', row.id).eq('status', ZUR_PRUEFUNG).select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('Die Rechnung wurde inzwischen schon geprüft.');
  window.toastSystem?.show('Rechnung bestätigt', 'success');
}

async function zurueckweisen(row, grund) {
  const { data, error } = await window.supabase.from('rechnung').update(zurueckweisenSpalten(grund, benutzerId()))
    .eq('id', row.id).eq('status', ZUR_PRUEFUNG).select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('Die Rechnung wurde inzwischen schon geprüft.');
  window.toastSystem?.show('Rechnung zurückgewiesen', 'success');
}

function binden(h, row) {
  const p = h.panel;
  const knopfJa = p.querySelector('[data-re-bestaetigen]');
  const knopfNein = p.querySelector('[data-re-zurueckweisen]');
  const hinweis = p.querySelector('[data-re-hinweis]');
  const gewaehlt = () => [...p.querySelectorAll('[data-re-grund]:checked')].map(c => c.dataset.reGrund);
  const aktualisieren = () => {
    const n = gewaehlt().length;
    const zurueck = n > 0 || !!hinweis.value.trim();
    knopfNein.querySelector('span').textContent = zurueckweisenKnopf(n);
    knopfNein.disabled = !zurueck;
    knopfNein.classList.toggle('mdc-btn--create', zurueck);
    knopfNein.classList.toggle('mdc-btn--secondary', !zurueck);
    knopfJa.classList.toggle('mdc-btn--create', !zurueck);
    knopfJa.classList.toggle('mdc-btn--secondary', zurueck);
  };
  const ausfuehren = async (knopf, aktion) => {
    knopfJa.disabled = true;
    knopfNein.disabled = true;
    knopf.setAttribute('aria-busy', 'true');
    try {
      await aktion();
      h.close();
      window.dispatchEvent(new CustomEvent('entityUpdated', { detail: { entity: 'rechnung', id: row.id, action: 'updated' } }));
    } catch (err) {
      console.error('Rechnung prüfen fehlgeschlagen:', err);
      window.toastSystem?.show(`Fehler: ${err.message || 'Speichern fehlgeschlagen'}`, 'error');
      knopfJa.disabled = false;
      aktualisieren();
    } finally {
      knopf.removeAttribute('aria-busy');
    }
  };
  p.addEventListener('change', aktualisieren);
  hinweis.addEventListener('input', aktualisieren);
  knopfJa.addEventListener('click', () => { if (!knopfJa.disabled) void ausfuehren(knopfJa, () => bestaetigen(row)); });
  knopfNein.addEventListener('click', () => {
    if (knopfNein.disabled) return;
    void ausfuehren(knopfNein, () => zurueckweisen(row, grundText(gewaehlt(), hinweis.value)));
  });
  aktualisieren();
}

/** Öffnet den Drawer für eine Rechnung im Status Zur Prüfung. */
export async function oeffneRechnungPruefen(id) {
  if (!(window.canEdit?.('rechnung') ?? false)) {
    window.toastSystem?.show('Sie haben keine Berechtigung, Rechnungen zu bearbeiten.', 'warning');
    return;
  }
  try {
    const row = await laden(id);
    const vorname = row.creator?.vorname || 'der Creator';
    const h = openDrawer({
      id: 'rechnung-pruefen', title: 'Rechnung prüfen', subtitle: esc(untertitel(row)),
      panelClass: 're-pruefen', resizable: false, body: bodyHtml(row, vorname)
    });
    h.body.insertAdjacentHTML('afterend', fussHtml());
    h.panel.setAttribute('aria-modal', 'true');
    binden(h, row);
  } catch (err) {
    console.error('Rechnung prüfen:', err);
    window.toastSystem?.show(err.message || 'Die Rechnung konnte nicht geladen werden.', 'error');
  }
}

/** Status-Knopf „Zur Prüfung“ in den Tabellen; Listener am Dokument, weil beide Tabellen neu zeichnen. */
export function bindRechnungPruefen(signal) {
  document.addEventListener('click', (e) => {
    const knopf = e.target.closest('[data-rechnung-pruefen]');
    if (!knopf) return;
    e.preventDefault();
    e.stopPropagation();
    void oeffneRechnungPruefen(knopf.dataset.rechnungPruefen);
  }, { signal });
}
