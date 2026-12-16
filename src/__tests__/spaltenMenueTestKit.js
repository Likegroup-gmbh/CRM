// Bausteine für Tests am Spalten-Menü: Auslöser, Zeilen lesen, Checkbox schalten, Griff ziehen.

/** Asynchron, sonst ruft sich der gsap-Ticker der Menü-Animation endlos selbst auf. */
export function stubAnimationFrame(vi) {
  vi.stubGlobal('requestAnimationFrame', (cb) => setTimeout(() => cb(Date.now()), 0));
  vi.stubGlobal('cancelAnimationFrame', (id) => clearTimeout(id));
}

export function ausloeser(id = 'btn-spalten') {
  const button = document.createElement('button');
  button.type = 'button';
  button.id = id;
  document.body.appendChild(button);
  return button;
}

export function menueRoot() {
  return document.querySelector('.spalten-menue-portal .spalten-menue');
}

export function zeilenIds() {
  return [...document.querySelectorAll('.spalten-menue__zeile')].map(row => row.dataset.spalte);
}

export function zeilenLabels() {
  return [...document.querySelectorAll('.spalten-menue__name')].map(el => el.textContent.trim());
}

export function checkbox(id) {
  return [...document.querySelectorAll('[data-spalte-toggle]')].find(input => input.dataset.spalteToggle === id) || null;
}

export function schalte(id, sichtbar) {
  const input = checkbox(id);
  input.checked = sichtbar;
  input.dispatchEvent(new Event('change', { bubbles: true }));
  return input;
}

export function zeile(id) {
  return [...document.querySelectorAll('.spalten-menue__zeile')].find(row => row.dataset.spalte === id) || null;
}

/** Zeile `quelle` am Griff vor `ziel` ziehen. */
export function zieh(quelle, ziel) {
  const griff = quelle.querySelector('[data-spalte-griff]');
  griff.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
  const dataTransfer = { effectAllowed: '', dropEffect: '', setData() {}, setDragImage() {} };
  const feuer = (type, target) => {
    const event = new Event(type, { bubbles: true, cancelable: true });
    event.dataTransfer = dataTransfer;
    target.dispatchEvent(event);
  };
  feuer('dragstart', quelle);
  feuer('dragover', ziel);
  feuer('dragend', quelle);
}

/**
 * Spaltenpflege im Speicher, Aufrufe in `aufrufe`.
 * @param {{ spalten?: object[], typen?: string[], ebenen?: object[]|null, kundeFuellt?: boolean, fehler?: string }} [cfg]
 */
export function fakePflege({ spalten = [], typen = ['text', 'comment', 'link', 'date', 'boolean', 'dropdown', 'number', 'upload'], ebenen = null, kundeFuellt = false, fehler = null } = {}) {
  const aufrufe = [];
  let naechste = 0;
  const pruefe = (art) => { if (fehler === art) throw new Error(art); };
  const pflege = {
    typen,
    ebenen,
    kundeFuellt,
    spalten,
    aufrufe,
    spalte: (id) => spalten.find(col => col.id === id) || null,
    async anlegen(daten) {
      aufrufe.push(['anlegen', daten]);
      pruefe('anlegen');
      const col = { id: `neu-${++naechste}`, ...daten, _dropdownOptions: [] };
      spalten.push(col);
      return col;
    },
    async speichern(id, patch) {
      aufrufe.push(['speichern', id, patch]);
      pruefe('speichern');
      Object.assign(pflege.spalte(id), patch);
    },
    async loeschen(id) {
      aufrufe.push(['loeschen', id]);
      pruefe('loeschen');
      spalten.splice(spalten.findIndex(col => col.id === id), 1);
    },
    optionApi: (spalteId) => ({
      hinzufuegen: async (label) => {
        aufrufe.push(['option+', spalteId, label]);
        pruefe('option');
        return { id: `opt-${++naechste}`, label, position: 999 };
      },
      loeschen: async (id) => { aufrufe.push(['option-', id]); },
      aendern: async (id, patch) => { aufrufe.push(['option~', id, patch]); }
    })
  };
  return pflege;
}

export function tippe(feld, wert) {
  feld.value = wert;
  feld.dispatchEvent(new Event('input', { bubbles: true }));
}

export function enter(feld) {
  feld.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
}

export function formularFeld(name) {
  return document.querySelector(`.spalten-formular [data-formular="${name}"]`);
}

export async function warte(runden = 8) {
  for (let i = 0; i < runden; i += 1) await Promise.resolve();
}
