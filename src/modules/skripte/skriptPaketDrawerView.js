// Formular von „Skripte auswählen“: Creator, dann die Skripte.
// Ohne Creator gilt das Kampagnen-Paket mit allen Skripten der Kampagne.

import { renderTableSelect } from '../../core/components/TableSelect.js';
import { escapeHtml } from '../../core/format.js';
import { paketAuswahl, creatorOptionen, creatorAnzeigeName, creatorenText } from './skriptPaketModel.js';
import { STATUS_LABELS } from './SkripteUtils.js';

export function renderPaketForm(drawer) {
  const body = drawer.panel?.querySelector('#skript-paket-body');
  if (!body) return;
  const creatorOptions = [
    { value: '', label: 'Alle Creator' },
    ...creatorOptionen(drawer.skripte).map((c) => ({ value: c.id, label: creatorAnzeigeName(c) }))
  ];
  body.innerHTML = `
    <section class="share-drawer-abschnitt">
      <div class="form-group">
        <label class="form-label">Nur Skripte von</label>
        ${renderTableSelect({
          field: 'paket-creator',
          itemId: 'paket',
          value: drawer.creatorId || '',
          options: creatorOptions,
          placeholder: 'Alle Creator',
          matchWidth: true
        })}
      </div>
    </section>
    <section class="share-drawer-abschnitt" id="skript-paket-liste"></section>`;
  renderPaketListe(drawer);
}

function anzahlText(drawer) {
  return drawer.checked.size === 1 ? '1 ausgewählt' : `${drawer.checked.size} ausgewählt`;
}

export function renderPaketListe(drawer) {
  const el = drawer.panel?.querySelector('#skript-paket-liste');
  if (!el) return;
  const auswahl = paketAuswahl({
    skripte: drawer.skripte,
    creatorId: drawer.creatorId,
    gespeichertIds: [...drawer.checked],
    hatZugang: true
  });
  const zeile = (skript, creatorText) => {
    const meta = [creatorText, STATUS_LABELS[skript.status] || skript.status].filter(Boolean).join(' · ');
    return `
    <label class="checkbox-label skript-paket-zeile">
      <input type="checkbox" data-skript-id="${skript.id}" ${drawer.checked.has(skript.id) ? 'checked' : ''}>
      <span>${skript.nr != null ? `${skript.nr}. ` : ''}${escapeHtml(skript.titel)}</span>
      ${meta ? `<span class="skript-paket-zeile-meta">${escapeHtml(meta)}</span>` : ''}
    </label>`;
  };
  const alleAn = () => auswahl.eigene.length > 0 && auswahl.eigene.every((s) => drawer.checked.has(s.id));
  const leer = drawer.creatorId
    ? 'Keine Skripte für diesen Creator.'
    : 'Diese Kampagne hat noch keine Skripte.';
  const weitereOffen = auswahl.weitere.some((s) => drawer.checked.has(s.id));
  el.innerHTML = `
    <div class="skript-paket-liste-kopf">
      <h4 class="drawer-section-title">Skripte <span class="skript-paket-anzahl" data-anzahl>${anzahlText(drawer)}</span></h4>
      ${auswahl.eigene.length > 1 ? `<button type="button" class="mdc-btn mdc-btn--secondary mdc-btn--sm" data-alle>${alleAn() ? 'Keine' : 'Alle'}</button>` : ''}
    </div>
    <div class="skript-paket-liste">
      ${auswahl.eigene.length
        ? auswahl.eigene.map((s) => zeile(s, drawer.creatorId ? '' : creatorenText(s))).join('')
        : `<p class="share-dialog-empty">${escapeHtml(leer)}</p>`}
      ${auswahl.weitere.length ? `
        <button type="button" class="mdc-btn mdc-btn--secondary" id="skript-paket-weitere">Weitere Skripte der Kampagne</button>
        <div id="skript-paket-weitere-liste" class="skript-paket-liste" ${weitereOffen ? '' : 'hidden'}>
          ${auswahl.weitere.map((s) => zeile(s, creatorenText(s) || 'ohne Creator')).join('')}
        </div>` : ''}
    </div>`;
  const alleBtn = el.querySelector('[data-alle]');
  const aktualisiereKopf = () => {
    el.querySelector('[data-anzahl]').textContent = anzahlText(drawer);
    if (alleBtn) alleBtn.textContent = alleAn() ? 'Keine' : 'Alle';
  };
  el.querySelectorAll('input[type="checkbox"]').forEach((box) => {
    box.addEventListener('change', () => {
      if (box.checked) drawer.checked.add(box.dataset.skriptId);
      else drawer.checked.delete(box.dataset.skriptId);
      aktualisiereKopf();
    });
  });
  alleBtn?.addEventListener('click', () => {
    const an = !alleAn();
    auswahl.eigene.forEach((s) => (an ? drawer.checked.add(s.id) : drawer.checked.delete(s.id)));
    renderPaketListe(drawer);
  });
  el.querySelector('#skript-paket-weitere')?.addEventListener('click', () => {
    const liste = el.querySelector('#skript-paket-weitere-liste');
    if (liste) liste.hidden = !liste.hidden;
  });
}
