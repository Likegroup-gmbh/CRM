// Creator-Dashboard · Insights über Netlify: Screenshot ablegen, Link und Screenshots speichern
// (Entwurf, KI-Lauf, Aufräumen, Sperre nach Bestätigung), Link abrufen.
import { describe, it, expect, vi } from 'vitest';

const { createInsights } = require('../../netlify/functions/_shared/dashboard/insights.js');

const KAMP = 'kamp';
const VIDEO = '11111111-1111-4111-8111-111111111111';
const POST = '22222222-2222-4222-8222-222222222222';
const K = { kooperationId: 'koop', kampagneId: KAMP, zugangId: 'zugang', name: 'Julia Lass' };
const pfad = (n) => `${KAMP}/${POST}/173330000000${n}-IMG_${n}.jpg`;

/** Kleiner Supabase-Fake: Tabellen als Arrays, Storage als Set. */
function fake({ posts = [], dateien = [], content_format = ['Instagram Reel'] } = {}) {
  const t = {
    kooperation_videos: [{ id: VIDEO, kooperation_id: 'koop', content_format }],
    kooperation_post: posts,
    dashboard_verify_attempts: [],
  };
  const storage = new Set(dateien);
  const entfernt = [];
  const from = (name) => {
    const filter = [];
    let op = 'select';
    let payload = null;
    const treffer = () => t[name].filter((r) => filter.every((f) => f(r)));
    const ausfuehren = () => {
      if (op === 'insert') {
        const row = { ...payload };
        t[name].push(row);
        return [row];
      }
      if (op === 'update') return treffer().map((r) => Object.assign(r, payload));
      if (op === 'delete') {
        const weg = treffer();
        t[name] = t[name].filter((r) => !weg.includes(r));
        return weg;
      }
      return treffer();
    };
    const q = {
      select: () => q,
      eq: (k, v) => { filter.push((r) => r[k] === v); return q; },
      not: (k) => { filter.push((r) => r[k] != null); return q; },
      gte: () => q,
      insert: (p) => { op = 'insert'; payload = p; return q; },
      update: (p) => { op = 'update'; payload = p; return q; },
      delete: () => { op = 'delete'; return q; },
      maybeSingle: async () => ({ data: ausfuehren()[0] || null, error: null }),
      single: async () => ({ data: ausfuehren()[0] || null, error: null }),
      then: (res) => {
        const data = ausfuehren();
        return res({ data, count: data.length, error: null });
      },
    };
    return q;
  };
  const supabase = {
    from,
    storage: {
      from: () => ({
        createSignedUploadUrl: async (p) => ({ data: { token: `tok:${p}` }, error: null }),
        list: async (ordner) => ({ data: [...storage].filter((p) => p.startsWith(`${ordner}/`)).map((p) => ({ name: p.slice(ordner.length + 1) })) }),
        remove: async (liste) => { liste.forEach((p) => { storage.delete(p); entfernt.push(p); }); return {}; },
      }),
    },
  };
  return { supabase, t, entfernt };
}

const jetzt = () => new Date('2026-12-04T09:00:00Z');

describe('ablegen', () => {
  it('signierte URL im Ordner des Posts', async () => {
    const { supabase } = fake();
    const ins = createInsights({ supabase, kiStarten: vi.fn(), jetzt });
    const antwort = await ins.ablegen({ videoId: VIDEO, postId: POST, fileName: 'IMG_1.PNG', fileSize: 1000, contentType: 'image/jpeg' }, K);
    expect(antwort.pfad).toMatch(new RegExp(`^${KAMP}/${POST}/\\d+-IMG_1\\.jpg$`));
    expect(antwort.token).toBe(`tok:${antwort.pfad}`);
  });

  it('nach Bestätigung gesperrt', async () => {
    const { supabase } = fake({ posts: [{ id: 'x', video_id: VIDEO, status: 'confirmed' }] });
    const ins = createInsights({ supabase, kiStarten: vi.fn(), jetzt });
    await expect(ins.ablegen({ videoId: VIDEO, postId: POST, fileName: 'a.png', fileSize: 10, contentType: 'image/png' }, K))
      .rejects.toMatchObject({ status: 409, code: 'gesperrt' });
  });
});

