import { describe, it, expect } from 'vitest';
import { koopsMitUpload, videoHatUpload, pruefeKoopUpload, uploadSperrtRechnung, RECHNUNG_ERFORDERT_VIDEO_UPLOAD } from '../core/budget/koopVideoUpload.js';
import { ladeAbrechenbarkeit } from '../core/budget/koopAbrechenbarkeitLaden.js';
import { createFakeSupabase } from './fixtures/fakeSupabase.js';

// Was als hochgeladenes Video zaehlt: Datei in kooperation_video_asset oder
// altes asset_url. Ein externer Link (link_content) ist kein Upload.
// Die Rechnungssperre ist bis zum Creator-Upload aus (Marc, 02.12.2026).
describe('Video-Upload als Voraussetzung der Rechnung', () => {
  const video = (over = {}) => ({
    id: 'v1',
    kooperation_id: 'k1',
    einkaufspreis_netto: null,
    asset_url: null,
    link_content: null,
    kooperation_video_asset: [],
    ...over,
  });

  it('Video ohne Datei zaehlt nicht, auch nicht mit externem Link', () => {
    expect(videoHatUpload(video())).toBe(false);
    expect(videoHatUpload(video({ link_content: 'https://instagram.com/p/x' }))).toBe(false);
    expect(videoHatUpload(video({ asset_url: '   ' }))).toBe(false);
    expect(videoHatUpload(null)).toBe(false);
  });

  it('Datei in der Ablage oder altes asset_url zaehlt', () => {
    expect(videoHatUpload(video({ kooperation_video_asset: [{ id: 'a1' }] }))).toBe(true);
    expect(videoHatUpload(video({ asset_url: 'https://cdn.test/v1.mp4' }))).toBe(true);
  });

  it('sammelt Kooperationen mit mindestens einem hochgeladenen Video', () => {
    const ids = koopsMitUpload([
      video({ id: 'v1', kooperation_id: 'k1' }),
      video({ id: 'v2', kooperation_id: 'k1', kooperation_video_asset: [{ id: 'a1' }] }),
      video({ id: 'v3', kooperation_id: 'k2' }),
      video({ id: 'v4', kooperation_id: 'k3', asset_url: 'https://cdn.test/v4.mp4' }),
      video({ id: 'v5', kooperation_id: null, kooperation_video_asset: [{ id: 'a2' }] }),
    ]);
    expect([...ids].sort()).toEqual(['k1', 'k3']);
  });

  it('sperrt die Rechnung nicht, solange der Schalter aus ist', async () => {
    expect(RECHNUNG_ERFORDERT_VIDEO_UPLOAD).toBe(false);
    const mitUpload = koopsMitUpload([
      video({ kooperation_video_asset: [{ id: 'a1' }] }),
    ]);
    expect(uploadSperrtRechnung(mitUpload, 'k2')).toBe(false);
    expect(uploadSperrtRechnung(mitUpload, 'k1')).toBe(false);

    const supabase = createFakeSupabase({
      tabellen: {
        kooperation_videos: [
          video({ id: 'v1', kooperation_id: 'k1', kooperation_video_asset: [{ id: 'a1' }] }),
          video({ id: 'v2', kooperation_id: 'k2' }),
        ],
      },
    });
    expect(await pruefeKoopUpload(supabase, 'k2')).toEqual({ ok: true, message: null });
    expect(await pruefeKoopUpload(supabase, 'k-ohne-videos')).toEqual({ ok: true, message: null });
    expect(await pruefeKoopUpload(supabase, null)).toEqual({ ok: true, message: null });

    const kaputt = {
      from: () => ({
        select: () => ({ eq: () => Promise.resolve({ data: null, error: { message: 'down' } }) }),
      }),
    };
    expect(await pruefeKoopUpload(kaputt, 'k1')).toEqual({ ok: true, message: null });
  });

  it('ladeAbrechenbarkeit liefert den Upload-Stand mit', async () => {
    const supabase = createFakeSupabase({
      tabellen: {
        rechnung: [],
        kooperation_videos: [
          video({ id: 'v1', kooperation_id: 'k1', kooperation_video_asset: [{ id: 'a1' }] }),
          video({ id: 'v2', kooperation_id: 'k2' }),
        ],
      },
    });
    const { mitUpload } = await ladeAbrechenbarkeit(supabase, [{ id: 'k1' }, { id: 'k2' }]);
    expect(mitUpload.has('k1')).toBe(true);
    expect(mitUpload.has('k2')).toBe(false);

    const leer = await ladeAbrechenbarkeit(supabase, []);
    expect(leer.mitUpload.size).toBe(0);
  });
});
