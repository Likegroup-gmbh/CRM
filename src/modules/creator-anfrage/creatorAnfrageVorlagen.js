// Texte der Creator-Anfrage: je Modus (Anfrage, Nachfassen) und Empfängertyp
// (Creator, Management) eine Vorlage mit Betreff und Text. Bearbeiten direkt im Drawer.
// Standardvorlagen sind über RLS gesperrt; "Als Standard" merkt sich die Wahl je Person.

import { escapeHtml } from '../../core/format.js';
import { renderFilterSelect } from '../../core/filters/FilterSelect.js';
import { mailVariablen, PLATZHALTER, renderText } from '../../../supabase/functions/_shared/creator-anfrage/regeln.ts';
import { MODUS_NACHFASSEN } from './creatorAnfrageEmpfaenger.js';

const VORLAGE_FELDER = 'id, name, betreff, body, empfaenger_typ, is_standard, is_shared, created_by, dokument_typ';
const TYP_LABEL = { creator: 'An Creator', management: 'An Management' };

export function dokumentTyp(modus) {
  return modus === MODUS_NACHFASSEN ? 'creator_nachfassen' : 'creator_anfrage';
}

function standardKey(modus, typ) {
  return `creatorAnfrage.standard.${dokumentTyp(modus)}.${typ}.${window.currentUser?.id || 'anon'}`;
}

export async function ladeVorlagen(db) {
  const { data, error } = await db
    .from('mailvorlage')
    .select(VORLAGE_FELDER)
    .in('dokument_typ', ['creator_anfrage', 'creator_nachfassen'])
    .order('is_standard', { ascending: false })
    .order('name');
  if (error) throw error;
  return data || [];
}

export class AnfrageTexte {
  constructor({ db, vorlagen = [] }) {
    this.db = db;
    this.vorlagen = vorlagen;
    this.texte = {};
    this.neuOffen = false;
  }

  _key(modus, typ) {
    return `${modus}:${typ}`;
  }

  vorlagenFuer(modus, typ) {
    const dok = dokumentTyp(modus);
    return this.vorlagen.filter((v) => v.dokument_typ === dok && (!v.empfaenger_typ || v.empfaenger_typ === typ));
  }

  standardFuer(modus, typ) {
    const liste = this.vorlagenFuer(modus, typ);
    let eigen = null;
    try { eigen = localStorage.getItem(standardKey(modus, typ)); } catch { /* privat */ }
    return liste.find((v) => v.id === eigen) || liste.find((v) => v.is_standard) || liste[0] || null;
  }

  text(modus, typ) {
    const key = this._key(modus, typ);
    if (!this.texte[key]) {
      const vorlage = this.standardFuer(modus, typ);
      this.texte[key] = { vorlageId: vorlage?.id || null, betreff: vorlage?.betreff || '', body: vorlage?.body || '' };
    }
    return this.texte[key];
  }

  setze(modus, typ, patch) {
    Object.assign(this.text(modus, typ), patch);
  }

  waehleVorlage(modus, typ, vorlageId) {
    const vorlage = this.vorlagen.find((v) => v.id === vorlageId);
    if (!vorlage) return;
    this.texte[this._key(modus, typ)] = { vorlageId: vorlage.id, betreff: vorlage.betreff || '', body: vorlage.body || '' };
  }

  _aktuelleVorlage(modus, typ) {
    return this.vorlagen.find((v) => v.id === this.text(modus, typ).vorlageId) || null;
  }

  eigeneVorlage(vorlage) {
    return Boolean(vorlage && !vorlage.is_standard && vorlage.created_by && vorlage.created_by === window.currentUser?.id);
  }

  istGeaendert(modus, typ) {
    const text = this.text(modus, typ);
    const vorlage = this._aktuelleVorlage(modus, typ);
    return !vorlage || vorlage.betreff !== text.betreff || vorlage.body !== text.body;
  }

  async speichern(modus, typ) {
    const vorlage = this._aktuelleVorlage(modus, typ);
    if (!this.eigeneVorlage(vorlage)) throw new Error('Nur eigene Vorlagen lassen sich überschreiben');
    const { betreff, body } = this.text(modus, typ);
    const { data, error } = await this.db
      .from('mailvorlage')
      .update({ betreff, body })
      .eq('id', vorlage.id)
      .select(VORLAGE_FELDER)
      .single();
    if (error) throw error;
    Object.assign(vorlage, data);
  }

