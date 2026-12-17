import { describe, it, expect, vi } from 'vitest';
import {
  LINK_RECHTE as SERVER_LINK_RECHTE,
  ZUGANG_REGELN as SERVER_REGELN,
  pruefeZugang,
} from '../../supabase/functions/_shared/zugang/zugangsarten.ts';
import { ENTITY_TABELLE, darfTeilen } from '../../supabase/functions/_shared/zugang/darfTeilen.ts';
import {
  LINK_RECHTE, RESSOURCE_TEXT, ZUGANG_REGELN, rechteFuer, startZugangsart,
} from '../modules/share/shareKonfig.js';

describe('Zugangsarten: Server und Oberfläche', () => {
  it('haben dieselben Regeln', () => {
    expect(ZUGANG_REGELN).toEqual(SERVER_REGELN);
    expect(LINK_RECHTE).toBe(SERVER_LINK_RECHTE);
  });

  it('kennen für jede Ressource Text und Tabelle', () => {
    for (const type of Object.keys(ZUGANG_REGELN)) {
      expect(RESSOURCE_TEXT[type], type).toBeTruthy();
      expect(ENTITY_TABELLE[type], type).toBeTruthy();
    }
  });

  it('bietet Ohne Code nur für Masterliste und Casting an', () => {
    const mitLink = Object.entries(ZUGANG_REGELN).filter(([, r]) => r.zugangsarten.includes('link')).map(([t]) => t);
    expect(mitLink.sort()).toEqual(['creator_list', 'sourcing']);
    expect(startZugangsart('creator_list')).toBe('link');
    expect(startZugangsart('kampagne')).toBe('code');
    expect(rechteFuer('sourcing', 'link')).toEqual(['ansehen']);
    expect(rechteFuer('sourcing', 'code')).toEqual(['ansehen', 'feedback']);
    expect(rechteFuer('creator_list', 'link')).toEqual(['ansehen']);
    expect(rechteFuer('creator_list', 'code')).toEqual(['ansehen', 'feedback']);
  });
});

describe('pruefeZugang (Server)', () => {
  it('lehnt Link-Zugang für reine Code-Ressourcen ab', () => {
    expect(pruefeZugang('kampagne', 'link', 'ansehen')).toMatch(/nur mit Code/);
    expect(pruefeZugang('skript_paket', 'link', 'ansehen')).toMatch(/nur mit Code/);
  });

  it('erlaubt ohne Code nur „Nur ansehen“', () => {
    expect(pruefeZugang('sourcing', 'link', 'ansehen')).toBeNull();
    expect(pruefeZugang('sourcing', 'link', 'feedback')).toMatch(/Nur ansehen/);
  });

  it('prüft Rechte und Typ beim Code-Zugang', () => {
    expect(pruefeZugang('sourcing', 'code', 'feedback')).toBeNull();
    expect(pruefeZugang('creator_list', 'code', 'feedback')).toBeNull();
    expect(pruefeZugang('creator_list', 'code', 'bearbeiten')).toMatch(/Rechte/);
    expect(pruefeZugang('unbekannt', 'code', 'ansehen')).toMatch(/Listen-Typ/);
    expect(pruefeZugang('sourcing', 'egal', 'ansehen')).toMatch(/Zugangsart/);
  });
});

describe('darfTeilen', () => {
  function client(ergebnis) {
    const kette = {
      select: vi.fn(() => kette),
      eq: vi.fn(() => kette),
      maybeSingle: vi.fn(async () => ergebnis),
    };
    return { from: vi.fn(() => kette), kette };
  }

  it('fragt die Tabelle der Ressource mit dem Client des Mitarbeiters ab', async () => {
    const c = client({ data: { id: 'l1' }, error: null });
    expect(await darfTeilen(c, 'creator_list', 'l1')).toBe(true);
    expect(c.from).toHaveBeenCalledWith('creator_list');
    expect(c.kette.eq).toHaveBeenCalledWith('id', 'l1');
  });

  it('verweigert, wenn die RLS nichts liefert, bei Fehlern und unbekannten Typen', async () => {
    expect(await darfTeilen(client({ data: null, error: null }), 'sourcing', 's1')).toBe(false);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await darfTeilen(client({ data: null, error: { message: 'x' } }), 'sourcing', 's1')).toBe(false);
    expect(await darfTeilen(client({ data: { id: 'x' } }), 'unbekannt', 'x')).toBe(false);
    expect(await darfTeilen(client({ data: { id: 'x' } }), 'sourcing', '')).toBe(false);
  });
});
