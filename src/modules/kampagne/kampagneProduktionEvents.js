// kampagneProduktionEvents.js
// Produktionen auf Kampagne und Produktion: anlegen, Name und Budget pflegen, löschen,
// in eine Produktion springen. Dazu der Titel-Wechsler. Gebunden mit dem Signal der Seite.

import { bindTitelSwitcher, titelKontext } from './titelSwitcher.js';

function findeProduktion(detail, id) {
  return (detail.produktionen || []).find(row => row.id === id)
    || (detail.produktion?.id === id ? detail.produktion : null);
}

/** Nach Name oder Budget: Daten neu laden, auf der Produktion Titel und Breadcrumb nachziehen. */
async function aktualisiereProduktionen(detail) {
  await detail.loadCriticalData();
  if (!detail._isMounted) return;
  const offen = detail.mode === 'workflow' && (detail.produktionen || []).find(p => p.id === detail.produktionId);
  if (offen?.name) {
    detail.lineTitle = offen.name;
    if (detail.produktion) detail.produktion.name = offen.name;
    detail._updateBreadcrumb();
  }
  await detail.render();
}

async function legeProduktionAn(detail, button) {
  button.disabled = true;
  try {
    const { createProduktion } = await import('../produktion/ProduktionService.js');
    const created = await createProduktion({ kampagneId: detail.kampagneId });
    window.toastSystem?.show('Produktion angelegt', 'success');
    if (created?.id) window.navigateTo(`/produktion/${created.id}`);
  } catch (error) {
    console.error('Produktion konnte nicht angelegt werden:', error);
    window.toastSystem?.show(error.message || 'Produktion konnte nicht angelegt werden', 'error');
    button.disabled = false;
  }
}

async function loescheProduktion(detail, produktionId) {
  const hatLinien = (findeProduktion(detail, produktionId)?.linien || []).length > 0;
  const { deleteProduktion } = await import('../produktion/ProduktionService.js');
  const { confirmDanger } = await import('../../core/actions/actionDelete.js');
  if (!await confirmDanger({
    title: 'Produktion löschen',
    message: hatLinien
      ? 'Möchten Sie diese Produktion wirklich löschen? Briefing, Casting, Konzept und Skripte werden mit gelöscht.'
      : 'Möchten Sie diese leere Produktion wirklich löschen?'
  })) return;
  try {
    await deleteProduktion(produktionId);
    window.toastSystem?.show('Produktion gelöscht', 'success');
    if (detail.mode === 'workflow') {
      window.navigateTo(`/kampagne/${detail.kampagneId}`);
      return;
    }
    await detail.loadCriticalData();
    detail.render();
  } catch (error) {
    window.toastSystem?.show(error.message || 'Produktion konnte nicht gelöscht werden', 'warning');
  }
}

export function bindProduktionEvents(detail, signal) {
  bindTitelSwitcher(() => titelKontext({ mode: detail.mode, produktionId: detail.produktionId, kampagneId: detail.kampagneId }), signal);

  document.addEventListener('click', async (e) => {
    const neu = e.target.closest('#btn-new-produktion');
    if (neu) {
      e.preventDefault();
      if (!neu.disabled) await legeProduktionAn(detail, neu);
      return;
    }

    const nameAction = e.target.closest('[data-action="produktion-name"]');
    if (nameAction) {
      e.preventDefault();
      const produktion = findeProduktion(detail, nameAction.dataset.id);
      if (!produktion) return;
      const { openProduktionName } = await import('../produktion/produktionBearbeitenDrawer.js');
      openProduktionName(produktion, () => aktualisiereProduktionen(detail));
      return;
    }

    const budgetAction = e.target.closest('[data-action="produktion-budget"]');
    if (budgetAction) {
      e.preventDefault();
      // Die Topbar steht schon vor dem Laden: Budgets aller Produktionen der Kampagne nachholen.
      if (!detail.produktionen?.length) await detail.loadCriticalData();
      const produktion = findeProduktion(detail, budgetAction.dataset.id);
      if (!produktion) return;
      const { openProduktionBudget } = await import('../produktion/produktionBearbeitenDrawer.js');
      openProduktionBudget({
        produktion,
        produktionen: detail.produktionen || [],
        kampagne: detail.kampagneData,
        onSaved: () => aktualisiereProduktionen(detail)
      });
      return;
    }

    const loeschen = e.target.closest('[data-produktion-loeschen]');
    if (loeschen) {
      e.preventDefault();
      await loescheProduktion(detail, loeschen.dataset.produktionLoeschen);
    }
  }, { signal });

  document.querySelectorAll('a[data-table="produktion"]').forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      if (link.dataset.id) window.navigateTo(`/produktion/${link.dataset.id}`);
    }, { signal });
  });
}
