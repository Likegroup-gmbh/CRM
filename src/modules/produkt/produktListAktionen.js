// produktListAktionen.js
// Topbar-Aktionen der Produktliste. Hängt nur an Rechten und Scope, deshalb auch
// als Gerüst im Produktionsflow nutzbar, bevor die Liste geladen ist.

/** Sekundär „Produkt übernehmen“ vor Primär „Produkt anlegen“. */
export function produktListAktionen({ canEdit = false, kannUebernehmen = false } = {}) {
  if (!canEdit) return '';
  const uebernehmen = kannUebernehmen
    ? '<button id="btn-produkt-uebernehmen" class="mdc-btn mdc-btn--secondary">Produkt übernehmen</button>'
    : '';
  return `${uebernehmen}<button id="btn-produkt-new" class="mdc-btn">Produkt anlegen</button>`;
}
