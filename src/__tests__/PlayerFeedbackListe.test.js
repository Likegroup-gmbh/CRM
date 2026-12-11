import { describe, it, expect, afterEach } from 'vitest';
import { VideoPlayerView } from '../core/media/player/VideoPlayerView.js';
import {
  patchPlayerKommentarListe,
  zeitkommentareDerAnsicht
} from '../core/media/player/playerFeedbackListe.js';

const kommentar = (id, text, extra = {}) => ({
  id, text, asset_id: 'a1', runde: 1, feedback_typ: 'kunde', author_name: 'Kai',
  created_at: '2026-12-11T10:00:00Z', ...extra
});

function videoSession(overrides = {}) {
  return {
    current: { type: 'video', video: { id: 'v1' }, koop: { id: 'k1', name: 'Koop' } },
    video: { version: 1, assetId: 'a1' },
    assets: [{ id: 'a1', version_number: 1, is_final: false }],
    index: 0,
    items: [{}],
    table: {
      isKundeRole: () => false,
      isFieldEditableForUser: () => true,
      videoComments: {
        v1: { kundeR1: [{ id: 'n1', text: 'mega gut', author_name: 'Jessica Wille', feedback_typ: 'kunde', runde: 1 }] }
      },
      zeitkommentare: {
        v1: [
          kommentar('z1', 'aus der Tabelle'),
          kommentar('z2', 'andere Datei', { asset_id: 'a9' }),
          kommentar('z3', 'Runde 2', { runde: 2, asset_id: null })
        ]
      }
    },
    ...overrides
  };
}

describe('Player zeigt Datei-Kommentare der offenen Fassung', () => {
  afterEach(() => { document.body.innerHTML = ''; });

  it('Kommentar an dieser Datei, nicht der an einer anderen oder einer anderen Runde', () => {
    expect(zeitkommentareDerAnsicht(videoSession()).map(c => c.id)).toEqual(['z1']);
  });

  it('Finale liest die Kommentare ihrer Quelle', () => {
    const session = videoSession({
      video: { version: 'final', assetId: 'f1' },
      assets: [
        { id: 'a1', version_number: 1, is_final: false },
        { id: 'f1', is_final: true, source_asset_id: 'a1' }
      ]
    });
    expect(zeitkommentareDerAnsicht(session).map(c => c.id)).toEqual(['z1']);
  });

  it('im Player unter der Runden-Notiz, die Notiz selbst bleibt das Feld', () => {
    const view = new VideoPlayerView({ session: videoSession() });
    document.body.innerHTML = view.renderFeedback();
    expect(document.querySelector('.media-viewer-feedback-context .ctx-label').textContent).toBe('Kunde Feedback 1');
    expect(document.body.textContent).toContain('mega gut');
    const liste = document.querySelector('[data-player-kommentare]');
    expect(liste.textContent).toContain('aus der Tabelle');
    expect(liste.textContent).toContain('Kai');
    expect(liste.textContent).not.toContain('andere Datei');
    expect(liste.textContent).not.toContain('mega gut');
  });

  it('offener Player übernimmt einen neuen Kommentar, ohne neu aufzubauen', () => {
    const session = videoSession();
    document.body.innerHTML = new VideoPlayerView({ session }).renderFeedback();
    session.table.zeitkommentare.v1.push(kommentar('z4', 'gerade geschrieben', { created_at: '2026-12-11T12:00:00Z' }));
    patchPlayerKommentarListe(session);
    expect(document.querySelector('[data-player-kommentare]').textContent).toContain('gerade geschrieben');
  });
});
