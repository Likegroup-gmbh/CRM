import { describe, it, expect, vi } from 'vitest';
import { nachholen } from '../modules/kampagne/videoTableNachholen.js';

function makeHandler({ koops = ['koop1', 'koop2'], videos = ['v1'] } = {}) {
  return {
    table: { kampagneId: 'k1', kooperationen: koops.map(id => ({ id })) },
    _onRealtimeChange: vi.fn(),
    handleKooperationDeletedById: vi.fn(),
    _knowsVideo: vi.fn(id => videos.includes(id))
  };
}

function leer(extra = {}) {
  return {
    kooperation_ids: ['koop1', 'koop2'],
    kooperationen: [],
    kooperation_videos: [],
    kooperation_video_comment: [],
    kooperation_video_zeitkommentar: [],
    kooperation_still_comment: [],
    custom_column_values: [],
    kooperation_medien_stand: [],
    ...extra
  };
}

const aufrufe = (handler, tabelle) => handler._onRealtimeChange.mock.calls
  .filter(([t]) => t === tabelle)
  .map(([, payload]) => payload);

describe('videoTableNachholen', () => {
  it('entfernt lokale Kooperationen, die serverseitig fehlen', () => {
    const handler = makeHandler();
    nachholen(handler, leer({ kooperation_ids: ['koop1'] }));

    expect(handler.handleKooperationDeletedById).toHaveBeenCalledTimes(1);
    expect(handler.handleKooperationDeletedById).toHaveBeenCalledWith('koop2', 'nachholen');
  });

  it('bekannte Kooperationen als UPDATE, unbekannte als INSERT', () => {
    const handler = makeHandler();
    const bekannt = { id: 'koop1', kampagne_id: 'k1' };
    const neu = { id: 'koop9', kampagne_id: 'k1' };
    nachholen(handler, leer({ kooperation_ids: ['koop1', 'koop2', 'koop9'], kooperationen: [bekannt, neu] }));

    expect(aufrufe(handler, 'kooperationen')).toEqual([
      { eventType: 'UPDATE', new: bekannt, old: {} },
      { eventType: 'INSERT', new: neu, old: {} }
    ]);
  });

  it('bekannte Videos als UPDATE, unbekannte als INSERT', () => {
    const handler = makeHandler();
    nachholen(handler, leer({
      kooperation_videos: [{ id: 'v1', kooperation_id: 'koop1' }, { id: 'v2', kooperation_id: 'koop1' }]
    }));

    expect(aufrufe(handler, 'kooperation_videos').map(p => `${p.new.id}:${p.eventType}`)).toEqual(['v1:UPDATE', 'v2:INSERT']);
  });

  it('Kommentare: ein Aufruf je Video mit dem neuesten Kommentar', () => {
    const handler = makeHandler();
    nachholen(handler, leer({
      kooperation_video_comment: [
        { id: 'c1', video_id: 'v1', updated_at: '2026-12-09T10:00:00Z' },
        { id: 'c2', video_id: 'v1', updated_at: '2026-12-09T10:05:00Z' },
        { id: 'c3', video_id: 'v2', updated_at: null, created_at: '2026-12-09T09:00:00Z' },
        { id: 'c4', video_id: 'v1', updated_at: '2026-12-09T10:01:00Z' }
      ]
    }));

    expect(aufrufe(handler, 'kooperation_video_comment').map(p => p.new.id)).toEqual(['c2', 'c3']);
  });

  it('Zeitkommentare, Bild-Feedback, eigene Spalten und Medien-Stand gehen einzeln an die Handler', () => {
    const handler = makeHandler();
    nachholen(handler, leer({
      kooperation_video_zeitkommentar: [{ id: 'z1', video_id: 'v1', deleted_at: '2026-12-09T10:00:00Z' }],
      kooperation_still_comment: [{ id: 's1', video_id: 'v1' }],
      custom_column_values: [{ custom_column_id: 'cc1', entity_id: 'koop1', value: 'x' }],
      kooperation_medien_stand: [{ kooperation_id: 'koop1' }, { kooperation_id: 'koop2' }]
    }));

    expect(aufrufe(handler, 'kooperation_video_zeitkommentar')).toEqual([
      { eventType: 'UPDATE', new: { id: 'z1', video_id: 'v1', deleted_at: '2026-12-09T10:00:00Z' }, old: {} }
    ]);
    expect(aufrufe(handler, 'kooperation_still_comment')).toHaveLength(1);
    expect(aufrufe(handler, 'custom_column_values')[0].new.value).toBe('x');
    expect(aufrufe(handler, 'kooperation_medien_stand').map(p => p.new.kooperation_id)).toEqual(['koop1', 'koop2']);
  });

  it('macht nach destroy nichts mehr', () => {
    const handler = makeHandler();
    handler._destroyed = true;
    nachholen(handler, leer({ kooperation_ids: [] }));

    expect(handler.handleKooperationDeletedById).not.toHaveBeenCalled();
    expect(handler._onRealtimeChange).not.toHaveBeenCalled();
  });
});
