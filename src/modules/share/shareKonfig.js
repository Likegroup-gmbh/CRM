// Was pro teilbarer Ressource im Teilen-Dropdown angeboten wird.
// ZUGANG_REGELN ist der Spiegel von supabase/functions/_shared/zugang/zugangsarten.ts:
// der Server erzwingt die Regeln, hier steuern sie nur die Oberfläche (Segment ja/nein, Rechte).
// ZugangsartenParitaet.test.js hält beide gleich. Nur mit Code: zugangsarten: ['code'].

export const ZUGANG_REGELN = {
  kampagne: { zugangsarten: ['code'], rechte: ['ansehen', 'feedback'], maxZugaenge: null },
  sourcing: { zugangsarten: ['code', 'link'], rechte: ['ansehen', 'feedback'], maxZugaenge: null },
  strategie: { zugangsarten: ['code'], rechte: ['ansehen', 'feedback'], maxZugaenge: null },
  skript: { zugangsarten: ['code'], rechte: ['ansehen', 'feedback'], maxZugaenge: null },
  skript_paket: { zugangsarten: ['code'], rechte: ['ansehen', 'feedback'], maxZugaenge: 1 },
  creator_list: { zugangsarten: ['code', 'link'], rechte: ['ansehen', 'feedback'], maxZugaenge: null },
};

export const LINK_RECHTE = 'ansehen';

/** Bezeichnungen fürs Dropdown (Kopf „Masterliste teilen“, Hinweise). */
export const RESSOURCE_TEXT = {
  kampagne: { titel: 'Kampagne', artikel: 'die' },
  sourcing: { titel: 'Casting', artikel: 'das' },
  strategie: { titel: 'Konzept', artikel: 'das' },
  skript: { titel: 'Skript', artikel: 'das' },
  skript_paket: { titel: 'Skripte', artikel: 'die' },
  creator_list: { titel: 'Masterliste', artikel: 'die' },
};

export const ZUGANGSART_TEXT = { code: 'Mit Code', link: 'Ohne Code' };
export const RECHTE_TEXT = { ansehen: 'Nur ansehen', feedback: 'Ansehen + Bearbeiten' };

export function regelFuer(entityType) {
  return ZUGANG_REGELN[entityType] || null;
}

export function ressourceText(entityType) {
  return RESSOURCE_TEXT[entityType] || { titel: 'Liste', artikel: 'die' };
}

/** Bevorzugte Zugangsart beim Öffnen: Ohne Code, wenn erlaubt (Paper Zustand 1), sonst Mit Code. */
export function startZugangsart(entityType) {
  const arten = regelFuer(entityType)?.zugangsarten || ['code'];
  return arten.includes('link') ? 'link' : arten[0];
}

/** Rechte, die für diese Zugangsart wählbar sind. */
export function rechteFuer(entityType, zugangsart) {
  if (zugangsart === 'link') return [LINK_RECHTE];
  return regelFuer(entityType)?.rechte || [LINK_RECHTE];
}