describe('speichern', () => {
  it('neuer Entwurf mit Screenshots: Herkunft am Post, KI startet, Liegengebliebenes kommt weg', async () => {
    const { supabase, t, entfernt } = fake({ dateien: [pfad(1), pfad(2)] });
    const kiStarten = vi.fn();
    const ins = createInsights({ supabase, kiStarten, jetzt });
    const antwort = await ins.speichern({ videoId: VIDEO, postId: POST, link: '', pfade: [pfad(1)] }, K);
    expect(antwort).toEqual({ postId: POST, abrufen: false });
    expect(t.kooperation_post[0]).toMatchObject({
      id: POST, video_id: VIDEO, status: 'draft', source: 'manuell', plattform: 'ig_reel', screenshot_pfade: [pfad(1)],
      ki_status: 'laeuft', dashboard_eingereicht_at: '2026-12-04T09:00:00.000Z', dashboard_eingereicht_von: 'Julia Lass',
    });
    expect(entfernt).toEqual([pfad(2)]);
    expect(kiStarten).toHaveBeenCalledWith(POST);
    expect(t.dashboard_verify_attempts).toEqual([{ zugang_id: 'zugang', aktion: 'insights_lesen' }]);
  });

  it('neuer Link: erst abrufen, KI wartet auf den Abruf', async () => {
    const { supabase } = fake({ dateien: [pfad(1)] });
    const kiStarten = vi.fn();
    const ins = createInsights({ supabase, kiStarten, jetzt });
    const antwort = await ins.speichern({ videoId: VIDEO, postId: POST, link: 'https://www.instagram.com/reel/ABC123/', pfade: [pfad(1)] }, K);
    expect(antwort.abrufen).toBe(true);
    expect(kiStarten).not.toHaveBeenCalled();
  });

  it('ohne Link und Screenshots verschwindet der eigene Entwurf', async () => {
    const eigen = { id: POST, video_id: VIDEO, status: 'draft', screenshot_pfade: [pfad(1)], dashboard_eingereicht_at: '2026-12-01' };
    const { supabase, t, entfernt } = fake({ posts: [eigen], dateien: [pfad(1)] });
    const ins = createInsights({ supabase, kiStarten: vi.fn(), jetzt });
    expect(await ins.speichern({ videoId: VIDEO, postId: POST, link: '', pfade: [] }, K)).toEqual({ postId: null, abrufen: false });
    expect(t.kooperation_post).toEqual([]);
    expect(entfernt).toEqual([pfad(1)]);
  });

  it('Stories: Link abgelehnt; fremder Post-Ordner abgelehnt', async () => {
    const { supabase } = fake({ content_format: ['Instagram Story'] });
    const ins = createInsights({ supabase, kiStarten: vi.fn(), jetzt });
    await expect(ins.speichern({ videoId: VIDEO, postId: POST, link: 'https://www.instagram.com/stories/a/1', pfade: [] }, K))
      .rejects.toMatchObject({ code: 'nur_screenshots' });
    await expect(ins.speichern({ videoId: VIDEO, postId: POST, link: '', pfade: [`${KAMP}/anders/1733300000001-a.jpg`] }, K))
      .rejects.toMatchObject({ code: 'pfad' });
  });

  it('gleiche Screenshots, nur Link geändert: keine neue KI', async () => {
    const eigen = {
      id: POST, video_id: VIDEO, status: 'draft', link: null, screenshot_pfade: [pfad(1)], dashboard_eingereicht_at: '2026-12-01',
      metrics: { likes: 3 }, confidence: { likes: 0.9 },
    };
    const { supabase, t } = fake({ posts: [eigen], dateien: [pfad(1)] });
    const kiStarten = vi.fn();
    const ins = createInsights({ supabase, kiStarten, jetzt });
    await ins.speichern({ videoId: VIDEO, postId: POST, link: 'https://www.tiktok.com/@a/video/12345678901', pfade: [pfad(1)] }, K);
    expect(kiStarten).not.toHaveBeenCalled();
    expect(t.kooperation_post[0]).toMatchObject({ plattform: 'tiktok', metrics: { likes: 3 } });
  });
});

describe('abrufen', () => {
  const eigen = () => ({
    id: POST, video_id: VIDEO, kooperation_id: 'koop', status: 'draft', link: 'https://www.instagram.com/reel/ABC/',
    dashboard_eingereicht_at: '2026-12-01', ki_status: 'laeuft', ki_schritt: 'wartet',
  });

  it('bestätigt nach Abruf und startet danach die wartende KI', async () => {
    const { supabase } = fake({ posts: [eigen()] });
    const kiStarten = vi.fn();
    const abruf = vi.fn(async () => ({ statusCode: 200, body: JSON.stringify({ ok: true, post: { status: 'confirmed' } }) }));
    const ins = createInsights({ supabase, kiStarten, jetzt, abruf });
    expect(await ins.abrufen({ postId: POST }, K)).toEqual({ fertig: true, bestaetigt: true });
    expect(abruf.mock.calls[0][1]).toMatchObject({ userId: null, runId: null });
    expect(kiStarten).toHaveBeenCalledWith(POST);
  });

  it('TikTok läuft noch: runId zurück, KI wartet weiter', async () => {
    const { supabase } = fake({ posts: [eigen()] });
    const kiStarten = vi.fn();
    const abruf = vi.fn(async () => ({ statusCode: 200, body: JSON.stringify({ ok: true, pending: true, runId: 'run1' }) }));
    const ins = createInsights({ supabase, kiStarten, jetzt, abruf });
    expect(await ins.abrufen({ postId: POST }, K)).toEqual({ fertig: false, pending: true, runId: 'run1' });
    expect(kiStarten).not.toHaveBeenCalled();
  });

  it('Abruf scheitert: bleibt Eingereicht, mit Hinweis', async () => {
    const { supabase } = fake({ posts: [{ ...eigen(), ki_status: null }] });
    const abruf = vi.fn(async () => ({ statusCode: 502, body: JSON.stringify({ error: 'x', hint: 'Privates Profil' }) }));
    const ins = createInsights({ supabase, kiStarten: vi.fn(), jetzt, abruf });
    expect(await ins.abrufen({ postId: POST }, K)).toEqual({ fertig: true, bestaetigt: false, hinweis: 'Privates Profil' });
  });
});
