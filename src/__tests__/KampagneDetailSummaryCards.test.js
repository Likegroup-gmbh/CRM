import { beforeEach, describe, expect, it } from 'vitest';
import {
  renderSummaryCards,
  updateSummaryCardsDOM
} from '../modules/kampagne/KampagneDetailSummaryCards.js';

const euro = n => `${n}\u00A0€`;
const wert = key => document.querySelector(`[data-summary-value="${key}"]`).textContent;
const gruppe = key => document.querySelector(`[data-kennzahl-gruppe="${key}"]`);

beforeEach(() => {
  window.canSeePricing = () => true;
  window.validatorSystem = { sanitizeHtml: (v) => v || '' };
});

describe('Kennzahlen der Kampagne als Gruppen', () => {
  const influencer = {
    auftrag: { id: 'a1', nettobetrag: 240000, creator_budget: 214500 },
    auftragDetails: { campaign_type: ['influencer'] },
    videoanzahl: 48,
    creatoranzahl: 20
  };

  it('Budget, Verbrauch und Buchungen als Abschnitte mit Überschrift, ohne Performance-Karte', () => {
    document.body.innerHTML = renderSummaryCards(influencer, 126250, 42, 17, 3400, 0);
    const section = document.querySelector('section.kennzahl-gruppen[aria-label="Kennzahlen"][data-kampagne-kennzahlen]');
    expect(section).not.toBeNull();
    expect([...section.querySelectorAll('.kennzahl-gruppe h3')].map(h => h.textContent)).toEqual(['Budget', 'Verbrauch', 'Buchungen']);
    expect(gruppe('budget').getAttribute('aria-labelledby')).toBe('kampagne-kennzahlen-budget');
    expect(document.querySelector('[data-summary-card="video-stats"]')).toBeNull();
  });

  it('rechnet wie Paper: Creatorbudget, Rest vom Auftrag und Videos je Creator', () => {
    document.body.innerHTML = renderSummaryCards(influencer, 126250, 42, 17, 3400, 0);
    expect(wert('total-budget')).toBe(euro('214.500'));
    expect(gruppe('budget').textContent).toContain('25.500\u00A0€ Rest vom Auftrag');
    expect(wert('gesamt-netto')).toBe(euro('240.000'));
    expect(wert('extra-kosten-vk')).toBe(euro('3.400'));
    expect(wert('spent-budget')).toBe(euro('126.250'));
    expect(wert('open-budget')).toBe(euro('88.250'));
    expect(gruppe('verbrauch').textContent).toContain('41 % noch frei');
    expect(document.querySelector('[data-summary-value="pro-video"]')).toBeNull();
    expect(wert('videos')).toBe('42 von 48');
    expect(wert('creators')).toBe('17 von 20');
    expect(gruppe('buchungen').textContent).toContain('2,5');
    expect(gruppe('buchungen').textContent).toContain('3 Creator noch offen');
  });

  it('Verbrauch trägt neben dem offenen Budget den KSK-Anteil, nur intern', () => {
    const mitKsk = { ...influencer, auftragDetails: { ...influencer.auftragDetails, agency_services_enabled: true, ksk_enabled: true, ksk_value: 6450 } };
    document.body.innerHTML = renderSummaryCards(mitKsk, 126250, 42, 17, 3400, 0);
    expect(wert('ksk-anteil')).toBe(euro('6.450'));
    expect(gruppe('verbrauch').textContent).toContain('KSK-Anteil');
    expect(gruppe('verbrauch').textContent).toContain('Künstlersozialabgabe auf Honorare');
    expect(gruppe('verbrauch').querySelectorAll('.kennzahl-gruppe__neben > .kennzahl')).toHaveLength(2);

    window.canSeePricing = () => false;
    document.body.innerHTML = renderSummaryCards(mitKsk, 126250, 42, 17, 3400, 0);
    expect(document.querySelector('[data-summary-value="ksk-anteil"]')).toBeNull();
    expect(gruppe('verbrauch').textContent).not.toContain('KSK');
  });

  it('ohne KSK-Topf steht ein Strich da statt einer Null', () => {
    document.body.innerHTML = renderSummaryCards(influencer, 126250, 42, 17, 3400, 0);
    expect(wert('ksk-anteil')).toBe('–');
    expect(gruppe('verbrauch').textContent).toContain('kein KSK-Topf im Auftrag');
  });

  it('Status je Gruppe: steht fest, im Rahmen, Videos fehlen', () => {
    document.body.innerHTML = renderSummaryCards(influencer, 126250, 42, 17, 3400, 0);
    const status = key => gruppe(key).querySelector('.kennzahl-gruppe__status');
    expect(status('budget').textContent).toBe('Steht fest');
    expect(status('verbrauch').textContent).toBe('Im Rahmen');
    expect(status('verbrauch').classList.contains('kennzahl-gruppe__status--erfolg')).toBe(true);
    expect(status('buchungen').textContent).toBe('6 Videos fehlen');
  });

  it('über dem Topf: Status Überschritten und der Betrag drüber', () => {
    document.body.innerHTML = renderSummaryCards(influencer, 220000, 48, 20, 0, 0);
    expect(gruppe('verbrauch').querySelector('.kennzahl-gruppe__status').textContent).toBe('Überschritten');
    expect(gruppe('verbrauch').textContent).toContain('5.500\u00A0€ drüber');
    expect(gruppe('buchungen').querySelector('.kennzahl-gruppe__status').textContent).toBe('Vollständig');
  });

  it('Formel-Hinweise nur intern', () => {
    expect(renderSummaryCards(influencer, 0, 0, 0, 0, 0)).toContain('card-hint');
    window.canSeePricing = () => false;
    expect(renderSummaryCards(influencer, 0, 0, 0, 0, 0)).not.toContain('card-hint');
  });

  it('Influencer-Karten nutzen kampagne.creator_budget als Slice', () => {
    const html = renderSummaryCards({ ...influencer, volumen: 20000, creator_budget: 15000 }, 3000, 1, 1, 0, 0);
    expect(html).toContain(euro('15.000'));
    expect(html).toContain(euro('12.000'));
    expect(html).not.toContain(euro('214.500'));
  });

  it('Mixed ugc+influencer bleibt beim Creator-Topf', () => {
    const html = renderSummaryCards({ ...influencer, auftragDetails: { campaign_type: ['ugc_paid', 'influencer'] } }, 3000, 1, 1, 0, 0);
    expect(html).toContain('Creatorbudget');
    expect(html).toContain('Offenes Creator Budget');
  });
});

