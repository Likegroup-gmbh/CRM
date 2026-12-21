import { describe, expect, it } from 'vitest';
import { ProjektErstellenValidator } from '../modules/projekt-erstellen/services/ProjektErstellenValidator.js';
import { ProjektErstellenPersistence } from '../modules/projekt-erstellen/services/ProjektErstellenPersistence.js';
import { StepProduktion } from '../modules/projekt-erstellen/steps/StepProduktion.js';
import {
  agencyDeductions,
  creatorBudgetAusFormular,
  produktionsDecken,
  slotsMitDecke
} from '../modules/projekt-erstellen/logic/creatorBudget.js';
import { kampagneBudgetPot, produktionsbudgetDecke } from '../modules/produktion/produktionsbudget.js';

const SHARK_DETAILS = {
  agency_services_enabled: true,
  percentage_fee_enabled: true,
  percentage_fee_value: 41658.92,
  ksk_enabled: true,
  ksk_value: 22378.26
};

function sharkFormData(produktionen = []) {
  return {
    auftrag: { nettobetrag: 520736.47, titel: 'Shark Beauty' },
    details: SHARK_DETAILS,
    kampagnen: [{ kampagnen_nummer: 1, volumen: 520736.47, campaign_blocks: [{ campaign_type: 'influencer' }] }],
    produktionen
  };
}

describe('Creator-Budget aus dem Formular', () => {
  it('zieht Agentur-Fee und KSK vom Netto ab', () => {
    expect(agencyDeductions(SHARK_DETAILS)).toEqual({
      extraServicesTotal: 0,
      agencyFee: 41658.92,
      ksk: 22378.26,
      total: 64037.18
    });
    expect(creatorBudgetAusFormular(sharkFormData())).toBe(456699.29);
  });

  it('zieht nur ab, was eingeschaltet ist', () => {
    const auftrag = { nettobetrag: 100000 };
    expect(creatorBudgetAusFormular({ auftrag, details: { ...SHARK_DETAILS, agency_services_enabled: false } })).toBe(100000);
    expect(creatorBudgetAusFormular({ auftrag, details: { ...SHARK_DETAILS, ksk_enabled: false } })).toBe(58341.08);
    expect(creatorBudgetAusFormular({
      auftrag,
      details: { agency_services_enabled: true, extra_services_enabled: true, extra_services: [{ amount: '2500' }] }
    })).toBe(97500);
    expect(creatorBudgetAusFormular({ auftrag: { nettobetrag: '' }, details: SHARK_DETAILS })).toBeNull();
  });

  it('Speichern rechnet mit derselben Funktion', () => {
    expect(new ProjektErstellenPersistence().calculateCreatorBudget(sharkFormData())).toBe(456699.29);
  });

  it('verteilt die Decke auf mehrere Kampagnen nach Volumen', () => {
    const formData = {
      auftrag: { nettobetrag: 100000 },
      details: { agency_services_enabled: true, percentage_fee_enabled: true, percentage_fee_value: 10000 }
    };
    expect(produktionsDecken(formData, [{ volumen: 60000 }, { volumen: '40.000,00' }])).toEqual([54000, 36000]);
    expect(produktionsDecken({ auftrag: {} }, [{ volumen: 60000 }])).toEqual([60000]);
  });

  it('ohne Kampagnen-Slots hängt die Decke am Auftrag', () => {
    const [slot] = slotsMitDecke({ ...sharkFormData(), kampagnen: [] });
    expect(slot).toMatchObject({ kampagnen_nummer: 1, decke: 456699.29 });
  });
});

describe('Produktionsbudget gegen das Creator-Budget (Shark Beauty)', () => {
  const validator = new ProjektErstellenValidator();

  it('Wizard blockiert alles über dem Creator-Budget, auch wenn das Volumen reicht', () => {
    const zuviel = validator.validateStep(5, sharkFormData([
      { name: 'Produktion 1', kampagnen_nummer: 1, budget: 456699.30, verbrauch: 0 }
    ]));
    expect(zuviel.valid).toBe(false);
    expect(zuviel.errors[0]).toContain('Creator-Budget');

    const genau = validator.validateStep(5, sharkFormData([
      { name: 'Produktion 1', kampagnen_nummer: 1, budget: 456699.29, verbrauch: 0 }
    ]));
    expect(genau.valid).toBe(true);
  });

  it('Schritt zeigt Creator-Budget und Rest statt Netto', () => {
    const host = document.createElement('div');
    const step = new StepProduktion({
      formData: sharkFormData([{ _key: 'a', kampagnen_nummer: 1, name: 'Produktion 1', budget: 400000, verbrauch: 0 }])
    });
    step.render(host);
    const hint = host.querySelector('[data-prod-hint]').textContent;
    expect(hint).toContain('456.699,29');
    expect(hint).toContain('Creator-Budget');
    expect(hint).toContain('Rest 56.699,29');
    expect(hint).not.toContain('520.736,47');
  });

  it('Drawer und Topf nehmen das Creator-Budget des Auftrags, wenn die Kampagne keins hat', () => {
    const kampagne = {
      volumen: 520736.47,
      creator_budget: null,
      auftrag: { creator_budget: 456699.29, nettobetrag: 520736.47 }
    };
    expect(produktionsbudgetDecke(kampagne)).toBe(456699.29);
    expect(kampagneBudgetPot(kampagne)).toBe(456699.29);
  });
});
