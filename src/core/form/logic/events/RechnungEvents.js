import { KampagneUtils } from '../../../../modules/kampagne/KampagneUtils.js';
import { findSignedVertragForKooperation } from '../../../../modules/rechnung/RechnungVertragZuordnung.js';
import { ladeAbrechenbarkeit } from '../../../budget/koopAbrechenbarkeitLaden.js';
import { UPLOAD_FEHLT, RECHNUNG_ERFORDERT_VIDEO_UPLOAD } from '../../../budget/koopVideoUpload.js';
import { formatEuro } from '../../../format.js';

let _debounceTimer = null;

function debounce(fn, ms = 50) {
  return (...args) => {
    clearTimeout(_debounceTimer);
    _debounceTimer = setTimeout(() => fn(...args), ms);
  };
}

const VERTRAG_WARNING_ID = 'rechnung-vertrag-warning';
const DISABLED_WRAPPER_ID = 'rechnung-fields-wrapper';

// Searchable-Selects entfernen das name-Attribut vom <select>; Fallback auf id / data-field-name.
function findSelect(form, name) {
  return form.querySelector(`select[name="${name}"]`)
    || form.querySelector(`select#field-${name}`)
    || form.querySelector(`select[data-field-name="${name}"]`);
}

function showVertragWarning(form, message, titel = 'Kein Vertrag vorhanden') {
  hideVertragWarning(form);

  const banner = document.createElement('div');
  banner.id = VERTRAG_WARNING_ID;
  banner.className = 'notice-box notice-info';
  banner.innerHTML = `
    <strong>${titel}</strong>
    ${message}
  `;

  const koopField = findSelect(form, 'kooperation_id');
  const koopGroup = koopField?.closest('.form-field') || koopField?.closest('.form-row-group');
  if (koopGroup) {
    koopGroup.insertAdjacentElement('afterend', banner);
  } else {
    form.prepend(banner);
  }

  let wrapper = form.querySelector(`#${DISABLED_WRAPPER_ID}`);
  if (!wrapper) {
    wrapper = document.createElement('div');
    wrapper.id = DISABLED_WRAPPER_ID;

    const siblings = [];
    let foundKoop = false;
    for (const child of Array.from(form.children)) {
      if (child === koopGroup || child.id === VERTRAG_WARNING_ID) {
        foundKoop = true;
        continue;
      }
      if (foundKoop) siblings.push(child);
    }
    siblings.forEach(el => wrapper.appendChild(el));
    form.appendChild(wrapper);
  }
  wrapper.classList.add('rechnung-form-disabled');

  const submitBtn = form.querySelector('button[type="submit"]');
  if (submitBtn) submitBtn.disabled = true;
}

function hideVertragWarning(form) {
  const existing = document.getElementById(VERTRAG_WARNING_ID);
  if (existing) existing.remove();

  const wrapper = form.querySelector(`#${DISABLED_WRAPPER_ID}`);
  if (wrapper) {
    wrapper.classList.remove('rechnung-form-disabled');
  }

  const submitBtn = form.querySelector('button[type="submit"]');
  if (submitBtn) submitBtn.disabled = false;
}

// === Restbetrag-Hinweis (ADR 0004/0015) ===
// Zeigt bei teilfakturierten Kooperationen den noch abrechenbaren Betrag und
// warnt weich, wenn die eingegebene Rechnung ihn uebersteigt. Blockiert nie.
const RESTBETRAG_HINWEIS_ID = 'rechnung-restbetrag-hinweis';
const KSK_HINWEIS_ID = 'rechnung-ksk-hinweis';
const ABRECHNUNG_HINWEIS_ID = 'rechnung-abrechnung-hinweis';

function placeNotice(form, { id, className, anchorEl, html, nodes }) {
  form.querySelector(`#${id}`)?.remove();
  const banner = document.createElement('div');
  banner.id = id;
  banner.className = className;
  if (nodes) banner.append(...nodes);
  else banner.innerHTML = html;
  const group = anchorEl?.closest('.form-field') || anchorEl?.closest('.form-row-group');
  if (group) group.insertAdjacentElement('afterend', banner);
  else form.prepend(banner);
}

function abrechnungHinweisAus(kampagne) {
  const details = kampagne?.auftrag?.auftrag_details;
  const row = Array.isArray(details) ? details[0] : details;
  return row?.abrechnung_hinweis;
}

function removeRestbetragHinweis(form) {
  form.querySelector(`#${RESTBETRAG_HINWEIS_ID}`)?.remove();
}

