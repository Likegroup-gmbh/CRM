import { afterEach, describe, expect, it } from 'vitest';
import { darfKostenSehen } from '../modules/auswertung/auswertungRolle.js';

describe('Preis-Sicht in der Auswertung', () => {
  afterEach(() => {
    ['canSeePricing', 'isKunde', 'isGast'].forEach(name => { delete window[name]; });
  });

  it('zeigt die Kostenkarte mit Preis-Sicht', () => {
    window.canSeePricing = () => false;
    expect(darfKostenSehen()).toBe(false);

    window.canSeePricing = () => true;
    expect(darfKostenSehen()).toBe(true);
  });

  it('blendet die Kostenkarte aus, wenn Preis-Sicht und Kunde fehlen', () => {
    expect(darfKostenSehen()).toBe(false);
  });

  it('der Kunde sieht Ist-CPM und Kostenkarte (VK, ADR 0097), der Gast nie', () => {
    window.canSeePricing = () => false;
    window.isKunde = () => true;
    expect(darfKostenSehen()).toBe(true);

    window.isGast = () => true;
    expect(darfKostenSehen()).toBe(false);
  });
});
