// SkriptAuftrag.js
// Client-Haelfte des Skript-Auftrags: eine Stelle fuer anlegen, triggern,
// beobachten (Realtime + Poll-Fallback) und abbrechen. Die Call-Sites
// (Generation, Chat-Aktionen) orchestrieren das nicht mehr selbst.
//
// Zwei Adapter dahinter, bewusst getrennt:
//   - skript_generation_jobs  (Generate)
//   - skript_chat_messages    (Edit/Fragen/Visuell: die pending
//     Assistant-Message IST der Auftrag und gleichzeitig der Verlauf)

import { skripteService } from './SkripteService.js';

const FUNCTION_NAMEN = {
  generate: 'skript-generate-background',
  edit: 'skript-edit-background',
  fragen: 'skript-fragen-background'
};

const POLL_MS = 5000;
const END_STATUS = ['done', 'error', 'cancelled'];

export class SkriptAuftrag {
  constructor(service = skripteService) {
    this.service = service;
    this.inFlight = new Set();
    // messageId -> AbortController des noch offenen Trigger-Fetch,
    // damit Abbrechen ihn sofort beendet statt nachtraeglich zu toasten
    this.triggerController = new Map();
  }

  hatLaufenden(key) {
    return this.inFlight.has(key);
  }

  /**
   * Job-Row anlegen, Function triggern, Fortschritt per Realtime + Poll
   * liefern. Bei done/error/cancelled raeumt der Auftrag selbst auf.
   * Liefert { jobId, stop }.
   */
  async starteJob({ art, skriptId = null, payload = {}, onUpdate }) {
    const fn = FUNCTION_NAMEN[art];
    if (!fn) throw new Error(`Unbekannte Auftrags-Art: ${art}`);
    const key = `${art}:${skriptId || 'global'}`;
    if (this.inFlight.has(key)) {
      throw new Error('Dieser Auftrag läuft bereits');
    }
    this.inFlight.add(key);

    let channel = null;
    let poll = null;
    let beendet = false;
    const stop = () => {
      if (beendet) return;
      beendet = true;
      if (channel) { window.supabase.removeChannel(channel); channel = null; }
      if (poll) { clearInterval(poll); poll = null; }
      this.inFlight.delete(key);
    };
    const handle = (j) => {
      if (beendet || !j) return;
      onUpdate?.(j);
      if (END_STATUS.includes(j.status)) stop();
    };

    try {
      const job = await this.service.createJob({ skriptId });
      channel = this.service.subscribeToJob(job.id, handle);
      poll = setInterval(async () => {
        try {
          handle(await this.service.pollJob(job.id));
        } catch (_) { /* Poll-Fehler ignorieren, Realtime traegt */ }
      }, POLL_MS);
      await this.service.triggerFunction(fn, {
        jobId: job.id,
        ...(skriptId ? { skript_id: skriptId } : {}),
        ...payload
      });
      return { jobId: job.id, stop };
    } catch (err) {
      stop();
      throw err;
    }
  }

  /**
   * Chat-Auftrag: die pending Assistant-Message wurde vom Aufrufer schon
   * angelegt (sie ist der Verlauf). Hier nur In-Flight-Guard + Trigger;
   * die Beobachtung laeuft ueber den Chat-Channel des Editors.
   */
  async starteVonNachricht({ art, messageId }) {
    const fn = FUNCTION_NAMEN[art];
    if (!fn) throw new Error(`Unbekannte Auftrags-Art: ${art}`);
    const key = `msg:${messageId}`;
    if (this.inFlight.has(key)) return false;
    this.inFlight.add(key);
    const controller = new AbortController();
    this.triggerController.set(messageId, controller);
    try {
      await this.service.triggerFunction(fn, { messageId }, { signal: controller.signal });
      return true;
    } catch (err) {
      // Vom Nutzer abgebrochener Invoke ist kein Fehler - die Message
      // wurde schon auf cancelled gesetzt
      if (err.name === 'AbortError') return true;
      throw err;
    } finally {
      this.triggerController.delete(messageId);
      this.inFlight.delete(key);
    }
  }

  /**
   * Laufenden Generate-Job nur beobachten (Reload). Legt keine neue Row an
   * und triggert die Function nicht noch einmal.
   */
  beobachteJob({ art = 'generate', skriptId = null, jobId, onUpdate }) {
    const key = `${art}:${skriptId || 'global'}`;
    if (this.inFlight.has(key)) {
      throw new Error('Dieser Auftrag läuft bereits');
    }
    this.inFlight.add(key);

    let channel = null;
    let poll = null;
    let beendet = false;
    const stop = () => {
      if (beendet) return;
      beendet = true;
      if (channel) { window.supabase.removeChannel(channel); channel = null; }
      if (poll) { clearInterval(poll); poll = null; }
      this.inFlight.delete(key);
    };
    const handle = (j) => {
      if (beendet || !j) return;
      onUpdate?.(j);
      if (END_STATUS.includes(j.status)) stop();
    };

    channel = this.service.subscribeToJob(jobId, handle);
    poll = setInterval(async () => {
      try {
        handle(await this.service.pollJob(jobId));
      } catch (_) { /* Poll-Fehler ignorieren, Realtime traegt */ }
    }, POLL_MS);
    return { jobId, stop };
  }

  /** Abbruch: Function verwirft den Lauf vor bzw. nach dem Claude-Call. */
  async brichAb(jobId) {
    await this.service.updateJob(jobId, {
      status: 'cancelled',
      error_message: 'Vom Nutzer abgebrochen'
    });
  }

  /**
   * Liefert true, wenn die Message abgebrochen wurde. false heisst: sie war
   * schon fertig/fehlerhaft - das Ergebnis wird nicht ueberschrieben.
   */
  async brichNachrichtAb(messageId) {
    // Erst den evtl. noch offenen Invoke killen, dann den Status setzen -
    // sonst kann der Fetch danach noch als Toast aufschlagen
    this.triggerController.get(messageId)?.abort();
    const uebernommen = await this.service.updateChatMessage(messageId, {
      status: 'cancelled',
      error_message: 'Vom Nutzer abgebrochen'
    }, { nurWennStatus: ['pending', 'running'] });
    return uebernommen !== false;
  }
}

export const skriptAuftrag = new SkriptAuftrag();
