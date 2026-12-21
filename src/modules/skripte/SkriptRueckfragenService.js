// SkriptRueckfragenService.js
// Rückfragen von Creatorn aus dem Creator-Dashboard (Tabelle skript_rueckfragen). Nur das Team
// liest und antwortet (RLS); der Creator schreibt über die Edge Function creator-dashboard.
// Eine Rückfrage hängt an der Kooperation, weil ein Skript oft für mehrere Creator gilt.

const SPALTEN = 'id, skript_id, kooperation_id, parent_id, sektion, ist_visuell, selektion_text, inhalt, '
  + 'author_name, created_at, erledigt_at, '
  + 'created_by:benutzer!skript_rueckfragen_created_by_fkey(id, name, vorname, nachname, profile_image_url, rolle), '
  + 'kooperation:kooperation_id(id, name, creator:creator_id(vorname, nachname))';

const creatorName = (koop) => [koop?.creator?.vorname, koop?.creator?.nachname].filter(Boolean).join(' ').trim();

/**
 * Name an der Rückfrage: wer gefragt hat, und bei einem Management für welchen Creator.
 * Antworten des Teams tragen ihren Autor über created_by.
 */
export function rueckfrageAutor(row) {
  const autor = String(row?.author_name || '').trim();
  const creator = creatorName(row?.kooperation);
  if (!autor) return creator || 'Creator';
  if (!creator || autor === creator) return autor;
  return `${autor} für ${creator}`;
}

export class SkriptRueckfragenService {
  get db() {
    return window.supabase;
  }

  async load(skriptId) {
    if (!skriptId) return [];
    const { data, error } = await this.db.from('skript_rueckfragen')
      .select(SPALTEN)
      .eq('skript_id', skriptId)
      .order('created_at');
    if (error) throw new Error(error.message);
    return data || [];
  }

  /** Offene Rückfragen je Skript, für die Zähler in den Skriptlisten. */
  async offeneJeSkript(skriptIds) {
    const ids = [...new Set((skriptIds || []).filter(Boolean))];
    if (!ids.length) return new Map();
    const { data, error } = await this.db.from('skript_rueckfragen')
      .select('skript_id')
      .in('skript_id', ids)
      .is('parent_id', null)
      .is('erledigt_at', null);
    if (error) throw new Error(error.message);
    const zahl = new Map();
    for (const r of data || []) zahl.set(r.skript_id, (zahl.get(r.skript_id) || 0) + 1);
    return zahl;
  }

  async antworten(thread, inhalt) {
    const text = String(inhalt || '').trim();
    if (!text) throw new Error('Antwort ist leer');
    const benutzerId = window.currentUser?.id;
    if (!benutzerId) throw new Error('Kein angemeldeter Benutzer');
    const { data, error } = await this.db.from('skript_rueckfragen')
      .insert({
        skript_id: thread.skript_id,
        kooperation_id: thread.kooperation_id,
        parent_id: thread.id,
        inhalt: text,
        created_by: benutzerId,
      })
      .select(SPALTEN)
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  async setErledigt(id, erledigt) {
    const { error } = await this.db.from('skript_rueckfragen')
      .update({
        erledigt_at: erledigt ? new Date().toISOString() : null,
        erledigt_von: erledigt ? window.currentUser?.id ?? null : null,
      })
      .eq('id', id);
    if (error) throw new Error(error.message);
  }
}

export const skriptRueckfragenService = new SkriptRueckfragenService();