function updateRestbetragHinweis(form, abrechenbarkeit, { nettoInput, nettoSteuerfreiInput }) {
  removeRestbetragHinweis(form);
  if (!abrechenbarkeit || abrechenbarkeit.soll <= 0) return;

  // Nur das Honorar zaehlt gegen den Restbetrag — der KSK-Selbstzahler-
  // Aufschlag ist ein separates Konto (ADR 0015, Entscheid Marc 30.09.2026).
  const eingegeben = (parseFloat(nettoInput?.value) || 0)
    + (parseFloat(nettoSteuerfreiInput?.value) || 0);
  const { soll, fakturiert, rest, anzahlRechnungen } = abrechenbarkeit;

  const ueber = eingegeben - rest;
  const istUeberschreitung = eingegeben > 0 && ueber > 0.005;
  // Ohne vorherige Rechnung und ohne Ueberschreitung gibt es nichts zu sagen.
  if (!istUeberschreitung && anzahlRechnungen === 0) return;

  const koopField = findSelect(form, 'kooperation_id');
  if (istUeberschreitung) {
    placeNotice(form, {
      id: RESTBETRAG_HINWEIS_ID,
      className: 'notice-box notice-warning',
      anchorEl: koopField,
      html: `
        <strong>Restbetrag überschritten</strong>
        Diese Rechnung übersteigt den noch abrechenbaren Betrag um ${formatEuro(ueber)}
        (Soll: ${formatEuro(soll)}, bereits fakturiert: ${formatEuro(fakturiert)}).
        Speichern ist trotzdem möglich — bitte Betrag und Kooperation prüfen.
      `
    });
  } else {
    placeNotice(form, {
      id: RESTBETRAG_HINWEIS_ID,
      className: 'notice-box notice-info',
      anchorEl: koopField,
      html: `
        <strong>Teilrechnung</strong>
        Bereits fakturiert: ${formatEuro(fakturiert)} von ${formatEuro(soll)} ·
        Noch abrechenbar: ${formatEuro(Math.max(rest, 0))}
      `
    });
  }
}

// === KSK-Warnungen (ADR 0015, Entscheid Marc 30.09.2026) ===
// Der KSK-Selbstzahler-Aufschlag ist ein separates Konto. Zwei weiche
// Warnungen gegen Doppelzahlung: KSK auf einer Nicht-Selbstzahler-
// Kooperation, und KSK, die auf einer frueheren Rechnung derselben
// Kooperation schon abgerechnet wurde. Blockiert nie. Das Feld bleibt
// immer sichtbar, sonst koennte die erste Warnung nie feuern.
// kskSelbstzahler: true/false sobald eine Kooperation gewaehlt ist, null
// solange keine gewaehlt ist (dann ist nichts pruefbar).
function updateKskHinweis(form, { kskSelbstzahler, fakturiertKsk }, kskInput) {
  form.querySelector(`#${KSK_HINWEIS_ID}`)?.remove();
  const eingegeben = parseFloat(kskInput?.value) || 0;
  if (eingegeben <= 0 || !kskInput) return;

  const warnungen = [];
  if (kskSelbstzahler === false) {
    warnungen.push('Diese Kooperation ist nicht als KSK-Selbstzahler markiert — die KSK zahlen wir normalerweise direkt an die Künstlersozialkasse, nicht an den Creator.');
  }
  if ((fakturiertKsk || 0) > 0) {
    warnungen.push(`KSK wurde für diese Kooperation bereits abgerechnet (${formatEuro(fakturiertKsk)}) — nicht doppelt berechnen.`);
  }
  if (!warnungen.length) return;

  placeNotice(form, {
    id: KSK_HINWEIS_ID,
    className: 'notice-box notice-warning',
    anchorEl: kskInput,
    html: `<strong>KSK prüfen</strong>${warnungen.join('<br>')}`
  });
}

// === Abrechnungshinweis des Auftrags (ADR 0015) ===
// Freitext in den Auftragsdetails, z.B. die Juniper-Regelung. Wird beim
// Anlegen der Rechnung eingeblendet, damit die Regelung nicht verstaubt.
function updateAbrechnungHinweis(form, hinweis) {
  form.querySelector(`#${ABRECHNUNG_HINWEIS_ID}`)?.remove();
  const text = (hinweis || '').trim();
  if (!text) return;

  const strong = document.createElement('strong');
  strong.textContent = 'Abrechnungshinweis zum Auftrag';
  const span = document.createElement('span');
  span.textContent = text;
  const koopField = findSelect(form, 'kooperation_id');
  placeNotice(form, {
    id: ABRECHNUNG_HINWEIS_ID,
    className: 'notice-box notice-info',
    anchorEl: koopField,
    nodes: [strong, span]
  });
}

