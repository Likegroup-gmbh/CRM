import { describe, it, expect } from 'vitest';
import { CONTENT_FORMATE, normalisiereContentFormat, istStoryStueck } from '../modules/kooperation/contentFormatOptions.js';
import { istLeeresStueck, letztesLeeresStueck } from '../modules/kooperation/kooperationAnzahl.js';
import { sammleStepperVideos, gleicheFormate } from '../core/form/logic/formVideoStepperDaten.js';
import { addVideoRow } from '../core/form/logic/events/VideosFields.js';
import { aktuelleFassung, kommentareZurFassung, feedbackStatus, notizenZurFassung } from '../modules/kampagne/videoTableUploadFeedbackZelle.js';
import { altesFormat } from '../modules/kampagne/videoTableFormatZellen.js';

describe('Content-Format', () => {
  it('hat genau die neun Formate', () => {
    expect(CONTENT_FORMATE).toEqual([
      'Instagram Reel', 'Instagram Story', 'TikTok', 'YouTube Long', 'YouTube Short',
      'Influencer', 'UGC', 'IGC', 'Partnership Ad'
    ]);
  });

  it('normalisiert: nur bekannte Werte, Listenreihenfolge, keine Doppelten', () => {
    expect(normalisiereContentFormat(['UGC', 'Paid', 'TikTok', 'UGC'])).toEqual(['TikTok', 'UGC']);
    expect(normalisiereContentFormat(null)).toEqual([]);
    expect(gleicheFormate(['UGC', 'TikTok'], ['TikTok', 'UGC', 'UGC'])).toBe(true);
    expect(gleicheFormate(['UGC'], [])).toBe(false);
  });

  it('erkennt Story-Stücke', () => {
    expect(istStoryStueck({ content_format: ['Instagram Story'] })).toBe(true);
    expect(istStoryStueck({ content_format: ['Instagram Reel'] })).toBe(false);
    expect(istStoryStueck({ content_art: 'Story' })).toBe(false);
  });

  it('zeigt den Altwert nur, solange kein neues Format gesetzt ist', () => {
    expect(altesFormat({ content_art: 'Paid', content_format: [] })).toBe('Paid');
    expect(altesFormat({ content_art: 'Paid', content_format: ['UGC'] })).toBe('');
  });
});

describe('Anzahl gebuchter Videos', () => {
  it('leer heißt: keine Idee, kein Skript, kein Name, keine Datei, nicht freigegeben', () => {
    expect(istLeeresStueck({ id: 'v1' })).toBe(true);
    for (const feld of [
      { freigabe: true }, { strategie_item_id: 'i' }, { skript_id: 's' }, { video_name: 'Hook' },
      { asset_url: 'x' }, { folder_url: 'x' }, { currentAsset: { id: 'a' } }, { finalAssets: [{ id: 'f' }] }
    ]) {
      expect(istLeeresStueck({ id: 'v1', ...feld }), JSON.stringify(feld)).toBe(false);
    }
    expect(istLeeresStueck({ id: 'v1', video_name: '   ' })).toBe(true);
  });

  it('Minus nimmt das leere Stück mit der höchsten Position', () => {
    const videos = [
      { id: 'a', position: 1 },
      { id: 'b', position: 3, video_name: 'belegt' },
      { id: 'c', position: 2 }
    ];
    expect(letztesLeeresStueck(videos).id).toBe('c');
    expect(letztesLeeresStueck([{ id: 'x', position: 1, skript_id: 's' }])).toBeNull();
  });
});

describe('Kooperationsformular: Content-Format je Video', () => {
  it('liest angehakte Formate und lässt das Altfeld stehen', () => {
    document.body.innerHTML = '<form><div class="videos-list"></div></form>';
    const form = document.querySelector('form');
    const list = form.querySelector('.videos-list');
    addVideoRow(list, [], { id: 'uuid-1', content_art: 'Paid', content_format: ['UGC'], verkaufspreis_netto: 300 }, []);
    form.querySelector('input[name="video_content_format_uuid-1"][value="TikTok"]').checked = true;

    const [zeile] = sammleStepperVideos('koop-1', form);
    expect(zeile).toMatchObject({
      id: 'uuid-1',
      kooperation_id: 'koop-1',
      content_art: 'Paid',
      content_format: ['TikTok', 'UGC'],
      verkaufspreis_netto: 300,
      position: 1
    });
  });

  it('zeigt den Altwert als Hinweis, solange kein Format gewählt ist', () => {
    const list = document.createElement('div');
    addVideoRow(list, [], { id: 'uuid-2', content_art: 'Paid' }, []);
    expect(list.querySelector('.video-content-format-alt').textContent).toContain('Paid');
    expect(list.querySelectorAll('.video-content-format-input')).toHaveLength(CONTENT_FORMATE.length);
  });
});

describe('Upload & Feedback', () => {
  const kommentare = [
    { id: 'k1', asset_id: 'a1', runde: 1, feedback_typ: 'kunde' },
    { id: 'k2', asset_id: 'a2', runde: 2, feedback_typ: 'cj' },
    { id: 'k3', asset_id: null, runde: 2, feedback_typ: 'kunde' }
  ];

  it('Fassung ist die aktuelle Datei, Finale zählen nicht', () => {
    expect(aktuelleFassung({ currentAsset: { id: 'a2', version_number: 2 } })).toEqual({ assetId: 'a2', runde: 2 });
    expect(aktuelleFassung({ currentAsset: { id: 'f1', is_final: true } })).toBeNull();
    expect(aktuelleFassung({})).toBeNull();
  });

  it('Kommentare zur Fassung: per asset_id oder Altkommentar derselben Runde', () => {
    const fassung = { assetId: 'a2', runde: 2 };
    expect(kommentareZurFassung(kommentare, fassung).map(c => c.id)).toEqual(['k2', 'k3']);
    expect(kommentareZurFassung(kommentare, null)).toHaveLength(3);
  });

  it('Runden-Notizen nur der aktuellen Fassung, geleert und ohne Text fallen weg', () => {
    const comments = {
      kundeR1: [{ id: 'n1', text: 'runde 1', feedback_typ: 'kunde' }, { id: 'leer', text: '  ' }],
      cjR1: [{ id: 'n2', text: 'intern', feedback_typ: 'cj', deleted_at: '2026-12-01' }],
      kundeR2: [{ id: 'n3', text: 'runde 2', feedback_typ: 'kunde' }]
    };
    expect(notizenZurFassung(comments, { assetId: 'a1', runde: 1 }).map(c => c.text)).toEqual(['runde 1']);
    expect(notizenZurFassung(comments, null)).toEqual([]);
  });

  it('Status: freigegeben, keine Fassung, Kunden-Feedback, wartet', () => {
    const fassung = { assetId: 'a2', runde: 2 };
    expect(feedbackStatus({ freigabe: true }, fassung, []).key).toBe('freigegeben');
    expect(feedbackStatus({}, null, []).key).toBe('ausstehend');
    expect(feedbackStatus({}, fassung, kommentare.slice(1)).label).toBe('1 Kunden-Feedback');
    expect(feedbackStatus({}, fassung, [kommentare[1]]).key).toBe('wartet');
  });
});
