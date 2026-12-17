import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const sql = readFileSync(resolve(__dirname, '../../supabase/migrations/20270116_zugangsart_link_zugang.sql'), 'utf8');

function funktion(name) {
  const start = sql.indexOf(`FUNCTION public.${name}(`);
  expect(start, name).toBeGreaterThan(-1);
  const ende = sql.indexOf('$$;', start);
  return sql.slice(start, ende);
}

describe('Migration Zugangsart (Link-Zugang)', () => {
  it('erzwingt pro Zugangsart die passenden Felder: Link ohne Klartext-Token und ohne Code', () => {
    expect(sql).toMatch(/zugangsart = 'link' AND token IS NULL AND token_hash IS NOT NULL AND code_hash IS NULL/);
    expect(sql).toMatch(/zugangsart = 'code' AND code_hash IS NOT NULL AND \(token IS NOT NULL OR token_hash IS NOT NULL\)/);
    expect(sql).toMatch(/UNIQUE INDEX IF NOT EXISTS uq_list_shares_token_hash/);
  });

  it('lässt Link-Zugänge nie über den Gast-JWT lesen und beendet alte Sitzungen über sv', () => {
    const passt = funktion('share_claim_sitzung_passt');
    expect(passt).toMatch(/p_zugangsart = 'code'/);
    expect(passt).toMatch(/auth\.jwt\(\) ->> 'sv'/);
    expect(funktion('share_claim_has_access')).toMatch(/share_claim_sitzung_passt\(ls\.zugangsart, ls\.session_version\)/);
    expect(funktion('can_gast_access_skript')).toMatch(/share_claim_sitzung_passt\(ls\.zugangsart, ls\.session_version\)/);
  });

  it('gibt Staff keine Hashes: Spalten-Grant ohne code_hash und token_hash', () => {
    expect(sql).toMatch(/REVOKE SELECT ON public\.list_shares FROM anon, authenticated;/);
    const grant = sql.match(/GRANT SELECT \(([\s\S]*?)\) ON public\.list_shares TO authenticated;/);
    expect(grant).not.toBeNull();
    expect(grant[1]).not.toMatch(/code_hash|token_hash/);
    expect(grant[1]).toMatch(/zugangsart/);
  });

  it('liest geteilte Listen nur mit der Service Role, Code-Gäste der Masterliste nur mit Claim', () => {
    expect(sql).toMatch(/REVOKE ALL ON FUNCTION public\.share_liste_lesen\(text, uuid\) FROM PUBLIC, anon, authenticated;/);
    expect(sql).toMatch(/GRANT EXECUTE ON FUNCTION public\.share_liste_lesen\(text, uuid\) TO service_role;/);
    expect(funktion('masterliste_gast_lesen')).toMatch(/share_claim_has_access\('creator_list', p_list_id\)/);
  });

  it('gibt keine Kontaktdaten oder Preise in der festen Spaltenliste aus', () => {
    const lesen = funktion('share_liste_lesen');
    for (const feld of ['email', 'telefon', 'preis', 'honorar', 'adresse\'', 'iban']) {
      expect(lesen, feld).not.toMatch(new RegExp(`'${feld}`, 'i'));
    }
  });
});

describe('Migration Link abrufbar (token_enc)', () => {
  const abrufbar = readFileSync(resolve(__dirname, '../../supabase/migrations/20270121_link_zugang_link_abrufbar.sql'), 'utf8');

  it('legt token_enc an und leitet link_abrufbar daraus ab', () => {
    expect(abrufbar).toMatch(/ADD COLUMN IF NOT EXISTS token_enc text/);
    expect(abrufbar).toMatch(/link_abrufbar boolean\s+GENERATED ALWAYS AS \(token IS NOT NULL OR token_enc IS NOT NULL\) STORED/);
  });

  it('gibt Staff nur das Flag, nie den verschlüsselten Token', () => {
    const grants = [...abrufbar.matchAll(/GRANT SELECT \(([\s\S]*?)\) ON public\.list_shares TO authenticated;/g)];
    expect(grants).toHaveLength(1);
    expect(grants[0][1].trim()).toBe('link_abrufbar');
    const ohneKommentare = abrufbar.replace(/^--.*$/gm, '');
    expect(ohneKommentare).not.toMatch(/GRANT[^;]*token_enc/);
  });
});

describe('Migration Profilbild in share_liste_lesen', () => {
  const neu = readFileSync(resolve(__dirname, '../../supabase/migrations/20270118_share_liste_profilbild.sql'), 'utf8');

  it('ergänzt das Profilbild in beiden Zweigen und setzt die Grants erneut', () => {
    expect(neu.match(/'profilbild', COALESCE\(/g)).toHaveLength(2);
    expect(neu).toMatch(/REVOKE ALL ON FUNCTION public\.share_liste_lesen\(text, uuid\) FROM PUBLIC, anon, authenticated;/);
    expect(neu).toMatch(/GRANT EXECUTE ON FUNCTION public\.share_liste_lesen\(text, uuid\) TO service_role;/);
  });

  it('gibt weiterhin keine Kontaktdaten oder Preise aus', () => {
    for (const feld of ['email', 'telefon', 'preis', 'honorar', 'adresse\'', 'iban']) {
      expect(neu, feld).not.toMatch(new RegExp(`'${feld}`, 'i'));
    }
  });
});