// Wiederverwendbare Berechnungslogik fuer USt/Brutto — wird auch von RechnungContractingEvents importiert.
// zusatzBruttoToggle: optional, schaltet Zusatzkosten in den Brutto-Modus (durchlaufender Posten
// inkl. USt — es wird keine weitere USt auf die Zusatzkosten berechnet).
// nettoSteuerfreiInput: optional, steuerfreier Netto-Anteil (0% USt) — wird zum Brutto addiert,
// aber nie besteuert. Skonto wirkt proportional auch auf diesen Anteil.
export function berechneRechnungFromInputs({ nettoInput, nettoSteuerfreiInput, zusatzInput, kskInput, skontoToggle, ustAktivToggle, ustProzentInput, zusatzBruttoToggle, nettoGesamtInput, bruttoVorSkontoInput, skontoBetragInput, nettoNachSkontoInput, ustBetragInput, bruttoInput }) {
  const netto = parseFloat(nettoInput?.value) || 0;
  const nettoSteuerfrei = parseFloat(nettoSteuerfreiInput?.value) || 0;
  const zusatz = parseFloat(zusatzInput?.value) || 0;
  // KSK-Selbstzahler-Aufschlag: verhaelt sich wie der Nettobetrag
  // (Teil des Entgelts, USt-pflichtig, wird mitskontiert)
  const ksk = parseFloat(kskInput?.value) || 0;
  const hatSkonto = skontoToggle?.checked || false;
  const zusatzIstBrutto = zusatzBruttoToggle?.checked || false;
  const ustAktiv = ustAktivToggle ? ustAktivToggle.checked : true;
  if (!ustAktiv && ustProzentInput) ustProzentInput.value = '0';
  else if (ustAktiv && ustProzentInput && (parseFloat(ustProzentInput.value) || 0) === 0) ustProzentInput.value = '19';
  const ustProzent = ustAktiv ? (parseFloat(ustProzentInput?.value) || 0) : 0;
  const ustRate = ustProzent / 100;

  let nettoGesamt, bruttoVorSkonto, skontoBetrag, nettoNachSkonto, ustBetrag, brutto;

  const skontoFaktor = hatSkonto ? 0.97 : 1;
  const steuerfreiNachSkonto = nettoSteuerfrei * skontoFaktor;

  if (zusatzIstBrutto) {
    // Brutto-Modus: Zusatzkosten enthalten bereits USt, Rechnungs-USt nur auf die Leistung (+KSK).
    // Skonto (3%) wirkt auf Leistung + KSK + Zusatzkosten + steuerfreien Anteil.
    const leistung = netto + ksk;
    nettoGesamt = leistung + nettoSteuerfrei;
    bruttoVorSkonto = leistung * (1 + ustRate) + nettoSteuerfrei + zusatz;
    skontoBetrag = hatSkonto ? (leistung + nettoSteuerfrei + zusatz) * 0.03 : 0;
    const nettoLeistungNachSkonto = leistung * skontoFaktor;
    const zusatzNachSkonto = zusatz * skontoFaktor;
    nettoNachSkonto = nettoLeistungNachSkonto + steuerfreiNachSkonto;
    ustBetrag = nettoLeistungNachSkonto * ustRate;
    brutto = nettoLeistungNachSkonto + ustBetrag + steuerfreiNachSkonto + zusatzNachSkonto;
  } else {
    // Netto-Modus (Standard): Zusatzkosten netto, USt auf Leistung + KSK + Zusatzkosten,
    // steuerfreier Anteil bleibt unbesteuert.
    const taxable = netto + zusatz + ksk;
    nettoGesamt = taxable + nettoSteuerfrei;
    bruttoVorSkonto = taxable * (1 + ustRate) + nettoSteuerfrei;
    skontoBetrag = hatSkonto ? nettoGesamt * 0.03 : 0;
    const taxableNachSkonto = taxable * skontoFaktor;
    nettoNachSkonto = nettoGesamt - skontoBetrag;
    ustBetrag = taxableNachSkonto * ustRate;
    brutto = taxableNachSkonto + ustBetrag + steuerfreiNachSkonto;
  }

  if (nettoGesamtInput) nettoGesamtInput.value = nettoGesamt.toFixed(2);
  if (bruttoVorSkontoInput) bruttoVorSkontoInput.value = bruttoVorSkonto.toFixed(2);
  if (skontoBetragInput) skontoBetragInput.value = skontoBetrag.toFixed(2);
  if (nettoNachSkontoInput) nettoNachSkontoInput.value = nettoNachSkonto.toFixed(2);
  if (ustBetragInput) ustBetragInput.value = ustBetrag.toFixed(2);
  if (bruttoInput) bruttoInput.value = brutto.toFixed(2);
}

