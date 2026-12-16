import {
  getVideoFeedbackSlotByField,
  replaceVideoFeedbackBucket
} from '../../core/VideoFeedbackBuckets.js';
import { saveVideoFeedbackSlot } from '../../core/videoFeedback/VideoFeedbackRepository.js';
import { saveStillFeedbackSlot } from '../../core/videoFeedback/StillFeedbackRepository.js';
import { CustomColumnFieldHandler } from './columns/CustomColumnFieldHandler.js';
import { formatCompactNumber, formatExactNumber, parseCompactNumber } from '../../core/format/compactNumber.js';
import { assertVerkaufspreisDelta } from '../produktion/produktionsbudget.js';
import { skripteService } from '../skripte/SkripteService.js';
import { patchWorkflowItem } from './KampagneDetailWorkflow.js';
import { skriptStatusFuerCheckbox, syncSkriptFreigabeLocal } from './skriptFreigabeSync.js';
import { hasUnsavedTextEdit, rememberTextBaseline, shouldPersistTextField } from '../../core/table/textFieldBaseline.js';
import { parseCurrencyInput } from '../../core/utils/parseCurrency.js';
import { formatEuroEingabe } from './videoTableKostenZellen.js';
import { patchUploadFeedbackZellen } from './videoTableUploadFeedbackZelle.js';

/**
 * Overlay einer kompakt formatierten Zahlenzelle nachziehen. Der Input haelt
 * den Rohwert, das Overlay die Kurzform - guenstiger als ein Re-Render.
 */
function refreshCompactDisplay(input, value) {
  input.value = value ?? '';
  const display = input.parentElement?.querySelector('[data-number-display]');
  if (!display) return;
  display.textContent = formatCompactNumber(value) || '—';
  display.title = formatExactNumber(value);
}

export class VideoTableFieldHandler {
  constructor(table) {
    this.table = table;
  }

  _getStore() {
    return this.table.store || null;
  }

  /**
   * Checkbox „Skript freigegeben“ und skripte.status meinen dieselbe Freigabe:
   * Anhaken gibt das verknüpfte Skript frei, Abhaken nimmt eine bestehende
   * Freigabe zurück (Status 'final'). Alle Videos desselben Skripts ziehen mit.
   */
  async _syncSkriptStatusZurCheckbox(videoId, freigegeben) {
    const t = this.table;
    const store = this._getStore();
    let video = null;
    for (const koopId of Object.keys(t.videos || {})) {
      video = t.videos[koopId].find((v) => v.id === videoId);
      if (video) break;
    }
    const skriptId = video?.skript_id || video?.skript?.id || null;
    if (!skriptId) {
      window.toastSystem?.show('Kein Skript verknüpft – Haken gilt nur für dieses Video', 'info');
      return;
    }

    let aktuellerStatus = video?.skript?.status;
    if (!aktuellerStatus) {
      const skript = await skripteService.loadSkript(skriptId);
      aktuellerStatus = skript?.status || null;
    }

    const status = skriptStatusFuerCheckbox(freigegeben, aktuellerStatus);
    if (status && status !== aktuellerStatus) {
      await skripteService.updateSkript(skriptId, { status });
    }
    await skripteService.setVideosSkriptFreigegeben(skriptId, freigegeben);
    syncSkriptFreigabeLocal(
      t._detail,
      skriptId,
      { freigegeben, status: status || aktuellerStatus },
      patchWorkflowItem
    );
  }

  rememberVideoName(videoId, value) {
    const t = this.table;
    if (!t._videoNameEdits) t._videoNameEdits = new Map();
    t._videoNameEdits.set(videoId, { value: value ?? '', at: Date.now() });
  }

  rememberCaption(videoId, value) {
    const t = this.table;
    if (!t._captionEdits) t._captionEdits = new Map();
    t._captionEdits.set(videoId, { value: value ?? '', at: Date.now() });
  }

  _storedVideoField(videoId, fieldName) {
    for (const list of Object.values(this.table.videos || {})) {
      const video = list?.find(v => v.id === videoId);
      if (video) return video[fieldName] ?? '';
    }
    return undefined;
  }

  // Namen, die noch im Input stehen und nicht im Store, vor einem Re-Render
  // speichern. Sonst zeigt die Liste nach dem Upload wieder ein leeres Feld.
  async flushVideoNameEdits() {
    await this._flushDomFields(
      'input[data-entity="video"][data-field="video_name"]',
      'video_name'
    );
  }

  // Caption speichert nur beim Verlassen des Feldes. Ein Neuzeichnen ersetzt
  // die Textarea vorher mit dem Store-Wert und der getippte Text ist weg.
  async flushCaptionEdits() {
    await this._flushDomFields(
      'textarea[data-entity="video"][data-field="caption"]',
      'caption'
    );
  }

