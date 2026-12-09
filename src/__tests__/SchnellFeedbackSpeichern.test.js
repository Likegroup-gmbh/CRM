import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const saveZeitkommentar = vi.fn();
vi.mock('../modules/video-browser/videoBrowserAdapterWrite.js', () => ({
  saveZeitkommentar: (...args) => saveZeitkommentar(...args)
}));

const { feedbackTaste, feedbackVerlassen } = await import('../modules/kampagne/videoTableFeedbackAktion.js');
const { renderUploadFeedbackZelle } = await import('../modules/kampagne/videoTableUploadFeedbackZelle.js');

const video = { id: 'v1', kooperation_id: 'k1', currentAsset: { id: 'a1', version_number: 1 } };

function tabelle() {
  return { kooperationen: [{ id: 'k1' }], videos: { k1: [video] }, zeitkommentare: {} };
}

function eingabe(t, text) {
  const wrapper = document.createElement('div');
  wrapper.className = 'video-field-wrapper';
  wrapper.innerHTML = renderUploadFeedbackZelle({ t, koop: { id: 'k1' } }, video);
  document.body.replaceChildren(wrapper);
  const input = wrapper.querySelector('[data-action="feedback-schnell"]');
  input.value = text;
  return input;
}

const verlassen = (t, input) => feedbackVerlassen(t, { type: 'focusout', target: input });
const enter = (t, input) => feedbackTaste(t, { type: 'keydown', key: 'Enter', target: input, preventDefault() {} });

let vorher;
beforeEach(() => {
  vorher = { ps: window.permissionSystem, toast: window.toastSystem };
  window.permissionSystem = { isInvestor: false, isKunde: true };
  window.toastSystem = { show: vi.fn() };
  saveZeitkommentar.mockReset();
  saveZeitkommentar.mockImplementation(async (input) => ({
    id: 'z1', video_id: input.videoId, asset_id: input.assetId, runde: input.runde,
    text: input.text, feedback_typ: 'kunde', created_at: '2026-12-09T10:00:00Z'
  }));
});
afterEach(() => {
  window.permissionSystem = vorher.ps;
  window.toastSystem = vorher.toast;
});

describe('Schnell-Feedback speichert auch beim Verlassen', () => {
  it('Verlassen mit Text speichert an der aktuellen Fassung', async () => {
    const t = tabelle();
    const input = eingabe(t, '  Ton bitte entfernen  ');
    expect(verlassen(t, input)).toBe(true);
    await vi.waitFor(() => expect(t.zeitkommentare.v1).toHaveLength(1));
    expect(saveZeitkommentar).toHaveBeenCalledWith(expect.objectContaining({
      videoId: 'v1', runde: 1, assetId: 'a1', text: 'Ton bitte entfernen', isKunde: true
    }));
  });

  it('leer verlassen speichert nichts', () => {
    const t = tabelle();
    verlassen(t, eingabe(t, '   '));
    expect(saveZeitkommentar).not.toHaveBeenCalled();
  });

  it('Enter und anschließendes Verlassen speichern nur einmal', async () => {
    const t = tabelle();
    const input = eingabe(t, 'Schöne lange Wimpern');
    enter(t, input);
    verlassen(t, input);
    await vi.waitFor(() => expect(t.zeitkommentare.v1).toHaveLength(1));
    expect(saveZeitkommentar).toHaveBeenCalledTimes(1);
  });

  it('andere Felder lässt das Verlassen in Ruhe', () => {
    const t = tabelle();
    const anderes = document.createElement('input');
    anderes.value = 'Text';
    expect(verlassen(t, anderes)).toBe(false);
    expect(saveZeitkommentar).not.toHaveBeenCalled();
  });
});
