import { describe, it, expect } from 'vitest';
import { generateToken, hashToken } from '../../supabase/functions/_shared/zugang/krypto.ts';
import {
  abrufbarerToken,
  entschluesselToken,
  verschluesselToken,
} from '../../supabase/functions/_shared/zugang/linkSpeicher.ts';

describe('zugang/linkSpeicher', () => {
  it('verschlüsselt den Token und bekommt ihn mit demselben Secret zurück', async () => {
    const token = generateToken();
    const gespeichert = await verschluesselToken(token, 'geheim');
    expect(gespeichert).toMatch(/^v1\.[\w-]+\.[\w-]+$/);
    expect(gespeichert).not.toContain(token);
    expect(await entschluesselToken(gespeichert, 'geheim')).toBe(token);
  });

  it('nimmt für jeden Aufruf einen frischen IV, gleicher Token ergibt anderen Text', async () => {
    const token = generateToken();
    expect(await verschluesselToken(token, 'geheim')).not.toBe(await verschluesselToken(token, 'geheim'));
  });

  it('liefert null bei anderem Secret, verändertem Text und fremdem Format', async () => {
    const gespeichert = await verschluesselToken(generateToken(), 'geheim');
    expect(await entschluesselToken(gespeichert, 'anderes')).toBeNull();
    const [version, iv, cipher] = gespeichert.split('.');
    const kaputt = `${version}.${iv}.${cipher.slice(0, -2)}${cipher.endsWith('AA') ? 'BB' : 'AA'}`;
    expect(await entschluesselToken(kaputt, 'geheim')).toBeNull();
    expect(await entschluesselToken('v2.a.b', 'geheim')).toBeNull();
    expect(await entschluesselToken('Klartext', 'geheim')).toBeNull();
    expect(await entschluesselToken(null, 'geheim')).toBeNull();
  });
});

describe('zugang/linkSpeicher: abrufbarerToken', () => {
  async function zeile(token, secret = 'geheim') {
    return { token: null, token_enc: await verschluesselToken(token, secret), token_hash: await hashToken(token) };
  }

  it('nimmt den Klartext-Token eines Code-Zugangs ohne Secret', async () => {
    expect(await abrufbarerToken({ token: 'klartext', token_enc: null, token_hash: null }, null)).toBe('klartext');
  });

  it('entschlüsselt token_enc, wenn der Hash dazu passt', async () => {
    const token = generateToken();
    expect(await abrufbarerToken(await zeile(token), 'geheim')).toBe(token);
  });

  it('liefert null, wenn der Hash nicht zum entschlüsselten Token passt (Link wurde ersetzt)', async () => {
    const token = generateToken();
    const ersetzt = { ...(await zeile(token)), token_hash: await hashToken(generateToken()) };
    expect(await abrufbarerToken(ersetzt, 'geheim')).toBeNull();
  });

  it('liefert null für ältere Link-Zugänge (nur Hash), bei fehlendem oder falschem Secret', async () => {
    const token = generateToken();
    expect(await abrufbarerToken({ token: null, token_enc: null, token_hash: await hashToken(token) }, 'geheim')).toBeNull();
    expect(await abrufbarerToken(await zeile(token), null)).toBeNull();
    expect(await abrufbarerToken(await zeile(token), 'anderes')).toBeNull();
  });
});
