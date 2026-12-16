import { describe, it, expect, vi, afterEach } from 'vitest';
import { istMasterlistenGast, ladeMasterlisteAlsGast } from '../modules/creator/masterlisteGastAnsicht.js';

afterEach(() => {
  delete window.guestShare;
});

describe('Masterliste für Code-Gäste', () => {
  it('greift nur im Gast-Modus der Masterliste', () => {
    expect(istMasterlistenGast()).toBe(false);
    window.guestShare = { entityType: 'sourcing' };
    expect(istMasterlistenGast()).toBe(false);
    window.guestShare = { entityType: 'creator_list' };
    expect(istMasterlistenGast()).toBe(true);
  });

  it('liest über die RPC und kürzt mit dem Leser von share-view', async () => {
    const rpc = vi.fn(async () => ({
      data: { titel: 'Food', zeilen: [{ name: 'Lisa', instagram: 'https://evil.com/x', email: 'geheim@x.de' }] },
      error: null,
    }));
    const liste = await ladeMasterlisteAlsGast('l1', { rpc });

    expect(rpc).toHaveBeenCalledWith('masterliste_gast_lesen', { p_list_id: 'l1' });
    expect(liste.titel).toBe('Food');
    expect(liste.zeilen[0].instagram).toBeNull();
    expect(JSON.stringify(liste)).not.toContain('geheim');
  });

  it('liefert null, wenn die RPC den Zugriff verweigert', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const rpc = vi.fn(async () => ({ data: null, error: { code: '42501' } }));
    expect(await ladeMasterlisteAlsGast('l1', { rpc })).toBeNull();
  });
});
