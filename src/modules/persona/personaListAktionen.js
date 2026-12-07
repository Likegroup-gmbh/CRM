// personaListAktionen.js
// Topbar-Aktion der Personaliste. Hängt nur an Rechten, deshalb auch als Gerüst
// im Produktionsflow nutzbar, bevor die Liste geladen ist.

import { renderSeitenButton } from '../../core/components/SeitenButton.js';

export function personaListAktionen({ canEdit = false } = {}) {
  return canEdit ? renderSeitenButton({ id: 'btn-persona-new', icon: 'hinzufuegen', label: 'Persona anlegen', variant: 'main' }) : '';
}
