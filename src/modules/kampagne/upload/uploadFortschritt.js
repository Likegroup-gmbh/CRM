// uploadFortschritt.js
// Hintergrund-Uploads eines Videos als Einträge im Upload-Drawer: laufend mit Balken und
// Restzeit, wartend, fertig; fehlgeschlagene Jobs dieser Sitzung mit "Erneut versuchen".

import { backgroundUploadService, UPLOAD_EVENTS } from '../../../core/BackgroundUploadService.js';
import { escapeHtml as esc } from '../../../core/format.js';
import { groesseText, restzeitText, metaText } from './uploadFormat.js';

const AKTIV = new Set(['pending', 'running']);

/** @returns {Array<{ job: object, item: object }>} */
export function jobDateien(videoId, kinds, eigeneJobIds = new Set()) {
  if (!videoId) return [];
  return backgroundUploadService.getAllJobs()
    .filter(j => j.videoId === videoId && kinds.includes(j.kind))
    .filter(j => AKTIV.has(j.status) || (j.status === 'error' && eigeneJobIds.has(j.id)))
    .flatMap(j => (j.items || []).map(item => ({ job: j, item })));
}

export function hatAktiveJobs(videoId, kinds) {
  return backgroundUploadService.getActiveJobsForVideo(videoId).some(j => kinds.includes(j.kind));
}

const prozent = (item) => {
  if (item.status === 'saving' || item.status === 'done') return 100;
  const total = item.total || item.fileSize || 0;
  return total ? Math.min(100, ((item.loaded || 0) / total) * 100) : 0;
};

function fortschrittText(item) {
  if (item.status === 'saving') return 'Wird gespeichert …';
  const loaded = item.loaded || 0;
  const total = item.total || item.fileSize || 0;
  let rest = '';
  if (item.startedAt && loaded > 0) {
    const rate = loaded / Math.max(1, (Date.now() - item.startedAt) / 1000);
    rest = restzeitText((total - loaded) / rate);
  }
  return metaText(`${groesseText(loaded) || '0 MB'} von ${groesseText(total)}`, rest);
}

/** Eintrag (siehe uploadBausteine) für eine Datei eines Jobs. */
export function jobEintrag({ job, item }, typIcon = 'film') {
  const attrs = ` data-job="${esc(job.id)}"`;
  const basis = { key: `job:${item.id}`, name: item.fileName, typIcon };
  if (job.status === 'error') {
    return {
      ...basis, art: 'fehler',
      metaHtml: esc(item.status === 'done' ? 'Hochgeladen' : 'Upload fehlgeschlagen'),
      aktionen: [
        { aktion: 'job-erneut', icon: 'arrow-path', titel: 'Erneut versuchen', attrs },
        { aktion: 'job-verwerfen', icon: 'x-mark', titel: 'Ausblenden', attrs },
      ],
    };
  }
  const abbrechen = { aktion: 'job-abbrechen', icon: 'x-mark', titel: 'Upload abbrechen', attrs };
  if (item.status === 'done') return { ...basis, art: 'fertig', metaHtml: esc(metaText(groesseText(item.fileSize), 'Fertig')) };
  if (item.status === 'uploading' || item.status === 'saving') {
    return { ...basis, art: 'laeuft', fortschritt: { prozent: prozent(item), text: fortschrittText(item) }, aktionen: [abbrechen] };
  }
  return { ...basis, art: 'wartet', metaHtml: esc(metaText(groesseText(item.fileSize), 'Wartet')), aktionen: [abbrechen] };
}

/** Balken und Text einer laufenden Datei direkt setzen. @returns {boolean} false, wenn neu gerendert werden muss */
export function fortschrittPatchen(root, item) {
  const el = root?.querySelector(`[data-key="job:${item.id}"]`);
  const fuellung = el?.querySelector('.ud-balken__fuellung');
  const text = el?.querySelector('.ud-fortschritt__text');
  if (!fuellung || !text) return false;
  fuellung.style.width = `${Math.round(prozent(item))}%`;
  text.textContent = fortschrittText(item);
  return true;
}

/**
 * Job- und Datei-Änderungen eines Videos abonnieren. Statuswechsel -> onStruktur, Fortschritt -> onFortschritt.
 * @returns {() => void} cleanup
 */
export function fortschrittAbonnieren({ videoId, kinds, onStruktur, onFortschritt }) {
  const status = new Map();
  const passt = (jobId) => {
    const job = backgroundUploadService.getJob(jobId);
    return !!job && job.videoId === videoId && kinds.includes(job.kind);
  };
  const onItem = (e) => {
    const { jobId, item } = e.detail || {};
    if (!item || !passt(jobId)) return;
    if (status.get(item.id) !== item.status) {
      status.set(item.id, item.status);
      onStruktur();
    } else {
      onFortschritt(item);
    }
  };
  const onJob = (e) => { if (passt(e.detail?.jobId)) onStruktur(); };
  window.addEventListener(UPLOAD_EVENTS.ITEM_UPDATE, onItem);
  window.addEventListener(UPLOAD_EVENTS.JOB_UPDATE, onJob);
  return () => {
    window.removeEventListener(UPLOAD_EVENTS.ITEM_UPDATE, onItem);
    window.removeEventListener(UPLOAD_EVENTS.JOB_UPDATE, onJob);
  };
}

/** Gemeinsame Job-Aktionen der Fortschritts-Einträge. @returns {boolean} true, wenn behandelt */
export function jobAktion(name, jobId, eigeneJobIds) {
  if (!jobId) return false;
  if (name === 'job-abbrechen') { backgroundUploadService.abort(jobId); return true; }
  if (name === 'job-erneut') {
    const neu = backgroundUploadService.retry(jobId);
    if (neu) eigeneJobIds.add(neu);
    backgroundUploadService.dismiss(jobId);
    return true;
  }
  if (name === 'job-verwerfen') { backgroundUploadService.dismiss(jobId); eigeneJobIds.delete(jobId); return true; }
  return false;
}
