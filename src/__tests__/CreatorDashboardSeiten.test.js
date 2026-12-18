// Creator-Dashboard (ADR 0105): Sitzung im Browser, Übersicht und Briefing-Aufbereitung.
import { describe, it, expect, beforeEach } from 'vitest';
import { ladeSitzung, loescheSitzung, speichereSitzung } from '../modules/creator-dashboard/dashboardApi.js';
import { lieferartLabel, renderUebersicht, teileKooperationen } from '../modules/creator-dashboard/dashboardUebersicht.js';
import { alsPunkte, dashboardBriefing } from '../modules/creator-dashboard/dashboardBriefingModell.js';
import { initialen } from '../modules/creator-dashboard/dashboardRahmen.js';
import { renderEinstieg } from '../modules/creator-dashboard/dashboardEinstieg.js';

const TOKEN = 'a'.repeat(48);

describe('Sitzung im Browser', () => {
  beforeEach(() => localStorage.clear());

  it('liegt je Token und läuft ab', () => {
    const jetzt = 1_000_000;
    speichereSitzung(TOKEN, { sitzung: 's1', name: 'Lea', ablaufSekunden: 60 }, jetzt);
    expect(ladeSitzung(TOKEN, jetzt + 30_000)).toMatchObject({ sitzung: 's1', name: 'Lea' });
    expect(ladeSitzung('b'.repeat(48), jetzt)).toBeNull();
    expect(ladeSitzung(TOKEN, jetzt + 61_000)).toBeNull();
    expect(ladeSitzung(TOKEN, jetzt)).toBeNull();
  });

  it('lässt sich abmelden', () => {
    speichereSitzung(TOKEN, { sitzung: 's1', name: 'Lea', ablaufSekunden: 60 });
    loescheSitzung(TOKEN);
    expect(ladeSitzung(TOKEN)).toBeNull();
  });
});

describe('Einstieg', () => {
  it('verteilt einen per Autofill eingesetzten Code auf alle Felder', () => {
    const el = document.createElement('div');
    document.body.appendChild(el);
    renderEinstieg(el, TOKEN, { art: 'creator', name: 'Lea' }, () => {}, () => {});
    const [erstes] = el.querySelectorAll('.otp-input');
    erstes.value = '482917';
    erstes.dispatchEvent(new Event('input', { bubbles: true }));
    expect([...el.querySelectorAll('.otp-input')].map(i => i.value).join('')).toBe('482917');
    el.remove();
  });

  it('fragt nur Managements nach dem Namen', () => {
    const el = document.createElement('div');
    renderEinstieg(el, TOKEN, { art: 'creator', name: 'Lea' }, () => {}, () => {});
    expect(el.querySelector('#cdash-name')).toBeNull();
    renderEinstieg(el, TOKEN, { art: 'management', name: 'heyhey.' }, () => {}, () => {});
    expect(el.querySelector('#cdash-name')).not.toBeNull();
    expect(el.textContent).toContain('Du öffnest das Dashboard von heyhey.');
  });
});

