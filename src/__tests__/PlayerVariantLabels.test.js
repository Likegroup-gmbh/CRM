import { describe, it, expect, vi } from 'vitest';

vi.mock('../core/media/mediaSrc.js', () => ({ resolveStreamUrl: vi.fn(), prefetchStreamUrl: vi.fn() }));

import { variantLabels } from '../core/media/player/mediaIdentity.js';
import { VideoPlayerView } from '../core/media/player/VideoPlayerView.js';
import { VideoAssetLoader } from '../core/media/player/VideoAssetLoader.js';

describe('Player – Varianten-Select durchnummeriert', () => {
  it('drei Dateien ohne Namen heißen Variante 1, 2, 3', () => {
    expect(variantLabels([{}, { variant_name: null }, { variant_name: '  ' }]))
      .toEqual(['Variante 1', 'Variante 2', 'Variante 3']);
  });

  it('benannte behalten ihren Namen, namenlose bekommen ihre Position', () => {
    expect(variantLabels([{ variant_name: 'Haupt' }, {}, { variant_name: 'VO Berlin' }]))
      .toEqual(['Haupt', 'Variante 2', 'VO Berlin']);
  });

  it('doppelte Namen bekommen ein Zählsuffix, einzelne bleiben', () => {
    expect(variantLabels([{ variant_name: '9:16' }, { variant_name: '4:5' }, { variant_name: '9:16' }]))
      .toEqual(['9:16 (1)', '4:5', '9:16 (2)']);
  });

  it('renderVariantSelect zeigt die Nummern, die Werte bleiben die Asset-IDs', () => {
    const assets = [
      { id: 'a1', version_number: 1, created_at: '2026-12-01' },
      { id: 'a2', version_number: 1, created_at: '2026-12-02' },
      { id: 'a3', version_number: 1, created_at: '2026-12-03' },
      { id: 'f1', version_number: 1, is_final: true, variant_name: '9:16' },
    ];
    const host = { session: { assets, video: { version: 1, assetId: 'a2' } }, assetLoader: new VideoAssetLoader() };
    document.body.innerHTML = new VideoPlayerView(host).renderVariantSelect();

    const options = [...document.querySelectorAll('.player-variant-select option')];
    expect(options.map(o => o.value)).toEqual(['a1', 'a2', 'a3']);
    expect(options.map(o => o.textContent)).toEqual(['Variante 1', 'Variante 2', 'Variante 3']);
    expect(options.find(o => o.selected)?.value).toBe('a2');
  });
});