  async alsNeue(modus, typ, { name, geteilt }) {
    const { betreff, body } = this.text(modus, typ);
    if (!name?.trim()) throw new Error('Name der Vorlage fehlt');
    if (!betreff.trim() || !body.trim()) throw new Error('Betreff und Text ausfüllen');
    const { data, error } = await this.db
      .from('mailvorlage')
      .insert({
        name: name.trim(),
        betreff,
        body,
        empfaenger_typ: typ,
        dokument_typ: dokumentTyp(modus),
        is_shared: Boolean(geteilt),
        created_by: window.currentUser?.id || null,
      })
      .select(VORLAGE_FELDER)
      .single();
    if (error) throw error;
    this.vorlagen.push(data);
    this.setze(modus, typ, { vorlageId: data.id });
    return data;
  }

  alsStandard(modus, typ) {
    const vorlageId = this.text(modus, typ).vorlageId;
    if (!vorlageId) return;
    try { localStorage.setItem(standardKey(modus, typ), vorlageId); } catch { /* privat */ }
  }

  /** Klartext der ersten Mail dieses Typs, so wie sie rausgeht. */
  vorschau(modus, typ, mail, basis) {
    if (!mail) return null;
    const vars = mailVariablen(mail, basis);
    const text = this.text(modus, typ);
    return { an: mail.email, name: mail.name, betreff: renderText(text.betreff, vars), body: renderText(text.body, vars) };
  }

  /** Optionen für den Umschalter An Creator / An Management, mit der Zahl der Mails je Typ. */
  reiterOptionen(zaehler) {
    return ['creator', 'management'].map((typ) => ({ value: typ, label: `${TYP_LABEL[typ]} (${zaehler[typ] || 0})` }));
  }

  renderPanel(modus, typ, vorschau) {
    const text = this.text(modus, typ);
    const liste = this.vorlagenFuer(modus, typ);
    const aktuell = this._aktuelleVorlage(modus, typ);
    const geaendert = this.istGeaendert(modus, typ);
    const optionen = liste.map((v) => ({
      value: v.id,
      label: `${v.name}${v.is_standard ? ' (Standard)' : ''}${v.is_shared && !v.is_standard ? ' · geteilt' : ''}`,
    }));
    const platzhalter = PLATZHALTER.filter((p) => typ === 'management' || p !== 'creator_liste');
    return `
      <div class="anschreiben-vorlage-row">
        <span class="creator-anfrage-vorlage" data-vorlage-select>${renderFilterSelect({
          id: 'creator-anfrage-vorlage',
          label: 'Vorlage',
          type: 'select',
          noEmpty: true,
          emptyLabel: 'Keine Vorlage',
          portal: true,
        }, text.vorlageId || '', optionen)}</span>
        <button type="button" class="mdc-btn mdc-btn--secondary mdc-btn--sm" data-action="vorlage-speichern"
          ${this.eigeneVorlage(aktuell) && geaendert ? '' : 'disabled'} title="Änderungen in diese Vorlage schreiben">Speichern</button>
        <button type="button" class="mdc-btn mdc-btn--secondary mdc-btn--sm" data-action="vorlage-neu-toggle">Als neue</button>
        <button type="button" class="mdc-btn mdc-btn--secondary mdc-btn--sm" data-action="vorlage-standard"
          ${aktuell ? '' : 'disabled'} title="Diese Vorlage beim nächsten Mal vorbelegen">Als Standard</button>
      </div>
      <div class="creator-anfrage-neu" data-vorlage-neu${this.neuOffen ? '' : ' hidden'}>
        <input type="text" class="input input--sm" data-vorlage-name maxlength="80" placeholder="Name der Vorlage">
        <label class="creator-anfrage-neu__geteilt"><input type="checkbox" data-vorlage-geteilt checked> Für alle</label>
        <button type="button" class="mdc-btn mdc-btn--sm" data-action="vorlage-neu-speichern">Anlegen</button>
      </div>
      <input type="text" class="input creator-anfrage-betreff" data-betreff maxlength="200" value="${escapeHtml(text.betreff)}" placeholder="Betreff">
      <textarea class="input" data-body rows="9">${escapeHtml(text.body)}</textarea>
      <p class="anschreiben-hint">Platzhalter: ${platzhalter.map((p) => `{{${p}}}`).join(' ')}. Der Antwort-Button mit dem Briefing hängt automatisch an.</p>
      ${vorschau ? `
        <details class="creator-anfrage-vorschau">
          <summary>Vorschau für ${escapeHtml(vorschau.name)} (${escapeHtml(vorschau.an)})</summary>
          <p class="creator-anfrage-vorschau__betreff">${escapeHtml(vorschau.betreff)}</p>
          <pre class="creator-anfrage-vorschau__text">${escapeHtml(vorschau.body)}</pre>
        </details>` : ''}`;
  }
}