  // Jede angefangene Textzelle, nicht nur Name und Caption. Sonst zeigt ein
  // Neuzeichnen (Upload, Filter, Spalten) wieder den alten Store-Wert.
  async flushEditedTextFields() {
    const root = this.table.containerId
      ? document.getElementById(this.table.containerId)
      : document;
    if (!root) return;

    const fields = root.querySelectorAll(
      'textarea[data-field], input[data-field], textarea[data-custom-column-id], input[data-custom-column-id]'
    );
    for (const field of fields) {
      if (getVideoFeedbackSlotByField(field.getAttribute('data-field'))) continue;
      if (!hasUnsavedTextEdit(field)) continue;
      await this.handleFieldUpdate(field);
      rememberTextBaseline(field);
    }
  }

  async _flushDomFields(selector, fieldName) {
    const root = this.table.containerId
      ? document.getElementById(this.table.containerId)
      : document;
    if (!root) return;

    const fields = root.querySelectorAll(selector);
    for (const field of fields) {
      const id = field.getAttribute('data-id');
      const current = this._storedVideoField(id, fieldName);
      if (current === undefined) continue;
      if (current === field.value) continue;
      // Nur eine echte Änderung seit dem Fokus sichern. Eine leer gezeichnete
      // Zelle ohne Fokus darf die gespeicherte Caption oder den Namen nicht löschen.
      if (!shouldPersistTextField(field)) continue;
      await this.handleFieldUpdate(field);
    }
  }

