// creatorBudget.js
// Creator-Budget des Auftrags: Netto minus Zusatzleistungen, Agentur-Fee und KSK.
// Speichern, Vorschau und die Decke der Produktionsbudgets rechnen hiermit.

import { parseCurrencyInput } from '../../../core/utils/parseCurrency.js';
import { allocateCreatorBudgets } from './kampagnenSplit.js';
import { roundMoney } from './splitEvenly.js';

function parseMoney(value) {
  if (value === '' || value == null) return 0;
  const n = parseFloat(value);
  return Number.isFinite(n) ? n : 0;
}

export function agencyDeductions(details) {
  const d = details || {};
  if (!d.agency_services_enabled) return { extraServicesTotal: 0, agencyFee: 0, ksk: 0, total: 0 };

  const extraServicesTotal = d.extra_services_enabled && Array.isArray(d.extra_services)
    ? d.extra_services.reduce((sum, item) => sum + parseMoney(item?.amount), 0)
    : 0;
  const agencyFee = d.percentage_fee_enabled ? parseMoney(d.percentage_fee_value) : 0;
  const ksk = d.ksk_enabled ? parseMoney(d.ksk_value) : 0;

  return {
    extraServicesTotal: roundMoney(extraServicesTotal),
    agencyFee: roundMoney(agencyFee),
    ksk: roundMoney(ksk),
    total: roundMoney(extraServicesTotal + agencyFee + ksk)
  };
}

/** null, solange kein Netto eingetragen ist. */
export function creatorBudgetAusFormular(formData) {
  const netto = formData?.auftrag?.nettobetrag;
  if (netto === '' || netto == null) return null;
  const deductions = agencyDeductions(formData?.details);
  return roundMoney(Math.max(0, parseMoney(netto) - deductions.total));
}

/**
 * Decke der Produktionsbudgets je Kampagnen-Slot: das Creator-Budget, verteilt
 * wie beim Speichern der Kampagnen. Ohne Netto das Volumen des Slots.
 */
export function produktionsDecken(formData, slots) {
  const list = (slots || []).map(slot => ({ ...slot, volumen: parseCurrencyInput(slot?.volumen) || 0 }));
  const creatorBudget = creatorBudgetAusFormular(formData);
  if (creatorBudget == null) return list.map(slot => roundMoney(slot.volumen));
  return allocateCreatorBudgets(list, creatorBudget);
}

/** Kampagnen-Slots des Formulars, je Slot mit `decke` für die Produktionsbudgets. */
export function slotsMitDecke(formData) {
  const slots = Array.isArray(formData?.kampagnen) && formData.kampagnen.length
    ? formData.kampagnen
    : [{ kampagnen_nummer: 1, volumen: formData?.auftrag?.nettobetrag || 0 }];
  const decken = produktionsDecken(formData, slots);
  return slots.map((slot, index) => ({ ...slot, decke: decken[index] }));
}
