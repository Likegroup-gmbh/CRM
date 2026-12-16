// spaltenOptionen.js
// Dropdown-Optionen einer eigenen Spalte auf einen Entwurf abgleichen.
// Das Formular sammelt Änderungen und schreibt sie erst beim Speichern: gelöschte
// Optionen weg, neue anlegen, Text und Position der übrigen nachziehen.

export function sortierteOptionen(spalte) {
  return [...(spalte?._dropdownOptions || [])].sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
}

/**
 * @param {object} spalte  Spalte mit _dropdownOptions, wird auf den neuen Stand gesetzt
 * @param {Array<{id?: string, label: string}>} entwurf  Zielreihenfolge
 * @param {{ hinzufuegen: (label: string) => Promise<object>, loeschen: (id: string) => Promise<void>, aendern: (id: string, patch: object) => Promise<void> }} api
 */
export async function optionenAbgleichen(spalte, entwurf, api) {
  const stand = new Map(sortierteOptionen(spalte).map(opt => [opt.id, { ...opt }]));
  const behalten = new Set(entwurf.map(e => e.id).filter(Boolean));
  try {
    for (const id of [...stand.keys()]) {
      if (behalten.has(id)) continue;
      await api.loeschen(id);
      stand.delete(id);
    }
    const ziel = [];
    for (const eintrag of entwurf) {
      if (eintrag.id && stand.has(eintrag.id)) {
        ziel.push({ opt: stand.get(eintrag.id), label: eintrag.label });
        continue;
      }
      const neu = await api.hinzufuegen(eintrag.label);
      stand.set(neu.id, { ...neu });
      ziel.push({ opt: stand.get(neu.id), label: eintrag.label });
    }
    for (const [position, { opt, label }] of ziel.entries()) {
      const patch = {};
      if (opt.label !== label) patch.label = label;
      if (opt.position !== position) patch.position = position;
      if (!Object.keys(patch).length) continue;
      await api.aendern(opt.id, patch);
      Object.assign(opt, patch);
    }
  } finally {
    spalte._dropdownOptions = [...stand.values()].sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  }
}
