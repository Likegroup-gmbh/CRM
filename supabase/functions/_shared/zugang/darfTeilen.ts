// Darf dieser Mitarbeiter die Ressource teilen? Nur wenn er sie selbst sieht.
// Geprüft mit dem Client des Mitarbeiters (sein JWT, also seine RLS), nicht mit der Service Role.

import type { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

type Client = ReturnType<typeof createClient>;

export const ENTITY_TABELLE: Record<string, string> = {
  kampagne: 'kampagne',
  sourcing: 'creator_auswahl',
  strategie: 'strategie',
  skript: 'skripte',
  skript_paket: 'skript_pakete',
  creator_list: 'creator_list',
};

export async function darfTeilen(nutzer: Client, entityType: string, entityId: string): Promise<boolean> {
  const tabelle = ENTITY_TABELLE[entityType];
  if (!tabelle || !entityId) return false;
  const { data, error } = await nutzer.from(tabelle).select('id').eq('id', entityId).maybeSingle();
  if (error) {
    console.error('darfTeilen: Sichtprüfung fehlgeschlagen:', error);
    return false;
  }
  return Boolean(data);
}