describe('Übersicht', () => {
  it('zeigt die Lieferart je Vertragstyp', () => {
    expect(lieferartLabel('UGC', 'raw_cut')).toBe('Raw Cut');
    expect(lieferartLabel('UGC', 'fertig_geschnitten')).toBe('Fertiges Video');
    expect(lieferartLabel('UGC', 'rohmaterial')).toBe('Rohmaterial');
    expect(lieferartLabel('Influencer Kooperation', null)).toBe('Fertiges Video');
    expect(lieferartLabel('Videograph', null)).toBeNull();
    expect(lieferartLabel(null, null)).toBeNull();
  });

  it('teilt in laufend und abgeschlossen', () => {
    const t = teileKooperationen([{ id: '1' }, { id: '2', abgeschlossen: true }]);
    expect(t.laufend.map(k => k.id)).toEqual(['1']);
    expect(t.abgeschlossen.map(k => k.id)).toEqual(['2']);
  });

  it('rendert Zeilen und den Leerzustand', () => {
    const el = document.createElement('div');
    const daten = {
      art: 'creator',
      name: 'Julia Lass',
      kooperationen: [{ id: 'k1', titel: 'DA <Direkt>', unternehmen: 'DA', vertragTyp: 'UGC', lieferart: 'raw_cut', contentAbgabe: '2026-12-01' }]
    };
    let geoeffnet = null;
    renderUebersicht(el, daten, { tab: 'laufend', onTab: () => {}, onOeffnen: (id) => { geoeffnet = id; } });
    expect(el.textContent).toContain('Willkommen Julia Lass');
    expect(el.innerHTML).toContain('DA &lt;Direkt&gt;');
    expect(el.textContent).toContain('Raw Cut');
    expect(el.textContent).toContain('01.12.2026');
    el.querySelector('[data-koop]').click();
    expect(geoeffnet).toBe('k1');

    renderUebersicht(el, daten, { tab: 'abgeschlossen', onTab: () => {}, onOeffnen: () => {} });
    expect(el.textContent).toContain('Noch keine abgeschlossene Kooperation');
  });

  it('zeigt dem Management den gewählten Creator', () => {
    const el = document.createElement('div');
    renderUebersicht(el, {
      art: 'management', name: 'heyhey. Management GmbH', aktiverCreator: 'c2',
      creator: [{ id: 'c1', name: 'Alina' }, { id: 'c2', name: 'Jessica Haller' }], kooperationen: []
    }, { tab: 'laufend', onTab: () => {}, onOeffnen: () => {} });
    expect(el.querySelector('.cdash-seite__kicker').textContent).toBe('heyhey. Management GmbH');
    expect(el.querySelector('.cdash-seite__titel').textContent).toBe('Jessica Haller');
  });

  it('bildet Initialen', () => {
    expect(initialen('SharkNinja Germany GmbH')).toBe('SG');
    expect(initialen('Lea')).toBe('L');
    expect(initialen('')).toBe('?');
  });
});

describe('Briefing-Aufbereitung', () => {
  const koop = {
    titel: 'DA Direkt',
    contentAbgabe: '2026-12-01',
    videoanzahl: 1,
    briefing: {
      is_draft: false,
      aktivierung_name: 'DA Direkt',
      plattformen: ['instagram', 'tiktok'],
      seitenverhaeltnisse: ['9:16'],
      videolaenge_von: 15,
      videolaenge_bis: 25,
      kernbotschaft: 'Die Kasse spart.',
      vorgabe_pflicht: '- Was ist passiert\n2. Konkrete Zahl\n\n• Werbekennzeichnung',
      produkte: [{ id: 'p1', name: 'Zahnzusatz', url: 'https://da-direkt.de/zahn', usp: 'Testsieger' }]
    }
  };

  it('zerlegt Pflichtangaben in Punkte', () => {
    expect(alsPunkte(koop.briefing.vorgabe_pflicht)).toEqual(['Was ist passiert', 'Konkrete Zahl', 'Werbekennzeichnung']);
    expect(alsPunkte('')).toEqual([]);
  });

  it('füllt Eckdaten, Wichtigstes und Sektionen', () => {
    const m = dashboardBriefing(koop);
    const eck = Object.fromEntries(m.eckdaten.map(e => [e.label, e.wert]));
    expect(eck['Content-Abgabe']).toBe('01.12.2026');
    expect(eck.Plattform).toContain('Instagram');
    expect(eck.Format).toContain('9:16');
    expect(eck['Videolänge']).toContain('15');
    expect(m.wichtig).toMatchObject({ titel: 'Das Wichtigste in Kürze', untertitel: '1 Video' });
    expect(m.wichtig.punkte).toHaveLength(3);

    const alle = m.sektionen.flatMap(s => s.eintraege);
    expect(alle.some(e => e.field?.name === 'vorgabe_pflicht')).toBe(false);
    expect(alle.some(e => e.art === 'produkt' && e.name === 'Zahnzusatz')).toBe(true);
    expect(m.sektionen.map(s => s.id)).toEqual(['rahmen', 'produkt']);
  });

  it('kommt ohne Briefing aus', () => {
    const m = dashboardBriefing({ titel: 'X', briefing: null });
    expect(m.wichtig).toBeNull();
    expect(m.sektionen).toEqual([]);
  });
});
