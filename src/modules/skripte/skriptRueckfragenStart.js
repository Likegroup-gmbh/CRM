// Entscheidung beim Öffnen eines Stubs: Rückfragen, direkt schreiben,
// oder einen schon laufenden Generierungsjob nur beobachten.

export function ohneRueckfragen(skript) {
  const pk = skript?.prompt_kontext;
  return pk?.generator_payload?.ohne_rueckfragen === true || pk?.ohne_rueckfragen === true;
}

const LAEUFT = new Set(['pending', 'running']);
const OHNE_NEUSTART = new Set(['error', 'cancelled']);

/**
 * @returns {'fragen'|'generieren'|'beobachten'|'fehler'|'fertig'|null}
 */
export function anlegeStart({ skript, messages = [], job = null } = {}) {
  if (skript?.status !== 'fragen') return null;
  if (ohneRueckfragen(skript)) {
    if (!job) return 'generieren';
    if (LAEUFT.has(job.status)) return 'beobachten';
    if (job.status === 'done') return 'fertig';
    if (OHNE_NEUSTART.has(job.status)) return 'fehler';
    return 'generieren';
  }
  if ((messages || []).some((m) => m.aktion === 'rueckfrage')) return null;
  return 'fragen';
}
