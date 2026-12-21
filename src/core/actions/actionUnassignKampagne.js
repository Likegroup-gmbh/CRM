// Kampagnen-Zuweisung eines Mitarbeiters entfernen (Mitarbeiter-Detail, Tab Kampagnen).

export async function unassignKampagne(kampagneId, actionItem) {
  const mitarbeiterId = actionItem?.dataset?.mitarbeiterId || window.location.pathname.split('/').pop();
  if (!mitarbeiterId) { alert('Mitarbeiter-ID nicht gefunden'); return; }
  if (!kampagneId) return;

  let confirmed = false;
  if (window.confirmationModal) {
    const res = await window.confirmationModal.open({
      title: 'Zuweisung entfernen',
      message: 'Zuweisung dieser Kampagne vom Mitarbeiter entfernen?',
      confirmText: 'Entfernen', cancelText: 'Abbrechen', danger: true
    });
    confirmed = res?.confirmed;
  } else {
    confirmed = confirm('Zuweisung dieser Kampagne vom Mitarbeiter entfernen?');
  }
  if (!confirmed) return;

  try {
    const { error } = await window.supabase
      .from('kampagne_mitarbeiter')
      .delete()
      .eq('mitarbeiter_id', mitarbeiterId)
      .eq('kampagne_id', kampagneId);
    if (error) throw error;

    const row = actionItem.closest('tr');
    if (row) row.remove();

    const countEl = document.querySelector('.tab-button[data-tab="kampagnen"] .tab-count');
    if (countEl) {
      const current = parseInt(countEl.textContent || '1', 10);
      countEl.textContent = String(Math.max(0, current - 1));
    }

    if (window.mitarbeiterDetail?.load) {
      await window.mitarbeiterDetail.load();
      await window.mitarbeiterDetail.render();
    }

    alert('Zuweisung entfernt');
  } catch (err) {
    console.error('Zuweisung entfernen fehlgeschlagen:', err);
    alert(`Entfernen fehlgeschlagen: ${err.message}`);
  }
}
