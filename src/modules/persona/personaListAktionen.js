// personaListAktionen.js
// Topbar-Aktion der Personaliste. Hängt nur an Rechten, deshalb auch als Gerüst
// im Produktionsflow nutzbar, bevor die Liste geladen ist.

export function personaListAktionen({ canEdit = false } = {}) {
  return canEdit ? '<button id="btn-persona-new" class="mdc-btn">Persona anlegen</button>' : '';
}
