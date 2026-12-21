// dashboardVerlassenDialog.js
// Rückfrage beim Verlassen von „Meine Daten“ mit ungespeicherten Änderungen (Paper: Verlassen-Warnung).
// Ergebnis: 'speichern', 'verwerfen' oder null (bleiben: X, Esc, Klick daneben).

export function frageVerlassen() {
  return new Promise((fertig) => {
    const modal = document.createElement('div');
    modal.className = 'modal overlay-modal';
    modal.innerHTML = `
      <div class="modal-dialog cdash-dialog" role="dialog" aria-modal="true" aria-labelledby="cdash-verlassen-titel">
        <div class="modal-header">
          <h3 id="cdash-verlassen-titel">Änderungen speichern?</h3>
          <button type="button" class="modal-close" data-wahl="" aria-label="Schließen">×</button>
        </div>
        <div class="modal-body">
          <p class="cdash-dialog__text">Du hast ungespeicherte Änderungen. Wenn du die Seite jetzt verlässt, gehen sie verloren.</p>
        </div>
        <div class="modal-footer">
          <button type="button" class="mdc-btn mdc-btn--cancel" data-wahl="verwerfen">Verwerfen</button>
          <button type="button" class="mdc-btn" data-wahl="speichern">Speichern und verlassen</button>
        </div>
      </div>`;
    document.body.appendChild(modal);

    const ende = (wahl) => {
      document.removeEventListener('keydown', beiTaste, true);
      modal.remove();
      fertig(wahl || null);
    };
    const beiTaste = (e) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      ende(null);
    };
    document.addEventListener('keydown', beiTaste, true);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) return ende(null);
      const knopf = e.target.closest('[data-wahl]');
      if (knopf) ende(knopf.dataset.wahl);
    });
    modal.querySelector('[data-wahl="speichern"]').focus();
  });
}
