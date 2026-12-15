// searchableSelectDetailOption.js
// Zeilen mit Detail im Searchable-Select (Kooperation bei „Rechnung anlegen“).
// Eine Option wird zur Detail-Zeile, sobald sie `detail` trägt:
//   detail.titel      Zeile 1, Hauptname (Fallback: label)
//   detail.zusatz     Zeile 1, nach „—“ in Grau (z. B. Kampagne)
//   detail.tags       Zeile 2, höchstens zwei Pillen, der Rest als „+N“
//   detail.wert       rechte Spalte, z. B. „1.200,00 €“; null = „–“; undefined = keine Spalte
//   detail.wertNotiz  Zeile unter dem Wert („netto“, „1.200,00 € offen“)
//   detail.wertTon    'warnung' färbt die Notiz amber
//   detail.feldText   Badge im geschlossenen Feld („1.200,00 € netto“)
//   detail.hinweis    Tooltip der Zeile
//   detail.suchtext   zusätzliche Suchbegriffe (Tags, Preis-Schreibweisen)
// `label` bleibt der Text im Feld und der Suchtext. Er darf sich nicht ändern,
// weil Formulare ihn weiterverwenden (Rechnungsname = Feldtext).
// Entwurf: Paper „Components – Dauer, Auto-Suggest & Auswahl“, Sektion „Auto-Suggest · Kooperation“.

const MAX_TAGS = 2;

export function hatDetail(option) {
  return option?.detail != null && typeof option.detail === 'object';
}

function erzeuge(tag, klasse, text) {
  const el = document.createElement(tag);
  el.className = klasse;
  if (text != null) el.textContent = text;
  return el;
}

function tagReihe(tags) {
  const reihe = erzeuge('div', 'searchable-select-detail-tags');
  tags.slice(0, MAX_TAGS).forEach((tag) => {
    const pille = erzeuge('span', 'searchable-select-detail-tag', tag);
    pille.title = tag;
    reihe.append(pille);
  });
  if (tags.length > MAX_TAGS) {
    const mehr = erzeuge('span', 'searchable-select-detail-tag searchable-select-detail-tag--mehr', `+${tags.length - MAX_TAGS}`);
    mehr.title = tags.slice(MAX_TAGS).join(', ');
    reihe.append(mehr);
  }
  return reihe;
}

function wertSpalte(detail) {
  const spalte = erzeuge('div', 'searchable-select-detail-wert');
  const leer = detail.wert == null;
  spalte.append(erzeuge('div', `searchable-select-detail-betrag${leer ? ' is-leer' : ''}`, leer ? '–' : detail.wert));
  if (detail.wertNotiz) {
    const warnung = detail.wertTon === 'warnung' ? ' is-warnung' : '';
    spalte.append(erzeuge('div', `searchable-select-detail-notiz${warnung}`, detail.wertNotiz));
  }
  return spalte;
}

// Treffer im Namen fett (Paper: 600). `filter` ist bereits kleingeschrieben.
function mitTreffer(text, filter) {
  const von = filter ? text.toLowerCase().indexOf(filter) : -1;
  if (von < 0 || text.toLowerCase().length !== text.length) return text;
  const bis = von + filter.length;
  const teile = document.createDocumentFragment();
  teile.append(text.slice(0, von), erzeuge('strong', 'searchable-select-detail-treffer', text.slice(von, bis)), text.slice(bis));
  return teile;
}

export function fuelleDetailItem(item, option, filter = '') {
  const detail = option.detail;
  item.classList.add('searchable-select-item--detail');
  if (detail.hinweis) item.title = detail.hinweis;

  const haupt = erzeuge('div', 'searchable-select-detail-main');
  const titel = erzeuge('div', 'searchable-select-detail-titel');
  titel.append(mitTreffer(detail.titel ?? option.label, filter));
  if (detail.zusatz) titel.append(erzeuge('span', 'searchable-select-detail-zusatz', ` — ${detail.zusatz}`));
  haupt.append(titel);
  const tags = (detail.tags || []).filter(Boolean);
  if (tags.length > 0) haupt.append(tagReihe(tags));

  item.append(erzeuge('span', 'searchable-select-detail-haken'), haupt);
  if (detail.wert !== undefined) item.append(wertSpalte(detail));
}

// Preis der gewählten Option als Badge im Feld. Der Feldtext selbst bleibt das
// Label. Die Optionen stehen als JSON am Container (updateDropdownItems).
export function syncWertBadge(container) {
  if (!container) return;
  const wert = container.querySelector('input[type="hidden"]')?.value;
  let optionen = [];
  try { optionen = JSON.parse(container.dataset.options || '[]'); } catch (_) { /* leer */ }
  const gewaehlt = wert ? optionen.find((o) => String(o.value) === String(wert)) : null;
  const text = gewaehlt?.detail?.feldText || '';

  let badge = container.querySelector('.searchable-select-wert-badge');
  if (!text) {
    badge?.remove();
    container.classList.remove('has-wert');
    return;
  }
  if (!badge) {
    badge = erzeuge('span', 'searchable-select-wert-badge');
    container.append(badge);
  }
  badge.textContent = text;
  container.classList.add('has-wert');
}
