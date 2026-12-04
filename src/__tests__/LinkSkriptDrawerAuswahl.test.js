import { describe, it, expect, vi } from 'vitest';

vi.mock('../modules/skripte/SkripteService.js', () => ({ skripteService: {} }));
vi.mock('../modules/strategie/VideoPickerOptions.js', () => ({ buildVideoDisplayName: () => '' }));

const { skriptAuswahlFilter, mitVerknuepftemSkript } = await import('../modules/skripte/LinkSkriptDrawer.js');

describe('Skriptauswahl im Kooperationen-Tab', () => {
  it('nimmt Produktion und Linie der Kooperation', () => {
    const koop = { produktion_id: 'p1', briefing_id: 'l2' };
    expect(skriptAuswahlFilter('k1', koop, { produktionId: 'p1', briefingId: 'l1' }))
      .toEqual({ kampagneId: 'k1', produktionId: 'p1', briefingId: 'l2' });
  });

  it('Kooperation ohne Linie: aktive Linie der Tabelle wie im Skripte-Tab', () => {
    const koop = { produktion_id: 'p1', briefing_id: null };
    expect(skriptAuswahlFilter('k1', koop, { produktionId: 'p1', briefingId: 'l1' }))
      .toEqual({ kampagneId: 'k1', produktionId: 'p1', briefingId: 'l1' });
  });

  it('ohne Produktion bleibt die ganze Kampagne', () => {
    expect(skriptAuswahlFilter('k1', {}, {}))
      .toEqual({ kampagneId: 'k1', produktionId: null, briefingId: null });
  });

  it('verknüpftes Skript außerhalb der Linie bleibt wählbar', () => {
    const video = { skript_id: 's9', skript: { id: 's9', titel: 'Alt' } };
    expect(mitVerknuepftemSkript([{ id: 's1' }], video).map((s) => s.id)).toEqual(['s9', 's1']);
    expect(mitVerknuepftemSkript([{ id: 's9' }], video).map((s) => s.id)).toEqual(['s9']);
    expect(mitVerknuepftemSkript([{ id: 's1' }], {}).map((s) => s.id)).toEqual(['s1']);
  });
});
