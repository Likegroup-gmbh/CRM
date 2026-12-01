import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

vi.mock('../modules/creator-auswahl/CreatorAuswahlService.js', () => ({
  creatorAuswahlService: { updateItem: vi.fn(async () => ({})) }
}));

const { creatorAuswahlService } = await import('../modules/creator-auswahl/CreatorAuswahlService.js');
const { openCastingDetailDrawer, closeCastingDetailDrawer } = await import('../modules/creator-auswahl/castingDetailDrawer.js');
const { castingDetailRowActionsMethods } = await import('../modules/creator-auswahl/CastingDetailRowActions.js');

function detailMit(item) {
  const detail = {
    isKunde: false,
    canEdit: true,
    gastReadonly: false,
    liste: { plattformen: 'instagram' },
    items: [item],
    _canSourcing: () => true,
    refreshItemRow: vi.fn()
  };
  detail.handleFieldUpdate = castingDetailRowActionsMethods.handleFieldUpdate;
  return detail;
}

async function tippeUndVerlasse(feld, wert) {
  feld.focus();
  feld.value = wert;
  feld.dispatchEvent(new Event('change', { bubbles: true }));
  feld.blur();
  await new Promise((resolve) => setTimeout(resolve, 0));
}

describe('Schublade speichert geänderte Felder', () => {
  beforeEach(() => {
    creatorAuswahlService.updateItem.mockClear();
    document.body.innerHTML = '<div id="casting-root"></div>';
  });

  afterEach(() => {
    closeCastingDetailDrawer({ immediate: true });
    document.body.innerHTML = '';
  });

  it('speichert eine nachgetragene Mail, sobald das Feld verlassen wird', async () => {
    const detail = detailMit({ id: 'i1', name: 'Ada', email: null });
    openCastingDetailDrawer(detail, 'i1');
    const mail = document.querySelector('#casting-detail-drawer [data-field="email"]');

    await tippeUndVerlasse(mail, 'ada@example.com');

    expect(creatorAuswahlService.updateItem).toHaveBeenCalledTimes(1);
    expect(creatorAuswahlService.updateItem).toHaveBeenCalledWith('i1', { email: 'ada@example.com' });
    expect(detail.items[0].email).toBe('ada@example.com');
  });

  it('lässt ein unverändertes Feld beim Verlassen stehen', async () => {
    const detail = detailMit({ id: 'i1', name: 'Ada', email: 'ada@example.com' });
    openCastingDetailDrawer(detail, 'i1');
    const mail = document.querySelector('#casting-detail-drawer [data-field="email"]');

    mail.focus();
    mail.blur();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(creatorAuswahlService.updateItem).not.toHaveBeenCalled();
    expect(detail.items[0].email).toBe('ada@example.com');
  });
});
