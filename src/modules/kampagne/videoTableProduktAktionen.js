// videoTableProduktAktionen.js
// Klicks und Schalter der Produkt-Spalte: Drawer öffnen, "versendet" setzen, Verknüpfung lösen.

import { produktLoesen, produktVersendetSetzen } from './kooperationProdukte.js';
import { openProduktHinzufuegenDrawer } from '../produkt/ProduktHinzufuegenDrawer.js';

function findeKoop(t, koopId) {
  return t.kooperationen.find(k => k.id === koopId) || null;
}

function findeLink(t, linkId) {
  for (const koop of t.kooperationen) {
    const link = (koop._produkte || []).find(l => l.id === linkId);
    if (link) return { koop, link };
  }
  return null;
}

function oeffneDrawer(t, koopId) {
  const koop = findeKoop(t, koopId);
  if (!koop) return;
  openProduktHinzufuegenDrawer({
    kooperationId: koop.id,
    unternehmenId: koop.kampagne?.unternehmen?.id || t.kampagneInfo?.unternehmenId || null,
    markeId: koop.kampagne?.marke?.id || null,
    briefingId: koop.briefing_id || null,
    verknuepftIds: (koop._produkte || []).map(l => l.produkt_id),
    onDone: (link) => {
      koop._produkte = [...(koop._produkte || []).filter(l => l.id !== link.id), link];
      t.refilter();
    },
    onAusgelesen: () => window.toastSystem?.show('Produktdaten aus dem Shop übernommen', 'success')
  });
}

async function loesen(t, linkId) {
  const treffer = findeLink(t, linkId);
  if (!treffer) return;
  const name = treffer.link.produkt?.name || 'Produkt';
  if (!window.confirm(`„${name}" von dieser Kooperation lösen? Das Produkt bleibt im Produktbestand.`)) return;
  try {
    await produktLoesen(linkId);
    treffer.koop._produkte = treffer.koop._produkte.filter(l => l.id !== linkId);
    t.refilter();
  } catch (error) {
    console.error('Produkt nicht gelöst:', error);
    window.toastSystem?.show('Verknüpfung konnte nicht gelöst werden', 'error');
  }
}

async function versendet(t, input) {
  const treffer = findeLink(t, input.dataset.linkId);
  if (!treffer) return;
  const an = input.checked;
  input.disabled = true;
  try {
    const row = await produktVersendetSetzen(treffer.link.id, an);
    Object.assign(treffer.link, row);
  } catch (error) {
    console.error('Versendet nicht gespeichert:', error);
    input.checked = !an;
    window.toastSystem?.show('„Versendet" konnte nicht gespeichert werden', 'error');
  } finally {
    input.disabled = false;
  }
}

/** @returns {boolean} ob der Klick zur Produkt-Spalte gehörte */
export function produktKlick(t, e) {
  const hinzufuegen = e.target.closest('[data-action="produkt-hinzufuegen"]');
  if (hinzufuegen) {
    e.preventDefault();
    oeffneDrawer(t, hinzufuegen.dataset.kooperationId);
    return true;
  }
  const loesenBtn = e.target.closest('[data-action="produkt-loesen"]');
  if (loesenBtn) {
    e.preventDefault();
    void loesen(t, loesenBtn.dataset.linkId);
    return true;
  }
  return false;
}

/** @returns {boolean} ob die Änderung zur Produkt-Spalte gehörte */
export function produktAenderung(t, e) {
  if (e.target.dataset?.action !== 'produkt-versendet') return false;
  void versendet(t, e.target);
  return true;
}
