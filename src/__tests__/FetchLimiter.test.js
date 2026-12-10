import { describe, it, expect, vi } from 'vitest';
import { limitFetch } from '../core/fetchLimiter.js';

const BASE = 'https://x.supabase.co';

function steuerbarerFetch() {
  const offen = [];
  const fetchFn = vi.fn((input) => new Promise((resolve, reject) => {
    offen.push({ url: String(input?.url || input), resolve, reject });
  }));
  return { fetchFn, offen };
}

const flush = () => new Promise(r => setTimeout(r, 0));

describe('limitFetch', () => {
  it('laesst hoechstens max Requests gleichzeitig laufen, der Rest wartet FIFO', async () => {
    const { fetchFn, offen } = steuerbarerFetch();
    const limited = limitFetch(fetchFn, 2);

    const antworten = [1, 2, 3, 4].map(n => limited(`${BASE}/rest/v1/t?n=${n}`));
    expect(fetchFn).toHaveBeenCalledTimes(2);

    offen[0].resolve('r1');
    await flush();
    expect(fetchFn).toHaveBeenCalledTimes(3);
    expect(offen[2].url).toContain('n=3');

    offen[1].resolve('r2');
    offen[2].resolve('r3');
    await flush();
    offen[3].resolve('r4');
    await expect(Promise.all(antworten)).resolves.toEqual(['r1', 'r2', 'r3', 'r4']);
  });

  it('gibt den Platz auch bei Fehler frei und reicht den Fehler durch', async () => {
    const { fetchFn, offen } = steuerbarerFetch();
    const limited = limitFetch(fetchFn, 1);

    const erste = limited(`${BASE}/rest/v1/a`);
    const zweite = limited(`${BASE}/rest/v1/b`);
    offen[0].reject(new TypeError('Failed to fetch'));

    await expect(erste).rejects.toThrow('Failed to fetch');
    await flush();
    expect(fetchFn).toHaveBeenCalledTimes(2);
    offen[1].resolve('ok');
    await expect(zweite).resolves.toBe('ok');
  });

  it('Storage, Edge Functions und Auth gehen am Limit vorbei', () => {
    const { fetchFn } = steuerbarerFetch();
    const limited = limitFetch(fetchFn, 1);

    limited(`${BASE}/rest/v1/a`);
    limited(`${BASE}/storage/v1/object/x.png`);
    limited(`${BASE}/functions/v1/share-list`);
    limited(new Request(`${BASE}/auth/v1/token?grant_type=refresh_token`));
    limited(`${BASE}/rest/v1/b`);

    expect(fetchFn).toHaveBeenCalledTimes(4);
    expect(fetchFn.mock.calls.map(c => String(c[0]?.url || c[0]))).not.toContain(`${BASE}/rest/v1/b`);
  });

  it('nimmt einen abgebrochenen Request aus der Warteschlange', async () => {
    const { fetchFn, offen } = steuerbarerFetch();
    const limited = limitFetch(fetchFn, 1);
    const ctrl = new AbortController();

    limited(`${BASE}/rest/v1/a`);
    const abgebrochen = limited(`${BASE}/rest/v1/b`, { signal: ctrl.signal });
    const dritte = limited(`${BASE}/rest/v1/c`);
    ctrl.abort();

    await expect(abgebrochen).rejects.toMatchObject({ name: 'AbortError' });
    offen[0].resolve('a');
    await flush();
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(offen[1].url).toContain('/c');
    offen[1].resolve('c');
    await expect(dritte).resolves.toBe('c');
  });

  it('startet einen schon abgebrochenen Request gar nicht', async () => {
    const { fetchFn } = steuerbarerFetch();
    const limited = limitFetch(fetchFn, 1);
    const ctrl = new AbortController();
    ctrl.abort();

    await expect(limited(`${BASE}/rest/v1/a`, { signal: ctrl.signal })).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetchFn).not.toHaveBeenCalled();
  });
});
