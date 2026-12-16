// castingAngebotZelle.js
// Spalte Creator-Angebot (intern): der Betrag, den der Creator selbst aufruft.
// Nur fürs Team. Kunden und Gäste bekommen keinen Wert ins Markup, die Spalte
// blenden sie über isColumnVisibleForCustomer (NUR_INTERN) ohnehin aus.
// Im Kunden-Call ist der Betrag verschwommen, wie die anderen internen Preise.

export const ANGEBOT_FELD = 'creator_angebot';

function betragText(wert) {
  if (wert == null || wert === '') return '-';
  return `${Number(wert).toLocaleString('de-DE', { minimumFractionDigits: 0 })} €`;
}

/**
 * @param {{isKunde?: boolean, kundenCallActive?: boolean}} ctx
 * @param {{id: string, creator_angebot?: number|null}} item
 * @param {{hide: (col: string) => string, canWrite: boolean}} opts
 */
export function renderAngebotInternZelle(ctx, item, { hide, canWrite }) {
  const zelle = (inhalt) => `
      <td class="cell-textarea cp-col-angebot-intern" style="${hide('cp-col-angebot-intern')}">${inhalt}</td>`;
  const blur = ctx.kundenCallActive ? ' kunden-call-blur' : '';

  if (ctx.isKunde) return zelle('<div class="cell-text-readonly">-</div>');

  if (!canWrite) {
    return zelle(`<div class="cell-text-readonly${blur}" data-blur-target>${betragText(item[ANGEBOT_FELD])}</div>`);
  }

  return zelle(`
        <div class="cell-euro">
          <input type="number" class="strategie-textarea cell-euro__input${blur}" data-field="${ANGEBOT_FELD}" data-item-id="${item.id}" data-blur-target placeholder="0" value="${item[ANGEBOT_FELD] ?? ''}" step="0.01" aria-label="Creator-Angebot (intern)">
          <span class="cell-euro__suffix" aria-hidden="true">€</span>
        </div>
      `);
}
