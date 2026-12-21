// rechnungKoopVorschlag.js
// Kooperations-Vorschlag nach dem PDF-Auslesen (ADR 0016): die neueste offene, nicht gesperrte
// Kooperation des erkannten Creators, mit Begründung. Angezeigt von RechnungPdfExtract.js.

import { ladeAbrechenbarkeit } from '../../core/budget/koopAbrechenbarkeitLaden.js';
import { ladeRechnungSperren } from '../../core/budget/rechnungSperre.js';
import { escapeHtml, formatEuro } from '../../core/format.js';
import { KampagneUtils } from '../kampagne/KampagneUtils.js';

/** @returns {Promise<{ id: string, label: string, html: string } | null>} */
export async function ladeKoopVorschlag(creator) {
  const { data: koops } = await window.supabase
    .from('kooperationen')
    .select('id, name, kampagne_id, einkaufspreis_netto, ksk_selbstzahler, ksk_betrag, created_at')
    .eq('creator_id', creator.id)
    .order('created_at', { ascending: false })
    .limit(10);
  if (!koops?.length) return null;

  const ids = [...new Set(koops.map((k) => k.kampagne_id).filter(Boolean))];
  const [{ abrechenbarkeit }, sperren, { data: kampagnen }] = await Promise.all([
    ladeAbrechenbarkeit(window.supabase, koops),
    ladeRechnungSperren(window.supabase, koops.map((k) => k.id)),
    ids.length
      ? window.supabase.from('kampagne').select('id, kampagnenname, eigener_name').in('id', ids)
      : Promise.resolve({ data: [] })
  ]);

  const kampMap = (kampagnen || []).reduce((acc, k) => {
    acc[k.id] = KampagneUtils.getDisplayName(k);
    return acc;
  }, {});
  const offene = koops.filter((k) => !sperren.has(k.id) && abrechenbarkeit.get(k.id)?.abrechenbar);
  if (!offene.length) return null;

  const vorschlag = offene[0];
  const info = abrechenbarkeit.get(vorschlag.id);
  const label = vorschlag.name && vorschlag.kampagne_id
    ? `${vorschlag.name} — ${kampMap[vorschlag.kampagne_id] || 'Kampagne'}`
    : (vorschlag.name || kampMap[vorschlag.kampagne_id] || vorschlag.id);
  const creatorName = `${creator.vorname || ''} ${creator.nachname || ''}`.trim();

  const restText = info?.soll > 0
    ? `Noch abrechenbar: ${formatEuro(Math.max(info.rest, 0))}`
    : 'Soll nicht gepflegt';
  const weitere = offene.length > 1
    ? `<br>Es gibt ${offene.length - 1} weitere offene ${offene.length - 1 === 1 ? 'Kooperation' : 'Kooperationen'} von ${escapeHtml(creatorName)} — im Feld wählbar.`
    : '';

  return {
    id: vorschlag.id,
    label,
    html: `
      <div class="notice-box notice-info rechnung-koop-vorschlag-box">
        <strong>Kooperations-Vorschlag</strong>
        <div>
          Creator „${escapeHtml(creatorName)}" als Rechnungsabsender erkannt.
          Passende offene Kooperation: <b>${escapeHtml(label)}</b> (${restText}).${weitere}
        </div>
        <div class="rechnung-koop-vorschlag-actions">
          <button type="button" class="mdc-btn mdc-btn--secondary" id="rechnung-koop-uebernehmen">
            <span class="mdc-btn__label">Übernehmen</span>
          </button>
          <button type="button" class="mdc-btn mdc-btn--cancel" id="rechnung-koop-ignorieren">
            <span class="mdc-btn__label">Ignorieren</span>
          </button>
        </div>
      </div>
    `
  };
}
