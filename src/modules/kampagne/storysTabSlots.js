// storysTabSlots.js
// Story-Slots im Storys-Tab des Upload-Drawers: laden, einzelne Datei löschen, leeren Slot löschen.
// Mixin über installStorysTabSlots(proto).

import { ablageDateiLoeschen } from '../../core/ablage/ablageApi.js';
import { istSharePoint, mitAblage } from '../../core/ablage/ablageLink.js';
import { updateCurrentFlagsForSlot } from '../../core/uploadJobs/runStorysUploadJob.js';

// Alle Ablage-Spalten, damit "Als final" die Quelle vollständig an den Verweis weitergeben kann
const ASSET_SPALTEN = 'id, story_id, video_id, file_url, file_path, file_name, file_size, titel, version_number, is_current, is_final, variant_name, source_asset_id, created_at';

async function zeileLoeschen(asset) {
  // SharePoint: Zeile direkt nach ihrer Datei löschen. Quelle und Finale teilen die Datei,
  // der Server löscht sie erst, wenn keine andere Zeile mehr auf sie zeigt.
  if (istSharePoint(asset)) await ablageDateiLoeschen('story', asset.id);
  const { error } = await window.supabase.from('kooperation_story_asset').delete().eq('id', asset.id);
  if (error) throw error;
}

export function installStorysTabSlots(proto) {
  proto._loadStorySlots = async function () {
    if (!this.drawer.videoId) return [];
    try {
      const { data: slots, error } = await window.supabase
        .from('kooperation_story')
        .select('id, video_id, slot_index, slot_name, created_at')
        .eq('video_id', this.drawer.videoId)
        .order('slot_index', { ascending: true });
      if (error) return [];

      const slotIds = (slots || []).map(s => s.id);
      let assets = [];
      if (slotIds.length > 0) {
        const { data: assetData } = await window.supabase
          .from('kooperation_story_asset')
          .select(mitAblage(ASSET_SPALTEN))
          .in('story_id', slotIds);
        assets = assetData || [];
      }

      const assetsBySlot = {};
      for (const a of assets) {
        if (!assetsBySlot[a.story_id]) assetsBySlot[a.story_id] = [];
        assetsBySlot[a.story_id].push(a);
      }

      return (slots || []).map(slot => {
        const slotAssets = assetsBySlot[slot.id] || [];
        const loopAssets = slotAssets.filter(a => !a.is_final);
        const currentAsset = loopAssets.find(a => a.is_current) || loopAssets[0] || null;
        const existingVersions = [...new Set(loopAssets.map(a => a.version_number))].sort((a, b) => a - b);
        return { ...slot, assets: slotAssets, currentAsset, currentVersion: currentAsset?.version_number || 0, existingVersions };
      });
    } catch (err) {
      console.error('[StorysTabHandler] _loadStorySlots:', err);
      return [];
    }
  };

  proto._loadExistingStorys = async function () {
    this._storySlots = await this._loadStorySlots();
    this._initialized = true;
    this._rendern();
  };

  /** Eine Datei löschen; war es die letzte des Slots, verschwindet der Slot mit. */
  proto._deleteAsset = async function (assetId) {
    const slot = this._storySlots.find(s => s.assets.some(a => a.id === assetId));
    const asset = slot?.assets.find(a => a.id === assetId);
    if (!asset) return;
    const zeile = this._pane()?.querySelector(`[data-key="story:${assetId}"]`);
    zeile?.classList.add('is-loeschen');
    try {
      await zeileLoeschen(asset);
      if (slot.assets.length === 1) {
        await this._deleteSlot(slot.id);
        return;
      }
      if (!asset.is_final) await updateCurrentFlagsForSlot(slot.id);
      await this._loadExistingStorys();
    } catch (err) {
      console.error('Story löschen fehlgeschlagen:', err);
      zeile?.classList.remove('is-loeschen');
      this.showError(err.message || 'Löschen fehlgeschlagen');
    }
  };

  proto._deleteSlot = async function (slotId) {
    try {
      const slot = this._storySlots.find(s => s.id === slotId);
      for (const asset of (slot?.assets || []).filter(istSharePoint)) await zeileLoeschen(asset);

      // Slot weg, restliche Zeilen (Altbestand) per CASCADE
      await window.supabase
        .from('kooperation_story')
        .delete()
        .eq('id', slotId);

      const { count } = await window.supabase
        .from('kooperation_story')
        .select('id', { count: 'exact', head: true })
        .eq('video_id', this.drawer.videoId);

      if ((count ?? 0) === 0) {
        await window.supabase
          .from('kooperation_videos')
          .update({ story_folder_url: null })
          .eq('id', this.drawer.videoId);
        this.drawer.onStorysCleared?.();
      }
      await this._loadExistingStorys();
    } catch (err) {
      console.error('Story-Slot löschen fehlgeschlagen:', err);
      this.showError(err.message || 'Löschen fehlgeschlagen');
    }
  };
}
