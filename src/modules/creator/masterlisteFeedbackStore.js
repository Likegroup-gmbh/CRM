// Zustand des Kundenfeedbacks einer Masterliste: Verlauf je Eintrag, aufgeklappte Verläufe,
// angefangene Texte. Gleich im Team-Detail und in der Gast-Ansicht.

export class MasterlisteFeedbackStore {
  constructor() {
    this.byMember = new Map();
    this.offen = new Set();
    this.entwuerfe = new Map();
  }

  setze(liste) {
    this.byMember = new Map();
    (liste || []).forEach((eintrag) => this.hinzufuegen(eintrag));
  }

  /** false, wenn der Eintrag schon da war oder keinem Eintrag der Liste gehört. */
  hinzufuegen(eintrag) {
    const memberId = eintrag?.list_member_id;
    if (!memberId) return false;
    const liste = this.byMember.get(memberId) || [];
    if (liste.some((e) => e.id === eintrag.id)) return false;
    liste.push(eintrag);
    liste.sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
    this.byMember.set(memberId, liste);
    return true;
  }

  eintraegeVon(memberId) {
    return this.byMember.get(memberId) || [];
  }

  umschaltenOffen(memberId) {
    if (this.offen.has(memberId)) this.offen.delete(memberId);
    else this.offen.add(memberId);
  }

  merkeEntwurf(memberId, text) {
    if (text) this.entwuerfe.set(memberId, text);
    else this.entwuerfe.delete(memberId);
  }
}
