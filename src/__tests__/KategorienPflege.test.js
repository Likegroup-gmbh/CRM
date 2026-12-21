import { afterEach, describe, expect, it, vi } from 'vitest';
import { castingKategorienPflege } from '../modules/creator-auswahl/castingKategorienPflege.js';
import { creatorAuswahlService } from '../modules/creator-auswahl/CreatorAuswahlService.js';
import { pruefeStrategieKategorie, strategieKategorienPflege } from '../modules/strategie/strategieKategorienPflege.js';
import { strategieService } from '../modules/strategie/StrategieService.js';
import { parseTeilbereiche } from '../modules/creator-auswahl/castingKategorien.js';

afterEach(() => vi.restoreAllMocks());

function casting(teilbereich = 'A, B') {
  return {
    listeId: 'liste-1',
    liste: { teilbereich },
    items: [{ id: 'i1', kategorie: 'A' }, { id: 'i2', kategorie: 'B' }, { id: 'i3', kategorie: 'A' }],
    getTeilbereiche() { return parseTeilbereiche(this.liste.teilbereich); }
  };
}

describe('castingKategorienPflege', () => {
  it('benennt in der Liste und an den Einträgen um', async () => {
    vi.spyOn(creatorAuswahlService, 'updateListe').mockResolvedValue({});
    vi.spyOn(creatorAuswahlService, 'updateItemsGroup').mockResolvedValue({});
    const detail = casting();
    await castingKategorienPflege(detail).umbenennen('A', 'C');

    expect(creatorAuswahlService.updateListe).toHaveBeenCalledWith('liste-1', { teilbereich: 'C, B' });
    expect(creatorAuswahlService.updateItemsGroup).toHaveBeenCalledWith(['i1', 'i3'], { kategorie: 'C' });
    expect(detail.items.map(i => i.kategorie)).toEqual(['C', 'B', 'C']);
  });

  it('schiebt beim Löschen die Einträge nach „Ohne Kategorie“', async () => {
    vi.spyOn(creatorAuswahlService, 'updateListe').mockResolvedValue({});
    vi.spyOn(creatorAuswahlService, 'updateItemsGroup').mockResolvedValue({});
    const detail = casting('A');
    await castingKategorienPflege(detail).loeschen('A');

    expect(creatorAuswahlService.updateListe).toHaveBeenCalledWith('liste-1', { teilbereich: null });
    expect(creatorAuswahlService.updateItemsGroup).toHaveBeenCalledWith(['i1', 'i3'], { kategorie: null });
    expect(detail.liste.teilbereich).toBeNull();
  });

  it('lässt den lokalen Stand stehen, wenn das Schreiben scheitert', async () => {
    vi.spyOn(creatorAuswahlService, 'updateListe').mockRejectedValue(new Error('weg'));
    const detail = casting();
    await expect(castingKategorienPflege(detail).anlegen('C')).rejects.toThrow('weg');
    expect(detail.liste.teilbereich).toBe('A, B');
  });

  it('sperrt reservierte Namen', () => {
    expect(castingKategorienPflege(casting()).pruefe('Ohne Kategorie')).toContain('reserviert');
  });
});

describe('strategieKategorienPflege', () => {
  it('prüft leer, Komma und doppelt ohne Groß-/Kleinschreibung', () => {
    expect(pruefeStrategieKategorie('', [])).toBe('Bitte Kategorie-Name eingeben');
    expect(pruefeStrategieKategorie('a,b', [])).toContain('Kommas');
    expect(pruefeStrategieKategorie('reels', ['Reels'])).toBe('Diese Kategorie existiert bereits');
    expect(pruefeStrategieKategorie('reels', ['Reels'], { ausser: 'Reels' })).toBeNull();
    expect(pruefeStrategieKategorie('ohne kategorie', [])).toContain('reserviert');
  });

  it('setzt beim Umbenennen den Teilbereich der Videos', async () => {
    vi.spyOn(strategieService, 'updateStrategie').mockResolvedValue({});
    vi.spyOn(strategieService, 'updateStrategieItem').mockResolvedValue({});
    const detail = {
      strategieId: 's1',
      strategie: { teilbereich: 'A, B' },
      items: [{ id: 'v1', teilbereich: 'A' }, { id: 'v2', teilbereich: 'B' }],
      getTeilbereicheFromStrategie() { return this.strategie.teilbereich.split(', '); }
    };
    await strategieKategorienPflege(detail).umbenennen('A', 'C');

    expect(strategieService.updateStrategie).toHaveBeenCalledWith('s1', { teilbereich: 'C, B' });
    expect(strategieService.updateStrategieItem).toHaveBeenCalledWith('v1', { teilbereich: 'C' });
    expect(strategieService.updateStrategieItem).toHaveBeenCalledTimes(1);
    expect(detail.items[0].teilbereich).toBe('C');
  });
});