// Progressive Disclosure fuer den steuerfreien Betrag: Das Feld ist im Normalfall
// (eine Steuerlogik pro Rechnung) ausgeblendet und wird erst per Klick auf
// "+ Steuerfreien Betrag hinzufuegen" eingeblendet. Bei bereits gesetztem Wert
// (Edit-Mode) bleibt es direkt sichtbar. Wird auch von RechnungContractingEvents genutzt.
export function setupSteuerfreiDisclosure(nettoSteuerfreiInput) {
  if (!nettoSteuerfreiInput) return;
  const fieldEl = nettoSteuerfreiInput.closest('.form-field');
  if (!fieldEl) return;

  // Wenn das Feld allein in einer Row-Gruppe steht, die ganze Gruppe verstecken
  const rowEl = fieldEl.closest('.form-row-group');
  const wrapper = (rowEl && rowEl.querySelectorAll('.form-field').length === 1) ? rowEl : fieldEl;

  const hatWert = (parseFloat(nettoSteuerfreiInput.value) || 0) > 0;
  if (hatWert) return;

  const hiddenClass = wrapper.classList.contains('form-row-group') ? 'form-row-group--hidden' : 'form-field--hidden';
  wrapper.classList.add(hiddenClass);

  const toggleBtn = document.createElement('button');
  toggleBtn.type = 'button';
  toggleBtn.className = 'steuerfrei-disclosure-btn';
  toggleBtn.textContent = '+ Steuerfreien Betrag (0% USt) hinzufügen';
  wrapper.insertAdjacentElement('beforebegin', toggleBtn);

  toggleBtn.addEventListener('click', () => {
    wrapper.classList.remove(hiddenClass);
    toggleBtn.remove();
    nettoSteuerfreiInput.focus();
  });
}

// Land fuer die Rechnung aus der Creator-Adresse ableiten:
// abweichende Rechnungsadresse gewinnt, sonst Lieferadresse, sonst leer.
export function resolveCreatorRechnungsland(creator) {
  if (!creator) return '';
  if (creator.rechnungsadresse_abweichend) {
    const billing = (creator.rechnungsadresse_land || '').trim();
    if (billing) return billing;
  }
  return (creator.lieferadresse_land || '').trim();
}

/**
 * Finalisiert submitData vor dem Speichern einer Rechnung.
 * Stellt sicher, dass ust_prozent korrekt aus dem Toggle abgeleitet wird
 * und alle berechneten Felder konsistent sind.
 * Muss nach collectSubmitData/FormData-Auslesen aufgerufen werden.
 */
export function finalizeRechnungSubmitData(form, submitData) {
  const ustAktivToggle = form.querySelector('input[name="ust_aktiv"]');
  const ustProzentInput = form.querySelector('input[name="ust_prozent"]');
  const skontoToggle = form.querySelector('input[name="skonto"]');

  const ustAktiv = ustAktivToggle ? ustAktivToggle.checked : true;
  const rawProzent = parseFloat(ustProzentInput?.value);
  submitData.ust_prozent = ustAktiv ? (Number.isFinite(rawProzent) && rawProzent > 0 ? rawProzent : 19) : 0;

  // Berechnete Felder aus dem Formular übernehmen (berechneRechnung() lief bereits via Event-Listener)
  const readField = (name) => {
    const el = form.querySelector(`input[name="${name}"]`);
    const v = parseFloat(el?.value);
    return Number.isFinite(v) ? v : null;
  };
  submitData.ust_betrag = readField('ust_betrag');
  submitData.bruttobetrag = readField('bruttobetrag');
  // KSK-Selbstzahler-Aufschlag (readonly-Feld, aus Kooperation prefilled)
  const kskBetragValue = readField('ksk_betrag');
  if (kskBetragValue !== null) submitData.ksk_betrag = kskBetragValue;

  // Checkboxen/Toggles die FormData evtl. nicht enthält (unchecked)
  if (skontoToggle) submitData.skonto = skontoToggle.checked;
  const geprueftToggle = form.querySelector('input[name="geprueft"]');
  if (geprueftToggle) submitData.geprueft = geprueftToggle.checked;
  const schlussrechnungToggle = form.querySelector('input[name="ist_schlussrechnung"]');
  if (schlussrechnungToggle) submitData.ist_schlussrechnung = schlussrechnungToggle.checked;
  const kskToggle = form.querySelector('input[name="ksk_pflichtig"]');
  if (kskToggle) submitData.ksk_pflichtig = kskToggle.checked;
  const zusatzBruttoToggle = form.querySelector('input[name="zusatzkosten_brutto"]');
  if (zusatzBruttoToggle) submitData.zusatzkosten_brutto = zusatzBruttoToggle.checked;

  // UI-only Feld entfernen
  delete submitData.ust_aktiv;

  // Safety-Net: Ein leeres Vertrag-Dropdown darf eine bestehende Verknuepfung nie
  // ueberschreiben. Leeres/null vertrag_id aus submitData entfernen, statt es auf null
  // zu setzen. Bewusstes Aendern auf einen anderen Vertrag bleibt moeglich (Wert != leer).
  if (submitData.vertrag_id === '' || submitData.vertrag_id === null || submitData.vertrag_id === undefined) {
    delete submitData.vertrag_id;
  }

  // Gleiches Safety-Net fuer unternehmen_id (NOT NULL) und auftrag_id: leere Werte
  // aus readonly/searchable Hidden-Inputs duerfen bestehende FKs nicht nullen.
  ['unternehmen_id', 'auftrag_id'].forEach(key => {
    if (submitData[key] === '' || submitData[key] === null || submitData[key] === undefined) {
      delete submitData[key];
    }
  });
}

