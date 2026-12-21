import { describe, expect, it } from 'vitest';
import {
  filtereZeilen,
  freigabeStatus,
  kooperationZeilen,
  teilnehmerZeilen,
  zugangsZustand
} from '../modules/creator-dashboard/crm/dashboardZugangModell.js';

describe('zugangsZustand', () => {
  it('eigener aktiver Zugang gewinnt vor Management', () => {
    const eigene = [{ id: 'a', revoked_at: '2026-12-01' }, { id: 'b', revoked_at: null }];
    expect(zugangsZustand({ eigene, managementZugang: { id: 'm' } })).toEqual({ art: 'aktiv', zugang: eigene[1] });
  });

  it('ohne eigenen aktiven, aber mit Management: Hinweis', () => {
    expect(zugangsZustand({ eigene: [{ id: 'a', revoked_at: '2026-12-01' }], managementZugang: { id: 'm' } }).art).toBe('management');
  });

  it('nur widerrufene: der zuletzt widerrufene', () => {
    const z = zugangsZustand({ eigene: [{ id: 'alt', revoked_at: '2026-11-01' }, { id: 'neu', revoked_at: '2026-12-01' }] });
    expect(z).toEqual({ art: 'widerrufen', zugang: { id: 'neu', revoked_at: '2026-12-01' } });
  });

  it('nie einer: keiner', () => {
    expect(zugangsZustand({ eigene: [] })).toEqual({ art: 'keiner', zugang: null });
  });
});

describe('freigabeStatus', () => {
  it('unterscheidet frei, gesperrt und nicht', () => {
    expect(freigabeStatus(null)).toBe('nicht');
    expect(freigabeStatus({ freigeschaltet_am: '2026-12-01', gesperrt_am: null })).toBe('frei');
    expect(freigabeStatus({ freigeschaltet_am: '2026-12-01', gesperrt_am: '2026-12-05' })).toBe('gesperrt');
  });
});

describe('kooperationZeilen', () => {
  const koops = [
    { id: 'k1', name: 'Julia Lass 2/26', creator_id: 'c1', kampagne: { id: 'ka1', kampagnenname: 'EHG', eigener_name: 'EHG - Paid' } },
    { id: 'k2', name: 'Julia Lass 13/26', creator_id: 'c1', kampagne: null }
  ];
  const freigaben = [{ kooperation_id: 'k1', freigeschaltet_am: '2026-11-05T10:00:00Z', gesperrt_am: null }];
  const vertraege = [
    { kooperation_id: 'k1', vertrag: { status: 'abgelehnt' } },
    { kooperation_id: 'k1', vertrag: { status: 'unterschrieben', unterschriebener_vertrag_url: 'x.pdf' } }
  ];

  it('verbindet Kampagne, Vertrag (ohne abgelehnte) und Freigabe', () => {
    const [z1, z2] = kooperationZeilen(koops, freigaben, vertraege, new Map([['c1', 'Julia Lass']]));
    expect(z1).toMatchObject({
      kampagne: 'EHG - Paid',
      creatorName: 'Julia Lass',
      vertrag: { key: 'unterschrieben', label: 'Unterschrieben' },
      status: 'frei',
      seit: '2026-11-05T10:00:00Z'
    });
    expect(z2).toMatchObject({ kampagne: '', vertrag: { key: 'kein_vertrag', label: 'Kein Vertrag' }, status: 'nicht', seit: null });
  });

  it('filtert nach Status und Suchbegriff (Name, Kampagne, Creator)', () => {
    const zeilen = kooperationZeilen(koops, freigaben, vertraege, new Map([['c1', 'Julia Lass']]));
    expect(filtereZeilen(zeilen, { status: 'nicht' }).map(z => z.id)).toEqual(['k2']);
    expect(filtereZeilen(zeilen, { suche: 'paid' }).map(z => z.id)).toEqual(['k1']);
    expect(filtereZeilen(zeilen, { suche: 'julia', status: 'gesperrt' })).toEqual([]);
  });
});

describe('teilnehmerZeilen', () => {
  it('führt Creator und Management zusammen, zuletzt geöffnet zuerst', () => {
    const zeilen = teilnehmerZeilen([
      { rolle: 'Creator', teilnehmer: [{ id: 't1', name: 'Julia', last_seen_at: '2026-12-01T10:00:00Z' }] },
      { rolle: 'Management · Agentur', teilnehmer: [{ id: 't2', name: 'Anna', last_seen_at: null, first_seen_at: '2026-12-09T16:12:00Z' }] }
    ]);
    expect(zeilen.map(t => [t.name, t.rolle])).toEqual([['Anna', 'Management · Agentur'], ['Julia', 'Creator']]);
  });
});