describe('Kennzahlen der Kampagne: UGC', () => {
  const ugc = {
    auftrag: { id: 'a1', nettobetrag: 10000, creator_budget: 8000 },
    auftragDetails: { campaign_type: ['ugc_paid'] }
  };
  const kooperationen = [{ id: 'k1', verkaufspreis_zusatzkosten: 0 }];
  const videos = [{ kooperation_id: 'k1', einkaufspreis_netto: 1000, verkaufspreis_netto: 2000 }];
  const zeige = (daten = ugc, rows = { kooperationen, videos }, isKunde = false) => {
    document.body.innerHTML = renderSummaryCards(daten, 2000, 1, 1, 0, 0, 0, { ...rows, isKunde });
  };

  it('UGC-Labels, Rest aus der Overview (netto − EK − Fee − KSK − Extra) statt creator_budget − VK', () => {
    zeige();
    const text = document.body.textContent;
    expect(text).toContain('Auftragsvolumen');
    expect(text).toContain('Verbrauchtes Budget');
    expect(text).toContain('Verfügbares Budget');
    expect(text).toContain('Zusatzkosten');
    expect(text).not.toContain('Creatorbudget');
    expect(text).not.toContain('Offenes Creator Budget');
    expect(wert('spent-budget')).toBe(euro('2.000'));
    expect(wert('open-budget')).toBe(euro('8.000'));
    expect(document.body.innerHTML).toContain('Auftragsvolumen − Zusatzleistungen − Verbrauchtes Budget');
  });

  it('Agenturanteil steht nicht da, Creator-Anteil und KSK-Anteil nur intern', () => {
    const mitKsk = { ...ugc, auftragDetails: { ...ugc.auftragDetails, agency_services_enabled: true, ksk_enabled: true, ksk_value: 500 } };
    zeige(mitKsk);
    const labels = [...document.querySelectorAll('.kennzahl__label > span')].map(l => l.textContent);
    expect(labels).not.toContain('Agenturanteil');
    expect(labels).toContain('KSK-Anteil');
    expect(wert('ksk-anteil')).toBe(euro('500'));
    expect(wert('creator-anteil')).toBe(euro('1.000'));
    window.canSeePricing = () => false;
    zeige(mitKsk, { kooperationen, videos }, true);
    expect(document.querySelector('[data-summary-value="creator-anteil"]')).toBeNull();
    expect(document.querySelector('[data-summary-value="ksk-anteil"]')).toBeNull();
    expect(document.body.innerHTML).not.toContain('card-hint');
  });

  it('zählt einen Verkaufspreis ohne Einkauf im Verbrauch und nennt ihn intern', () => {
    zeige(ugc, { kooperationen, videos: [{ kooperation_id: 'k1', einkaufspreis_netto: null, verkaufspreis_netto: 3000 }] });
    expect(wert('spent-budget')).toBe(euro('3.000'));
    expect(wert('open-budget')).toBe(euro('7.000'));
    expect(gruppe('verbrauch').textContent).toContain('Verkaufspreis ohne Einkauf');
  });

  it('UGC + Vor-Ort-Produktion bleibt UGC', () => {
    zeige({ ...ugc, auftragDetails: { campaign_type: ['vorort_produktion', 'ugc_paid', 'ugc_organic'] } });
    expect(document.body.textContent).toContain('Verfügbares Budget');
    expect(document.body.textContent).not.toContain('Offenes Creator Budget');
  });

  it('rechnet mit dem Kampagnen-Volumen statt dem ganzen Auftrag', () => {
    zeige({ ...ugc, volumen: 3000, creator_budget: 3000, videoanzahl: 3, creatoranzahl: 1 });
    expect(wert('gesamt-netto')).toBe(euro('3.000'));
    expect(document.body.innerHTML).not.toContain('10.000');
    expect(wert('creators')).toBe('1 von 1');
    expect(wert('videos')).toBe('1 von 3');
  });

  it('updateSummaryCardsDOM setzt die Gruppen neu und schreibt den Rest aus der Overview', () => {
    zeige();
    const vorher = document.querySelector('[data-kampagne-kennzahlen]');
    updateSummaryCardsDOM(ugc, 2000, 1, 1, 0, 0, 0, { kooperationen, videos: [...videos, { kooperation_id: 'k1', einkaufspreis_netto: 500, verkaufspreis_netto: 1000 }] });
    expect(document.querySelector('[data-kampagne-kennzahlen]')).not.toBe(vorher);
    expect(wert('open-budget')).toBe(euro('7.000'));
  });
});