export async function setup(form, ctx) {
  const koopSelect = findSelect(form, 'kooperation_id');
  if (!koopSelect || !window.supabase) return;

  const isEditMode = form.dataset.isEditMode === 'true';

  const unternehmenField = findSelect(form, 'unternehmen_id');
  const auftragField = findSelect(form, 'auftrag_id');
  const creatorField = findSelect(form, 'creator_id');
  const kampagneField = findSelect(form, 'kampagne_id');
  const videoInput = form.querySelector('input[name="videoanzahl"]');
  const nettoInput = form.querySelector('input[name="nettobetrag"]');
  const nettoSteuerfreiInput = form.querySelector('input[name="nettobetrag_steuerfrei"]');
  setupSteuerfreiDisclosure(nettoSteuerfreiInput);
  const zusatzInput = form.querySelector('input[name="zusatzkosten"]');
  const kskInput = form.querySelector('input[name="ksk_betrag"]');
  const ustProzentInput = form.querySelector('input[name="ust_prozent"]');
  const ustAktivToggle = form.querySelector('input[name="ust_aktiv"]');
  const bruttoInput = form.querySelector('input[name="bruttobetrag"]');
  const landInput = form.querySelector('input[name="land"]');

  // Abrechenbarkeit der aktuell gewaehlten Kooperation (null im Edit-Mode
  // bzw. solange keine Kooperation gewaehlt ist)
  let aktuelleAbrechenbarkeit = null;
  // Tri-State: null = keine Kooperation gewaehlt (nichts pruefbar)
  let aktuelleKoopKskSelbstzahler = null;

  // Im Edit-Modus: Kooperation + abhängige Selects komplett sperren
  if (isEditMode) {
    const lockField = (selectEl) => {
      if (!selectEl) return;
      selectEl.disabled = true;
      const container = selectEl.parentNode.querySelector('.searchable-select-container');
      if (container) {
        const input = container.querySelector('.searchable-select-input');
        if (input) {
          input.setAttribute('disabled', 'true');
          input.classList.add('is-disabled');
        }
      }
    };
    lockField(koopSelect);
    lockField(unternehmenField);
    lockField(auftragField);
    lockField(creatorField);
    lockField(kampagneField);
  }

  // Original Placeholder speichern für Reset
  [unternehmenField, auftragField, creatorField, kampagneField].forEach(field => {
    if (field) {
      const container = field.parentNode.querySelector('.searchable-select-container');
      if (container) {
        const input = container.querySelector('.searchable-select-input');
        if (input && input.placeholder) {
          field.setAttribute('data-original-placeholder', input.placeholder);
        }
      }
    }
  });

  const fillSelect = (selectEl, value, label) => {
    if (!selectEl) return;
    
    selectEl.innerHTML = '';
    const opt = document.createElement('option');
    opt.value = value || '';
    opt.textContent = label || '—';
    selectEl.appendChild(opt);
    selectEl.value = value || '';
    selectEl.disabled = true;
    
    const container = selectEl.parentNode.querySelector('.searchable-select-container');
    if (container) {
      const input = container.querySelector('.searchable-select-input');
      if (input) {
        input.value = label || '';
        if (selectEl.getAttribute('data-readonly') === 'true') {
          input.setAttribute('disabled', 'true');
          input.classList.add('is-disabled');
        }
        if (input.hasAttribute('data-was-required')) {
          if (value && value.trim() !== '') {
            input.setCustomValidity('');
          } else {
            input.setCustomValidity('Dieses Feld ist erforderlich.');
          }
        }
      }
    }
    
    const hidden = document.getElementById(`${selectEl.id}-hidden`);
    if (hidden) hidden.value = value || '';
  };

  const onKoopChange = async () => {
    const koopId = koopSelect.value;
    if (!koopId) {
      hideVertragWarning(form);
      aktuelleAbrechenbarkeit = null;
      aktuelleKoopKskSelbstzahler = null;
      removeRestbetragHinweis(form);
      updateAbrechnungHinweis(form, null);
      const fieldsToReset = [
        { field: auftragField, placeholder: 'Auftrag wird automatisch gesetzt' },
        { field: unternehmenField, placeholder: 'Unternehmen wird automatisch gesetzt' },
        { field: kampagneField, placeholder: 'Kampagne wird automatisch gesetzt' },
        { field: creatorField, placeholder: 'Creator wird automatisch gesetzt' }
      ];
      
      fieldsToReset.forEach(({ field, placeholder }) => {
        if (field) {
          field.innerHTML = '<option value="">—</option>';
          field.value = '';
          const container = field.parentNode.querySelector('.searchable-select-container');
          if (container) {
            const input = container.querySelector('.searchable-select-input');
            if (input) {
              input.value = '';
              input.placeholder = placeholder;
            }
          }
          const hidden = document.getElementById(`${field.id}-hidden`);
          if (hidden) hidden.value = '';
        }
      });
      
      if (videoInput) videoInput.value = '';
      if (nettoInput) nettoInput.value = '';
      if (nettoSteuerfreiInput) nettoSteuerfreiInput.value = '';
      if (zusatzInput) zusatzInput.value = '';
      if (kskInput) kskInput.value = '';
      if (bruttoInput) bruttoInput.value = '';
      if (ustAktivToggle) ustAktivToggle.checked = true;
      if (ustProzentInput) ustProzentInput.value = '19';
      if (landInput) landInput.value = '';
      
      return;
    }

    const { data: koop, error } = await window.supabase
      .from('kooperationen')
      .select('id, name, unternehmen_id, kampagne_id, einkaufspreis_netto, einkaufspreis_gesamt, einkaufspreis_zusatzkosten, ksk_selbstzahler, ksk_betrag, videoanzahl, creator_id')
      .eq('id', koopId)
      .single();
    if (error) {
      console.error('❌ Fehler beim Laden der Kooperation:', error);
      return;
    }

    const sperren = (message, titel) => {
      aktuelleAbrechenbarkeit = null;
      aktuelleKoopKskSelbstzahler = null;
      removeRestbetragHinweis(form);
      updateAbrechnungHinweis(form, null);
      showVertragWarning(form, message, titel);
    };

    // Vertrag-Prefilter: prüfen ob finaler Vertrag vorhanden
    const vertragCheck = await findSignedVertragForKooperation(koopId);
    if (!vertragCheck.ok) {
      sperren(vertragCheck.message);
      return;
    }

    // Abrechenbarkeit der Kooperation bestimmen (ADR 0004/0015): gestellte
    // Rechnungen + Video-EK laden, Restbetrag fuer Prefill und Warnung.
    // Fehlendes Video sperrt nur, solange RECHNUNG_ERFORDERT_VIDEO_UPLOAD an ist.
    try {
      const { abrechenbarkeit, mitUpload } = await ladeAbrechenbarkeit(window.supabase, [koop]);
      if (RECHNUNG_ERFORDERT_VIDEO_UPLOAD && !mitUpload.has(koopId)) {
        sperren(UPLOAD_FEHLT.text, UPLOAD_FEHLT.titel);
        return;
      }
      aktuelleAbrechenbarkeit = abrechenbarkeit.get(koopId) || null;
    } catch (e) {
      console.warn('⚠️ Abrechenbarkeit konnte nicht bestimmt werden:', e);
      if (RECHNUNG_ERFORDERT_VIDEO_UPLOAD) {
        sperren('Der Video-Upload konnte nicht geprüft werden. Bitte die Kooperation erneut wählen.', UPLOAD_FEHLT.titel);
        return;
      }
      aktuelleAbrechenbarkeit = null;
    }
    hideVertragWarning(form);

    // Parallele Queries: Unternehmen, Kampagne+Auftrag, Creator
    const [unternehmenResult, kampagneResult, creatorResult] = await Promise.all([
      koop?.unternehmen_id
        ? window.supabase.from('unternehmen').select('id, firmenname').eq('id', koop.unternehmen_id).single()
        : Promise.resolve({ data: null }),
      koop?.kampagne_id
        ? window.supabase.from('kampagne').select('id, kampagnenname, eigener_name, auftrag_id, auftrag:auftrag_id(id, auftragsname, auftrag_details(abrechnung_hinweis))').eq('id', koop.kampagne_id).single()
        : Promise.resolve({ data: null }),
      koop?.creator_id
        ? window.supabase.from('creator').select('id, vorname, nachname, umsatzsteuerpflichtig, ksk_selbstzahler, lieferadresse_land, rechnungsadresse_abweichend, rechnungsadresse_land').eq('id', koop.creator_id).single()
        : Promise.resolve({ data: null })
    ]);

    // Selbstzahler gilt, wenn Kooperation ODER Creator-Stammdaten es sagen —
    // das Creator-Flag wirkt so auch fuer Kooperationen, die vor dem Flag
    // angelegt wurden.
    aktuelleKoopKskSelbstzahler = koop?.ksk_selbstzahler === true
      || creatorResult.data?.ksk_selbstzahler === true;

    // Unternehmen setzen
    const unternehmenLabel = unternehmenResult.data?.firmenname || '';
    fillSelect(unternehmenField, koop?.unternehmen_id || '', unternehmenLabel);

    // Kampagne + Auftrag setzen
    let auftragsId = null;
    let auftragsName = '';
    let kampName = '';

    if (kampagneResult.data) {
      kampName = KampagneUtils.getDisplayName(kampagneResult.data);
      auftragsId = kampagneResult.data.auftrag_id || null;
      auftragsName = kampagneResult.data.auftrag?.auftragsname || '';
    }

    if (kampagneField) {
      const kampLabel = kampName || (koop?.kampagne_id ? 'Unbenannte Kampagne' : '');
      fillSelect(kampagneField, koop?.kampagne_id || '', kampLabel);
    }
    fillSelect(auftragField, auftragsId, auftragsName || (auftragsId ? 'Unbenannter Auftrag' : ''));

    // Abrechnungshinweis aus den Auftragsdetails einblenden (z.B. Juniper-Regelung)
    updateAbrechnungHinweis(form, abrechnungHinweisAus(kampagneResult.data));

    if (!auftragsId && auftragField) {
      const container = auftragField.parentNode.querySelector('.searchable-select-container');
      if (container) {
        const input = container.querySelector('.searchable-select-input');
        if (input) {
          input.value = '';
          input.placeholder = 'Kein Auftrag verknüpft - bitte Kampagne prüfen';
        }
      }
    }

    // Creator setzen + USt-Satz ableiten
    if (creatorField) {
      const creatorData = creatorResult.data;
      const creatorId = creatorData?.id || null;
      const creatorLabel = creatorData ? `${creatorData.vorname || ''} ${creatorData.nachname || ''}`.trim() : '';
      const isUstPflichtig = creatorData?.umsatzsteuerpflichtig !== false;
      if (ustAktivToggle) {
        ustAktivToggle.checked = isUstPflichtig;
      }
      if (ustProzentInput) {
        ustProzentInput.value = String(isUstPflichtig ? 19 : 0);
      }
      if (landInput) {
        landInput.value = resolveCreatorRechnungsland(creatorData);
      }
      fillSelect(creatorField, creatorId, creatorLabel);
    } else {
      if (ustAktivToggle) ustAktivToggle.checked = true;
      if (ustProzentInput) ustProzentInput.value = '19';
      if (landInput) landInput.value = '';
    }

    // Videoanzahl + Beträge aus Kooperation
    if (videoInput) videoInput.value = koop?.videoanzahl || '';
    const hatRechnungen = (aktuelleAbrechenbarkeit?.anzahlRechnungen || 0) > 0;
    if (hatRechnungen) {
      // Folgerechnung: Restbetrag vorbefuellen (inkl. evtl. offenem
      // KSK-Aufschlag — rechnerisch verhaelt er sich wie Netto). Zusatzkosten
      // und KSK-Feld nicht erneut vorschlagen, sie stehen typischerweise auf
      // der ersten Rechnung; der Mitarbeiter korrigiert anhand des PDFs.
      const rest = Math.max(aktuelleAbrechenbarkeit.rest, 0);
      if (nettoInput) nettoInput.value = rest ? rest.toFixed(2) : '';
      if (zusatzInput) zusatzInput.value = '';
      if (kskInput) kskInput.value = '';
    } else {
      const netto = parseFloat(koop?.einkaufspreis_netto || 0) || 0;
      const zusatz = parseFloat(koop?.einkaufspreis_zusatzkosten || 0) || 0;
      const ksk = koop?.ksk_selbstzahler ? (parseFloat(koop?.ksk_betrag) || 0) : 0;
      const brutto = (koop?.einkaufspreis_gesamt != null) ? koop.einkaufspreis_gesamt : (netto + zusatz + ksk);
      if (nettoInput) nettoInput.value = netto ? String(netto) : '';
      if (zusatzInput) zusatzInput.value = zusatz ? String(zusatz) : '';
      if (kskInput) kskInput.value = ksk ? String(ksk) : '';
      if (bruttoInput) bruttoInput.value = isNaN(brutto) ? '' : String(brutto);
    }
    berechneRechnung();

    // Signal fuer die PDF-Auslesung (ADR 0016): nach deren Kooperations-
    // Uebernahme gewinnen die PDF-Werte den Prefill zurueck.
    form.dispatchEvent(new CustomEvent('rechnung:koop-prefilled', { detail: { koopId } }));
  };

  // === Live-Berechnung für UST, Skonto und Brutto ===
  const skontoToggle = form.querySelector('input[name="skonto"]');
  const zusatzBruttoToggle = form.querySelector('input[name="zusatzkosten_brutto"]');
  const nettoGesamtInput = form.querySelector('input[name="netto_gesamt"]');
  const bruttoVorSkontoInput = form.querySelector('input[name="brutto_vor_skonto"]');
  const skontoBetragInput = form.querySelector('input[name="skonto_betrag"]');
  const nettoNachSkontoInput = form.querySelector('input[name="netto_nach_skonto"]');
  const ustBetragInput = form.querySelector('input[name="ust_betrag"]');

  const berechneRechnung = () => {
    berechneRechnungFromInputs({
      nettoInput, nettoSteuerfreiInput, zusatzInput, kskInput, skontoToggle,
      ustAktivToggle, ustProzentInput, zusatzBruttoToggle,
      nettoGesamtInput, bruttoVorSkontoInput,
      skontoBetragInput, nettoNachSkontoInput,
      ustBetragInput, bruttoInput
    });
    // Restbetrag-Hinweis laeuft mit (im Edit-Mode ist aktuelleAbrechenbarkeit
    // null und der Hinweis damit ein No-Op)
    updateRestbetragHinweis(form, aktuelleAbrechenbarkeit, { nettoInput, nettoSteuerfreiInput });
    updateKskHinweis(form, {
      kskSelbstzahler: aktuelleKoopKskSelbstzahler,
      fakturiertKsk: aktuelleAbrechenbarkeit?.fakturiertKsk || 0
    }, kskInput);
  };

  const debouncedBerechne = debounce(berechneRechnung, 50);
  
  // Event-Listener für Berechnung (immer binden, auch im Edit-Mode)
  if (nettoInput) nettoInput.addEventListener('input', debouncedBerechne);
  if (nettoSteuerfreiInput) nettoSteuerfreiInput.addEventListener('input', debouncedBerechne);
  if (zusatzInput) zusatzInput.addEventListener('input', debouncedBerechne);
  if (kskInput) kskInput.addEventListener('input', debouncedBerechne);
  if (skontoToggle) skontoToggle.addEventListener('change', berechneRechnung);
  if (zusatzBruttoToggle) zusatzBruttoToggle.addEventListener('change', berechneRechnung);
  if (ustProzentInput) {
    ustProzentInput.addEventListener('input', debouncedBerechne);
    ustProzentInput.addEventListener('change', berechneRechnung);
  }
  if (ustAktivToggle) {
    ustAktivToggle.addEventListener('change', berechneRechnung);
  }

  // === BUG-FIX: Im Edit-Mode NICHT onKoopChange aufrufen (überschreibt Rechnungswerte) ===
  if (!isEditMode) {
    koopSelect.addEventListener('change', onKoopChange);
    
    if (!koopSelect.value) {
      setTimeout(() => onKoopChange(), 100);
    }
    onKoopChange();
  } else {
    // Edit-Mode: ust_aktiv Toggle aus gespeichertem ust_prozent ableiten (0 = aus, >0 = an)
    if (ustAktivToggle && ustProzentInput) {
      const gespeichertProzent = parseFloat(ustProzentInput.value) || 0;
      ustAktivToggle.checked = gespeichertProzent > 0;
    }
  }
  
  // Initiale Berechnung aus gespeicherten Werten (auch im Edit-Mode)
  setTimeout(() => {
    berechneRechnung();
  }, 200);
}
