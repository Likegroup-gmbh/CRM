// headerPageActions.js
// Aktionen der aktuellen Seite oben rechts in der Topbar (.header-actions).
// Die Topbar liegt außerhalb von window.content und überlebt den Modulwechsel,
// deshalb leert activateModule den Slot vor jeder neuen Route.

import { setToolbarMenuSeitenAbschnitt } from '../components/ToolbarMenu.js';

const ROOT_CLASS = 'header-page-actions';

export function headerPageActionsRoot() {
  return document.querySelector(`.header-actions > .${ROOT_CLASS}`);
}

/**
 * Inhalt setzen. workflow spiegelt den aktiven Tab (data-workflow), damit das
 * CSS pro Tab nur den passenden Block zeigt.
 */
export function mountHeaderPageActions(html, { workflow = null } = {}) {
  const host = document.querySelector('.header-actions');
  if (!host) return null;
  let root = headerPageActionsRoot();
  if (!root) {
    root = document.createElement('div');
    root.className = ROOT_CLASS;
    host.appendChild(root);
  }
  root.innerHTML = html;
  setHeaderPageWorkflow(workflow);
  return root;
}

export function setHeaderPageWorkflow(workflow) {
  const root = headerPageActionsRoot();
  if (!root) return;
  if (workflow) root.dataset.workflow = workflow;
  else delete root.dataset.workflow;
}

export function clearHeaderPageActions() {
  setToolbarMenuSeitenAbschnitt('');
  headerPageActionsRoot()?.remove();
}
