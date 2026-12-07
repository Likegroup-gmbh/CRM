// videoTableProduktZelle.js
// Produkt-Spalte der Kooperationstabelle: Produkte der Kooperation mit Schalter
// "versendet", sonst grau das Produkt der Videoidee. Das Team fügt über den Drawer hinzu.

import { escapeHtml } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';
import {
  renderVerknuepfungPill,
  renderVerknuepfungPillStatisch,
  renderVerknuepfenPill
} from '../../core/ui/verknuepfungPill.js';
import { renderTabellenSchalter } from './videoTableSchalter.js';
import { produkteDerVideoideen } from './kooperationProdukte.js';
import { ZELLEN_PILL_ZEICHEN } from './videoTableMediaCells.js';

export function darfProdukteVerwalten() {
  const ps = window.permissionSystem;
  return !!ps && !ps.isKunde && !ps.isInvestor && (ps.canEdit?.('kooperation') ?? false);
}

const BEFUELLUNG_HTML = '<span class="spinner-small verknuepfung-pill__befuellung" role="img" aria-label="Wird aus dem Shop befüllt" title="Wird aus dem Shop befüllt"></span>';

function produktPill(produkt, befuellung = false) {
  const name = (produkt?.name || '').trim() || 'Unbekannt';
  const maxZeichen = ZELLEN_PILL_ZEICHEN;
  if (!produkt?.id || window.permissionSystem?.isKunde) return renderVerknuepfungPillStatisch({ kind: 'produkt', label: name, maxZeichen });
  const href = `/produkt/${produkt.id}`;
  return renderVerknuepfungPill({
    kind: 'produkt',
    label: name,
    maxZeichen,
    href,
    trailingHtml: befuellung ? BEFUELLUNG_HTML : '',
    attrs: `onclick="event.preventDefault(); window.navigateTo('${href}')"`
  });
}

function produktZeile(link, verwalten) {
  const schalter = renderTabellenSchalter({
    attrs: `data-action="produkt-versendet" data-link-id="${escapeHtml(link.id)}"`,
    an: !!link.versendet,
    gesperrt: !verwalten,
    label: 'versendet',
    titel: link.versendet_am ? `versendet am ${new Date(link.versendet_am).toLocaleDateString('de-DE')}` : ''
  });
  const loesen = verwalten
    ? `<button type="button" class="produkt-zeile__loesen" data-action="produkt-loesen" data-link-id="${escapeHtml(link.id)}" title="Verknüpfung lösen" aria-label="Verknüpfung lösen">${icon('x-mark')}</button>`
    : '';
  return `<div class="produkt-zeile" data-link-id="${escapeHtml(link.id)}">${produktPill(link.produkt, !!link._befuellung)}${schalter}${loesen}</div>`;
}

export function renderProduktZelle(ctx) {
  const links = ctx.koop._produkte || [];
  const verwalten = darfProdukteVerwalten();
  const hinzufuegen = verwalten
    ? renderVerknuepfenPill({
      label: 'Produkt hinzufügen',
      attrs: `data-action="produkt-hinzufuegen" data-kooperation-id="${escapeHtml(ctx.koop.id)}"`
    })
    : '';

  if (links.length) {
    return `<div class="produkt-zelle"><div class="produkt-zelle__liste">${links.map(l => produktZeile(l, verwalten)).join('')}</div>${hinzufuegen}</div>`;
  }

  const ausIdee = produkteDerVideoideen(ctx.allVideos || ctx.videos);
  const hinweis = ausIdee.length
    ? `<div class="produkt-zelle__liste produkt-zelle__idee" title="Produkt der Videoidee">${ausIdee.map(p => renderVerknuepfungPillStatisch({ kind: 'produkt', label: p.name || 'Produkt', maxZeichen: ZELLEN_PILL_ZEICHEN })).join('')}</div>`
    : '';
  if (!hinweis && !hinzufuegen) return '<span class="strategie-cell-muted">–</span>';
  return `<div class="produkt-zelle">${hinweis}${hinzufuegen}</div>`;
}
