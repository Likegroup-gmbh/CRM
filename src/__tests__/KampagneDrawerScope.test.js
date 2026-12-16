import { beforeEach, describe, expect, it, vi } from 'vitest';
import { KampagneDetail } from '../modules/kampagne/KampagneDetail.js';
import { umschalteKooperationSpaltenMenue } from '../modules/kampagne/kooperationSpaltenMenue.js';
import { installiereSichtbarkeitsDb } from './spaltenSichtbarkeitTestKit.js';
import { ausloeser, menueRoot, stubAnimationFrame } from './spaltenMenueTestKit.js';

describe('Kampagnen-Spalten-Menü: Scope', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    stubAnimationFrame(vi);
    window.moduleRegistry = { currentModule: null };
    window.canFeature = () => true;
    window.toastSystem = { show: vi.fn() };
  });

  it('verwirft das Menü bei einer neuen Initialisierung', async () => {
    const detail = new KampagneDetail();
    detail.kampagneId = 'kampagne-a';
    const menue = { destroy: vi.fn() };
    detail.kooperationSpaltenMenue = menue;

    await detail.init('kampagne-b');

    expect(menue.destroy).toHaveBeenCalledOnce();
    expect(detail.kooperationSpaltenMenue).toBeNull();
  });

  it('baut das Menü neu, wenn Kampagne oder Store gewechselt haben', () => {
    installiereSichtbarkeitsDb({ 'kampagne:a': [], 'kampagne:b': [] });
    const store = () => ({ columnOrder: null, customColumns: [], setColumnOrder() {} });
    const detail = { kampagneId: 'a', store: store(), kampagneData: {} };
    const button = ausloeser();

    umschalteKooperationSpaltenMenue(detail, button);
    const erstes = detail.kooperationSpaltenMenue;
    expect(menueRoot()).not.toBeNull();

    detail.kampagneId = 'b';
    detail.store = store();
    umschalteKooperationSpaltenMenue(detail, button);
    expect(detail.kooperationSpaltenMenue).not.toBe(erstes);
    expect(detail.kooperationSpaltenMenue.kampagneId).toBe('b');
    expect(document.querySelectorAll('.spalten-menue-portal')).toHaveLength(1);
  });

  it('öffnet ohne kampagneTableLayout nicht', () => {
    window.canFeature = () => false;
    const detail = { kampagneId: 'a', store: {}, kampagneData: {} };
    umschalteKooperationSpaltenMenue(detail, ausloeser());
    expect(detail.kooperationSpaltenMenue).toBeUndefined();
    expect(menueRoot()).toBeNull();
  });
});
