// appShell.js
// Globale Dienste der eingeloggten App: Dropdown-Menüs (auch das User-Menü in der
// Sidebar), Tabellen-Auswahl, Submit-Schutz, Breadcrumbs usw. Sie starten genau
// einmal pro Seitenaufruf, egal ob die Session schon beim Laden da war (main.js)
// oder erst das Login-Formular sie gebracht hat (AuthService.loadCurrentUser).
// Ohne den zweiten Weg blieb nach einem frischen Login jedes Menü tot, bis eine
// Liste ActionsDropdown selbst neu startete.
//
// Die Sidebar steht bewusst nicht hier: Sie wird bei jedem Login neu gerendert,
// weil sich die Rolle zwischen zwei Logins ändert.

import { globalSearch } from './components/GlobalSearch.js';
import { backgroundUploadPanel } from './components/BackgroundUploadPanel.js';
import { backgroundUploadService } from './BackgroundUploadService.js';
import { actionsDropdown } from './ActionsDropdown.js';
import { splitButton } from './components/SplitButton.js';
import { hoverToolbar } from './hoverToolbar/HoverToolbar.js';
import { tableSelect } from './components/TableSelect.js';
import { bulkActionSystem } from './BulkActionSystem.js';
import { breadcrumbSystem } from './BreadcrumbSystem.js';
import { submitGuard } from './SubmitGuard.js';
import { enableManualScrollRestoration } from './NavigationScroll.js';
import { TaskDetailDrawer } from '../modules/tasks/TaskDetailDrawer.js';

let gestartet = false;

/** Startet die globalen Dienste. Jeder weitere Aufruf tut nichts. */
export function startAppServices() {
  if (gestartet) return;
  gestartet = true;

  // Globale Suche (nur für Mitarbeiter/Admin), Cmd/Ctrl+K öffnet sie
  window.globalSearch = globalSearch;
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
      e.preventDefault();
      if (window.globalSearch?.isAllowed?.()) window.globalSearch.open();
    }
  });

  // Background Upload Panel (global)
  backgroundUploadPanel.init();
  window.backgroundUploadService = backgroundUploadService;

  actionsDropdown.init();
  splitButton.init();

  // Hover-Toolbars in Tabellenzellen (data-hover-toolbar)
  hoverToolbar.init();

  // Table-Select (Spaltentyp "Select" in Tabellenzellen)
  tableSelect.init();

  bulkActionSystem.init();

  const taskDetailDrawer = new TaskDetailDrawer();
  taskDetailDrawer.bindEvents();
  window.taskDetailDrawer = taskDetailDrawer;

  breadcrumbSystem.init();

  // Globaler Doppelklick-Schutz + Navigation
  submitGuard.init();
  enableManualScrollRestoration();
}
