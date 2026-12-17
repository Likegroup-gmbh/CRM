// Die Spalten der Gast-Ansicht stehen an drei Stellen: im Team (MASTERLISTE_SPALTEN), in der DB
// (Migration 20270122, hier gelesen) und im Leser (spalten.ts). Dieser Test hält sie zusammen.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ANCHOR_COLUMNS, DEFAULT_HIDDEN, MASTERLISTE_SPALTEN } from '../modules/creator/masterliste.js';
import { CASTING_SPALTEN, STANDARD_SPALTEN } from '../../supabase/functions/share-view/leser/spalten.ts';

const sql = readFileSync(resolve(__dirname, '../../supabase/migrations/20270122_masterliste_gast_spalten.sql'), 'utf8');
const code = sql.replace(/^--.*$/gm, '');

function funktion(name) {
  const start = code.indexOf(`FUNCTION public.${name}(`);
  expect(start, name).toBeGreaterThan(-1);
  return code.slice(start, code.indexOf('$$;', start));
}

/** Zeilen der VALUES-Liste von masterliste_gast_felder: [pos, spalte, feld, standard_aus]. */
function felder() {
  const rumpf = funktion('masterliste_gast_felder');
  return [...rumpf.matchAll(/\(\s*(\d+),\s*'([^']+)',\s*'([^']+)',\s*(true|false)\)/g)]
    .map(([, pos, spalte, feld, aus]) => ({ pos: Number(pos), spalte, feld, aus: aus === 'true' }));
}

describe('Migration Masterliste-Gast-Spalten: gleiche Spalten wie im Team', () => {
  it('kennt dieselben Standardspalten in derselben Reihenfolge wie die Masterliste im Team', () => {
    const teamOhneFeedback = ANCHOR_COLUMNS.filter((key) => key !== 'ml-col-feedback');
    expect(felder().map((f) => f.spalte)).toEqual(teamOhneFeedback);
    expect([...STANDARD_SPALTEN]).toEqual(teamOhneFeedback);
    expect(felder().map((f) => f.pos)).toEqual(teamOhneFeedback.map((_, i) => i + 1));
  });

  it('übernimmt die Standards des Teams: Creator Art, Sprachen, Mail, Telefon sind ohne Eintrag aus', () => {
    const aus = felder().filter((f) => f.aus).map((f) => f.spalte);
    expect(aus).toEqual(DEFAULT_HIDDEN);
    for (const key of aus) {
      expect(MASTERLISTE_SPALTEN.find((c) => c.key === key).defaultHidden).toBe(true);
    }
  });

  it('Casting behält die sieben Spalten von früher', () => {
    expect([...CASTING_SPALTEN]).toEqual(['ml-col-ig', 'ml-col-follower-ig', 'ml-col-engagement', 'ml-col-tt', 'ml-col-follower-tt', 'ml-col-ort', 'ml-col-branchen']);
  });

  it('bildet jede Spalte auf ein Feld ab, das die Zeile auch wirklich trägt', () => {
    const rumpf = funktion('masterliste_liste_lesen');
    for (const { feld } of felder()) {
      expect(rumpf, feld).toMatch(new RegExp(`'${feld}',`));
    }
  });
});

describe('Migration Masterliste-Gast-Spalten: nichts Ausgeblendetes verlässt die DB', () => {
  const rumpf = funktion('masterliste_liste_lesen');

  it('entfernt die Felder ausgeblendeter Spalten aus jeder Zeile', () => {
    expect(rumpf).toMatch(/v_weg := ARRAY\(\s*SELECT f\.feld FROM masterliste_gast_felder\(v_liste\.hidden_columns\) f WHERE NOT f\.sichtbar/);
    expect(rumpf).toMatch(/\)\s*-\s*v_weg\s*\)/);
  });

  it('gibt eigene Spalten nur mit „Für Kunden sichtbar“ und nur eingeblendete heraus', () => {
    expect(rumpf).toMatch(/c\.parent_type = 'masterliste'/);
    expect(rumpf).toMatch(/AND c\.visible_for_kunden\b/);
    expect(rumpf).toMatch(/NOT \(v_versteckt \? \('custom:' \|\| c\.id::text\)\)/);
    expect(rumpf).toMatch(/c\.field_type IN \('text', 'link', 'date', 'boolean', 'dropdown', 'number'\)/);
  });

  it('liest Werte nur der freigegebenen eigenen Spalten', () => {
    expect(rumpf).toMatch(/v\.custom_column_id IN \(\s*SELECT c\.id FROM entity_custom_columns c\s*WHERE c\.id::text IN \(SELECT x ->> 'id' FROM jsonb_array_elements\(v_eigene\)/);
  });

  it('hängt die Zeilen-ID weiter nur auf Wunsch an', () => {
    expect(rumpf).toMatch(/WHEN p_mit_zeilen_id THEN jsonb_build_object\('id', m\.id\)/);
  });

  it('ist nur für die Service Role ausführbar, share_liste_lesen mit denselben Rechten wie vorher', () => {
    for (const signatur of ['masterliste_gast_felder(jsonb)', 'masterliste_liste_lesen(uuid, boolean)', 'share_liste_lesen(text, uuid, boolean)']) {
      const maskiert = signatur.replace(/[()]/g, '\\$&');
      expect(code, signatur).toMatch(new RegExp(`REVOKE ALL ON FUNCTION public\\.${maskiert} FROM PUBLIC, anon, authenticated;`));
      expect(code, signatur).toMatch(new RegExp(`GRANT EXECUTE ON FUNCTION public\\.${maskiert} TO service_role;`));
    }
    expect(code).not.toMatch(/GRANT EXECUTE ON FUNCTION public\.(masterliste_liste_lesen|masterliste_gast_felder)[^;]*(anon|authenticated)/);
  });

  it('übergibt die Masterliste an masterliste_liste_lesen, Casting bleibt in share_liste_lesen', () => {
    const lesen = funktion('share_liste_lesen');
    expect(lesen).toMatch(/RETURN masterliste_liste_lesen\(p_entity_id, p_mit_zeilen_id\)/);
    expect(lesen).toMatch(/p_entity_type = 'sourcing'/);
    expect(lesen).not.toMatch(/'mail'|'telefon'/);
  });
});
