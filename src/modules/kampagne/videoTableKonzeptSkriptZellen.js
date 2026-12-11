// videoTableKonzeptSkriptZellen.js
// Konzept-Spalte (Videoidee + Schalter "Konzept freigegeben" = strategie_items.skript_freigabe)
// und Skript-Spalte (Skript + Schalter "Skript freigegeben"; verknüpfen immer, anlegen erst nach
// freigegebenem Konzept) der Kooperationstabelle.

import { escapeHtml } from '../../core/format.js';
import { renderVerknuepfenPill } from '../../core/ui/verknuepfungPill.js';
import { renderIdeeStrategieInner, renderSkriptCell } from './videoTableMediaCells.js';
import { renderTabellenSchalter } from './videoTableSchalter.js';

const istGast = () => Boolean(window.isGast?.());

/** Videoidee des Content-Stücks: gespeichert oder aus dem Konzept zugeordnet. */
export function ideeVon(video) {
  return video?.strategie_item || null;
}

export function konzeptFreigegeben(video) {
  return ideeVon(video)?.skript_freigabe === true;
}

/** Team mit Schreibrecht und die Kundenseite (ohne Gäste) geben das Konzept frei. */
export function kannKonzeptFreigeben() {
  const ps = window.permissionSystem;
  if (!ps || istGast() || ps.isInvestor) return false;
  return ps.isKunde || (ps.canEdit?.('kooperation') ?? false);
}

function kannVerknuepfen(ctx, field) {
  return !istGast() && ctx.t.isFieldEditableForUser('video', field);
}

export function renderKonzeptZelle(ctx, video) {
  const idee = ideeVon(video);
  if (!idee) {
    if (!kannVerknuepfen(ctx, 'strategie_item_id')) return renderIdeeStrategieInner(ctx, video);
    const verknuepfen = renderVerknuepfenPill({
      label: 'Videoidee verknüpfen',
      attrs: `data-action="link-videoidee" data-video-id="${escapeHtml(video.id)}" data-kooperation-id="${escapeHtml(ctx.koop.id)}"`
    });
    return `<div class="konzept-zelle konzept-zelle--leer">${verknuepfen}</div>`;
  }
  const schalter = renderTabellenSchalter({
    attrs: `data-action="konzept-freigabe" data-video-id="${escapeHtml(video.id)}" data-idee-id="${escapeHtml(idee.id)}"`,
    an: idee.skript_freigabe === true,
    gesperrt: !kannKonzeptFreigeben(),
    label: 'Konzept freigegeben'
  });
  return `<div class="konzept-zelle">${renderIdeeStrategieInner(ctx, video)}${schalter}</div>`;
}

function skriptAnlegenPill(ctx, video) {
  const frei = konzeptFreigegeben(video);
  const titel = frei ? 'Skript zur Videoidee anlegen' : 'Erst das Konzept freigeben';
  return renderVerknuepfenPill({
    label: 'Skript anlegen',
    attrs: `data-action="skript-anlegen" data-video-id="${escapeHtml(video.id)}" data-kooperation-id="${escapeHtml(ctx.koop.id)}"
      title="${escapeHtml(titel)}"${frei ? '' : ' aria-disabled="true" data-gesperrt="true"'}`
  });
}

export function renderSkriptZelle(ctx, video) {
  const skriptId = video.skript_id || video.skript?.id;
  if (skriptId) {
    const editierbar = ctx.t.isFieldEditableForUser('video', 'skript_freigegeben') && !istGast();
    const schalter = renderTabellenSchalter({
      attrs: `data-entity="video" data-id="${escapeHtml(video.id)}" data-field="skript_freigegeben"`,
      klasse: 'grid-checkbox',
      an: !!video.skript_freigegeben,
      gesperrt: !editierbar,
      label: 'Skript freigegeben'
    });
    return `<div class="skript-zelle">${renderSkriptCell(ctx.koop, video, ctx.t)}${schalter}</div>`;
  }
  if (!kannVerknuepfen(ctx, 'skript_id')) return '<span class="no-strategie-hint">Noch kein Skript verknüpft</span>';
  const verknuepfen = renderVerknuepfenPill({
    label: 'Skript verknüpfen',
    attrs: `data-action="link-skript" data-video-id="${escapeHtml(video.id)}" data-kooperation-id="${escapeHtml(ctx.koop.id)}"`
  });
  return `<div class="skript-zelle skript-zelle--leer">${verknuepfen}${ideeVon(video) ? skriptAnlegenPill(ctx, video) : ''}</div>`;
}
