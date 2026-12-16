// Was pro teilbarer Ressource erlaubt ist: Zugangsart (Code / Link), Rechte, Anzahl Zugänge.
// Der Server erzwingt das, egal was der Client schickt. Spiegel im Frontend:
// src/modules/share/shareKonfig.js (ZugangsartenParitaet.test.js hält beide gleich).
// Ohne URL-Importe, damit vitest die Datei direkt laden kann.

export type Zugangsart = 'code' | 'link';
export type Rechte = 'ansehen' | 'feedback';

export interface ZugangRegel {
  zugangsarten: Zugangsart[];
  rechte: Rechte[];
  maxZugaenge: number | null;
}

export const ZUGANG_REGELN: Record<string, ZugangRegel> = {
  kampagne: { zugangsarten: ['code'], rechte: ['ansehen', 'feedback'], maxZugaenge: null },
  sourcing: { zugangsarten: ['code', 'link'], rechte: ['ansehen', 'feedback'], maxZugaenge: null },
  strategie: { zugangsarten: ['code'], rechte: ['ansehen', 'feedback'], maxZugaenge: null },
  skript: { zugangsarten: ['code'], rechte: ['ansehen', 'feedback'], maxZugaenge: null },
  skript_paket: { zugangsarten: ['code'], rechte: ['ansehen', 'feedback'], maxZugaenge: 1 },
  creator_list: { zugangsarten: ['code', 'link'], rechte: ['ansehen', 'feedback'], maxZugaenge: null },
};

/** Link-Zugänge sehen nur, nie Feedback. */
export const LINK_RECHTE: Rechte = 'ansehen';

/** Fehlertext, wenn die Kombination nicht erlaubt ist, sonst null. */
export function pruefeZugang(entityType: string, zugangsart: string, rechte: string): string | null {
  const regel = ZUGANG_REGELN[entityType];
  if (!regel) return 'Ungültiger Listen-Typ.';
  if (!regel.zugangsarten.includes(zugangsart as Zugangsart)) {
    return zugangsart === 'link'
      ? 'Diese Ressource kann nur mit Code geteilt werden.'
      : 'Ungültige Zugangsart.';
  }
  if (zugangsart === 'link') return rechte === LINK_RECHTE ? null : 'Ohne Code gibt es nur „Nur ansehen“.';
  return regel.rechte.includes(rechte as Rechte) ? null : 'Ungültige Rechte-Stufe.';
}
