// produktListAktionen.js
// Topbar-Aktionen der Produktliste. Hängt nur an Rechten und Scope, deshalb auch
// als Gerüst im Produktionsflow nutzbar, bevor die Liste geladen ist.

import { renderSeitenButton } from '../../core/components/SeitenButton.js';

/** Ghost „Produkt übernehmen“ vor Main „Produkt anlegen“. */
export function produktListAktionen({ canEdit = false, kannUebernehmen = false } = {}) {
  if (!canEdit) return '';
  const uebernehmen = kannUebernehmen
    ? renderSeitenButton({ id: 'btn-produkt-uebernehmen', icon: 'herunterladen', label: 'Produkt übernehmen' })
    : '';
  return `${uebernehmen}${renderSeitenButton({ id: 'btn-produkt-new', icon: 'hinzufuegen', label: 'Produkt anlegen', variant: 'main' })}`;
}