  async handleFieldUpdate(field) {
    // Custom Column Felder an den spezialisierten Handler delegieren
    if (CustomColumnFieldHandler.isCustomColumnField(field)) {
      try {
        await CustomColumnFieldHandler.handleUpdate(field, this._getStore());
        field.classList.add('save-success');
        setTimeout(() => field.classList.remove('save-success'), 1000);
        return true;
      } catch (error) {
        console.error('❌ Custom Column Update fehlgeschlagen:', error);
        field.classList.add('save-error');
        setTimeout(() => field.classList.remove('save-error'), 2000);
        return false;
      }
    }

    const t = this.table;
    const store = this._getStore();
    const entity = field.getAttribute('data-entity');
    const id = field.getAttribute('data-id');
    const fieldName = field.getAttribute('data-field');
    const kooperationId = field.getAttribute('data-kooperation-id');
    
    let value;
    if (field.classList?.contains('custom-date-picker__input')) {
      const { CustomDatePicker } = await import('../../core/components/CustomDatePicker.js');
      value = CustomDatePicker.getValue(field) || null;
    } else if (field.type === 'checkbox') {
      value = field.checked;
    } else if (field.dataset?.valueType === 'euro') {
      value = parseCurrencyInput(field.value) ?? 0;
    } else if (field.dataset?.valueType === 'compact-integer') {
      // Versteht "21569", "21.569" und "21,6K"; leer wird null, sonst lehnt
      // Postgres den Leerstring fuer die integer-Spalte ab.
      value = parseCompactNumber(field.value);
    } else {
      value = field.value;
    }

    console.log(`💾 Update ${entity}.${fieldName}:`, { id, value });

    try {
      if (entity === 'versand') {
        const videoId = field.getAttribute('data-video-id');
        
        if (id === 'new') {
          const { data, error } = await window.supabase
            .from('kooperation_versand')
            .insert({
              kooperation_id: kooperationId,
              video_id: videoId,
              [fieldName]: value
            })
            .select('id')
            .single();

          if (error) throw error;
          
          const versandFields = document.querySelectorAll(
            `[data-entity="versand"][data-video-id="${videoId}"][data-id="new"]`
          );
          versandFields.forEach(f => f.setAttribute('data-id', data.id));
          
          const versandEntry = { id: data.id, [fieldName]: value };
          if (store) {
            store.versandInfos[videoId] = versandEntry;
          } else {
            t.versandInfos[videoId] = versandEntry;
          }
          
          console.log('✅ Versand-Info erstellt:', data.id);
        } else {
          const { error } = await window.supabase
            .from('kooperation_versand')
            .update({ [fieldName]: value })
            .eq('id', id);

          if (error) throw error;

          const videoId = field.getAttribute('data-video-id');
          const existing = store ? store.versandInfos[videoId] : t.versandInfos[videoId];
          if (existing) existing[fieldName] = value;

          console.log('✅ Versand-Info aktualisiert');
        }
      } 
      else if ((entity === 'video' || entity === 'still') && getVideoFeedbackSlotByField(fieldName)) {
        const slot = getVideoFeedbackSlotByField(fieldName);
        const videoId = id;
        const isStill = entity === 'still';
        const commentsSource = isStill
          ? (store ? store.stillComments : t.stillComments)
          : (store ? store.videoComments : t.videoComments);

        const { row } = isStill
          ? await saveStillFeedbackSlot({
              videoId,
              slot,
              text: value,
              user: window.currentUser
            })
          : await saveVideoFeedbackSlot({
              videoId,
              slot,
              text: value,
              user: window.currentUser
            });

        const nextComments = replaceVideoFeedbackBucket(commentsSource?.[videoId], slot.bucket, row ? [row] : []);
        if (isStill) {
          if (store) store.updateStillComments(videoId, nextComments);
          else t.stillComments[videoId] = nextComments;
        } else if (store) {
          store.updateVideoComments(videoId, nextComments);
        } else {
          t.videoComments[videoId] = nextComments;
        }
        if (!isStill) patchUploadFeedbackZellen(document, t);

        console.log(`✅ ${isStill ? 'Still-' : ''}${slot.label} ${row ? 'gespeichert (Upsert)' : 'geleert (Soft-Delete)'}`);
      } 
      else {
        if (entity === 'kooperation' && fieldName === 'vertrag_unterschrieben') {
          console.warn('⚠️ Manuelle Änderung von vertrag_unterschrieben blockiert (system-managed)');
          return true;
        }

        if (entity === 'kooperation' && fieldName === 'status_id') {
          const statusId = value || null;
          const statusOptions = store?.statusOptions || t.statusOptions || [];
          const statusName = statusOptions.find(s => s.id === statusId)?.name || '';

          const { error } = await window.supabase
            .from('kooperationen')
            .update({ status_id: statusId, status: statusName, updated_at: new Date().toISOString() })
            .eq('id', id);

          if (error) throw error;

          if (store) {
            store.updateKooperation(id, {
              status_id: statusId,
              status_name: statusName,
              status_ref: statusId ? { id: statusId, name: statusName } : null
            });
          }

          window.dispatchEvent(new CustomEvent('kooperationStatusChanged', {
            detail: { kooperationId: id, statusId, statusName }
          }));
          window.dispatchEvent(new CustomEvent('kooperationen-updated', {
            detail: { kampagneId: t.kampagneId, koopId: id, newStatusId: statusId }
          }));

          console.log(`✅ Kooperation Status aktualisiert: ${statusName}`);
        } else {
          const tableName = entity === 'kooperation' ? 'kooperationen' : 'kooperation_videos';

          if (entity === 'video' && fieldName === 'verkaufspreis_netto') {
            const { data: video, error: videoError } = await window.supabase
              .from('kooperation_videos')
              .select('verkaufspreis_netto, kooperation_id')
              .eq('id', id)
              .maybeSingle();
            if (videoError) throw videoError;
            const { data: koop, error: koopError } = await window.supabase
              .from('kooperationen')
              .select('produktion_id')
              .eq('id', video?.kooperation_id || kooperationId)
              .maybeSingle();
            if (koopError) throw koopError;
            const alt = parseFloat(video?.verkaufspreis_netto) || 0;
            const neu = parseFloat(value) || 0;
            await assertVerkaufspreisDelta(window.supabase, koop?.produktion_id, neu - alt);
          }

          const { error } = await window.supabase
            .from(tableName)
            .update({ [fieldName]: value })
            .eq('id', id);

          if (error) throw error;

          if (store) {
            if (entity === 'video') {
              store.updateVideo(id, { [fieldName]: value });
            } else if (entity === 'kooperation') {
              store.updateKooperation(id, { [fieldName]: value });
            }
          }

          if (entity === 'video' && fieldName === 'video_name') {
            this.rememberVideoName(id, value);
          }
          if (entity === 'video' && fieldName === 'caption') {
            this.rememberCaption(id, value);
          }

          console.log(`✅ ${entity} aktualisiert`);

          if (entity === 'video' && fieldName === 'skript_freigegeben') {
            await this._syncSkriptStatusZurCheckbox(id, value);
          }
        }
      }

      t._lastUpdateBy = window.currentUser?.id;
      t._lastUpdateTime = Date.now();

      field.classList.add('save-success');
      setTimeout(() => field.classList.remove('save-success'), 1000);

      if (field.dataset?.valueType === 'compact-integer') {
        refreshCompactDisplay(field, value);
      }
      if (field.dataset?.valueType === 'euro') field.value = formatEuroEingabe(value);

      if (field.classList?.contains('custom-date-picker__input')) {
        field.dataset.previousValue = value || '';
      }

      return true;

    } catch (error) {
      console.error(`❌ Fehler beim Speichern von ${entity}.${fieldName}:`, error);
      if (String(error?.message || '').startsWith('Verkaufspreis')) {
        window.toastSystem?.show(error.message, 'error');
      }
      field.classList.add('save-error');
      setTimeout(() => field.classList.remove('save-error'), 2000);
      
      window.ErrorHandler?.handle(error, 'KampagneKooperationenVideoTable.handleFieldUpdate');
      return false;
    }
  }
}
