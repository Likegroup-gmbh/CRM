// KampagneWorkflowCreate.js
// Create-CTAs der Kampagnen-Workflow-Tabs: Registry + Chrome + Handler.
// Gate ist generisch (CreateActionGate); hier sitzt nur die Kampagnen-Policy.

import { resolveCreateAction, renderCreateButton } from '../../core/actions/CreateActionGate.js';
import { OVERFLOW_ICON, renderToolbarMenu } from '../../core/components/ToolbarMenu.js';
import { renderProduktionMenuFallback } from './produktionMenue.js';
import { openSkriptCreateDrawer } from '../skripte/SkriptCreateDrawer.js';
import { lineNames } from '../produktion/produktionNames.js';
import { openProduktionBriefingDrawer } from '../produktion/ProduktionBriefingDrawer.js';
import {
  briefingEinladungKontext,
  oeffneKundeEinladen,
  renderKundeEinladenButton
} from '../einladung/kundeEinladen.js';
import { TAB_TOOLS_ID, renderChromeGeruest } from './workflowChromeGeruest.js';
const EXISTS_REASON = {};

const ACTION_SPECS = {
  briefing: {
    permission: 'briefing',
    label: 'Briefing anlegen',
    mode: 'navigate',
    // Eine Produktion nimmt beliebig viele Briefings auf (Linien, ADR 0045).
    exists() {
      return false;
    },
    url(detail) {
      const u = detail.kampagneData?.unternehmen_id || '';
      const m = detail.kampagneData?.marke_id || '';
      const params = new URLSearchParams({ unternehmen: u, marke: m, kampagne: detail.kampagneId || '' });
      if (detail.produktionId) params.set('produktion', detail.produktionId);
      return `/briefing/new?${params.toString()}`;
    }
  },
  // Kunde füllt das Briefing selbst aus (Einladung, ADR 0055). Gehört zur Produktion.
  kundeEinladen: {
    permission: 'briefing',
    label: 'Kunde einladen',
    variant: 'secondary',
    mode: 'dialog'
  },
  skripte: {
    permission: 'skripte',
    label: 'Skript anlegen',
    mode: 'drawer'
  },
  vertraege: {
    permission: 'vertraege',
    label: 'Vertrag anlegen',
    mode: 'navigate',
    url(detail) {
      const u = detail.kampagneData?.unternehmen_id || '';
      const k = detail.kampagneId || '';
      const params = new URLSearchParams({ unternehmen: u, kampagne: k });
      if (detail.produktionId) params.set('produktion', detail.produktionId);
      return `/vertraege/new?${params.toString()}`;
    }
  }
};

function campaignPrefill(detail) {
  const k = detail.kampagneData || {};
  const linie = (detail.linien || []).find(l => l.id === detail.linieId) || null;
  const lineTitle = linie?.name || detail.lineTitle || '';
  const names = lineNames(lineTitle);
  return {
    unternehmen_id: k.unternehmen_id,
    kampagne_id: detail.kampagneId,
    produktion_id: detail.produktionId || null,
    briefing_id: detail.linieId || null,
    lineTitle,
    castingName: names.casting,
    konzeptName: names.konzept,
    unternehmenName: k.unternehmen?.firmenname || k.unternehmen?.internes_kuerzel || 'Unternehmen'
  };
}

function resolveAction(action, detail) {
  const spec = ACTION_SPECS[action];
  if (!spec) return { spec: null, state: { renderable: false, enabled: false, reason: '' } };
  return {
    spec,
    state: resolveCreateAction({
      permission: spec.permission,
      exists: spec.exists ? spec.exists(detail) : false,
      existsReason: EXISTS_REASON[action] || ''
    })
  };
}

/** Inhalt des Topbar-Blocks eines Tabs: Sekundär, Primär, ⋯ (ganz rechts, mit „Produktion“ als Ausweichmenü). */
export function renderWorkflowCreateChrome(action, detail) {
  return `${renderCreateButtons(action, detail)}${renderProduktionMenuFallback(detail.produktion)}`;
}

function renderCreateButtons(action, detail) {
  const { spec, state } = resolveAction(action, detail);
  const button = spec ? renderCreateButton({ action, label: spec.label, state, variant: spec.variant }) : '';
  if (action === 'briefing') {
    const kundeButton = renderKundeEinladenButton({ permission: ACTION_SPECS.kundeEinladen.permission });
    return `${kundeButton}${button}`;
  }
  if (action === 'skripte') {
    const teilen = window.isInternal?.() && window.canEdit?.('skripte')
      ? renderToolbarMenu({
        toggleIcon: OVERFLOW_ICON,
        itemsHtml: '<button type="button" class="action-item" role="menuitem" data-skripte-teilen>Teilen</button>',
        sektion: 'Skripte'
      })
      : '';
    return `${button}${teilen}`;
  }
  if (action === 'casting' || action === 'konzepte') {
    return `${button}<div id="${TAB_TOOLS_ID[action]}">${renderChromeGeruest(action, detail)}</div>`;
  }
  if (!spec) return '';
  return button;
}

export function syncWorkflowCreateChrome(detail, action = null) {
  const ids = action ? [action] : Object.keys(ACTION_SPECS);
  for (const id of ids) {
    const slot = document.querySelector(`.kampagne-tab-chrome[data-chrome="${id}"]`);
    if (!slot) continue;
    const toolsId = id === 'casting' || id === 'konzepte' ? TAB_TOOLS_ID[id] : null;
    const liveTools = toolsId ? slot.querySelector(`#${toolsId}`) : null;
    slot.innerHTML = renderWorkflowCreateChrome(id, detail);
    if (liveTools) {
      const placeholder = slot.querySelector(`#${toolsId}`);
      if (placeholder) placeholder.replaceWith(liveTools);
    }
  }
}

export function handleWorkflowCreate(detail, action) {
  const { spec, state } = resolveAction(action, detail);
  if (!spec || !state.enabled) return;

  if (action === 'briefing') {
    openProduktionBriefingDrawer(detail, { produktionId: detail.produktionId || null });
    return;
  }

  if (action === 'kundeEinladen') {
    oeffneKundeEinladen(briefingEinladungKontext(detail), {
      warnung: 'Eine Einladung gehört zu einer Produktion.'
    });
    return;
  }

  if (spec.mode === 'navigate') {
    window.navigateTo(spec.url(detail));
    return;
  }

  if (action === 'skripte') {
    openSkriptCreateDrawer(campaignPrefill(detail));
  }
}
