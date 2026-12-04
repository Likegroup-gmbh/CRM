// inlineFormatEdit.js
// Formatierung auf dem Raw-String erkennen, umschalten und in Laeufe zerlegen.

import { istHighlightFarbe } from './highlightFarben.js';
import { istSichereLinkUrl, parseTokens } from './inlineFormatParser.js';

// ---------- Detect / Toggle auf dem Token-Baum ----------

function laeufe(raw, opts) {
  const { text, tokens } = parseTokens(raw, opts);
  const runs = [];
  const walk = (list, fmt) => {
    for (const t of list) {
      if (t.type === 'text') {
        if (t.end > t.start) runs.push({ ...fmt, text: text.slice(t.start, t.end), rawStart: t.start, rawEnd: t.end });
        continue;
      }
      if (t.type === 'code') {
        runs.push({
          ...fmt, code: true, text: text.slice(t.contentStart, t.contentEnd), rawStart: t.contentStart, rawEnd: t.contentEnd
        });
        continue;
      }
      const next = { ...fmt };
      if (t.type === 'bold' || t.type === 'bolditalic') next.bold = true;
      if (t.type === 'italic' || t.type === 'bolditalic') next.italic = true;
      if (t.type === 'highlight') next.highlight = t.farbe || true;
      if (t.type === 'link') next.href = t.href;
      walk(t.children || [], next);
    }
  };
  walk(tokens, {});
  return runs;
}

function schnitt(run, von, bis, mark) {
  const a = von - run.rawStart;
  return { ...run, text: run.text.slice(a, bis - run.rawStart), rawStart: von, rawEnd: bis, mark };
}

/**
 * Ob die sichtbaren Zeichen der Auswahl [start, end) fett bzw. kursiv sind.
 * Teilauswahl in einem bereits formatierten Wort zaehlt mit, nicht nur der
 * Fall, in dem die Marker direkt an der Auswahl kleben.
 */
export function detectInlineFormat(raw, start, end, opts) {
  const text = String(raw ?? '');
  if (start > end) [start, end] = [end, start];
  let bold = null;
  let italic = null;
  for (const run of laeufe(text, opts)) {
    if (!run.text || run.code || run.rawEnd <= start || run.rawStart >= end) continue;
    bold = bold === null ? !!run.bold : bold && !!run.bold;
    italic = italic === null ? !!run.italic : italic && !!run.italic;
  }
  return { bold: !!bold, italic: !!italic };
}

/**
 * Fett/Kursiv auf die Auswahl legen oder abwaehlen. Die Auswahl darf nur
 * einen Teil eines schon formatierten Stuecks treffen: gemeinsames Format
 * bleibt aussen, das neue kommt innen dazu. Rueckgabe: neuer String plus
 * Offsets auf den Inhalt ohne Marker.
 */
export function toggleInlineFormat(raw, start, end, format, opts) {
  if (format === 'highlight') return toggleHighlight(raw, start, end);
  const text = String(raw ?? '');
  if (format !== 'bold' && format !== 'italic') return { text, start, end };
  if (start > end) [start, end] = [end, start];
  if (start === end) return { text, start, end };

  const teile = [];
  let getroffen = false;
  for (const run of laeufe(text, opts)) {
    if (!run.text || run.rawEnd <= start || run.rawStart >= end) {
      teile.push(run);
      continue;
    }
    const von = Math.max(run.rawStart, start);
    const bis = Math.min(run.rawEnd, end);
    if (run.rawStart < von) teile.push(schnitt(run, run.rawStart, von, false));
    teile.push(schnitt(run, von, bis, true));
    getroffen = true;
    if (bis < run.rawEnd) teile.push(schnitt(run, bis, run.rawEnd, false));
  }
  const ziele = teile.filter((run) => run.mark && !run.code && run.text);
  if (!getroffen || !ziele.length) return { text, start, end };
  const an = ziele.every((run) => run[format]);
  for (const run of ziele) run[format] = !an;
  const geschrieben = schreibeLaeufe(teile);
  return { text: geschrieben.text, start: geschrieben.start ?? start, end: geschrieben.end ?? end };
}

// ---------- Erweitert: Highlight und Link (Token-basiert) ----------

/** Token des Typs, in dessen Inhalt die Auswahl liegt (oder das sie genau umfasst). */
function findeToken(list, type, start, end) {
  for (const t of list) {
    if (t.type === 'text') continue;
    if (t.type === type) {
      const innen = t.contentStart <= start && end <= t.contentEnd;
      const genau = start === t.start && end === t.end;
      if (innen || genau) return t;
    }
    if (t.start <= start && end <= t.end && t.children?.length) {
      const tiefer = findeToken(t.children, type, start, end);
      if (tiefer) return tiefer;
    }
  }
  return null;
}

/** Highlight und Link an der Auswahl (nur erweitertes Markdown). */
export function detectErweitert(raw, start, end) {
  if (start > end) [start, end] = [end, start];
  const { tokens } = parseTokens(raw, { erweitert: true });
  const link = findeToken(tokens, 'link', start, end);
  return {
    highlight: Boolean(findeToken(tokens, 'highlight', start, end)),
    farbe: findeToken(tokens, 'highlight', start, end)?.farbe || '',
    link: link?.href || ''
  };
}

/** Highlight-Token samt Markern entfernen; Auswahl-Offsets wandern mit. */
function entferneHighlight(text, t, start, end) {
  const offen = t.contentStart - t.start;
  const neu = text.slice(0, t.start) + text.slice(t.contentStart, t.contentEnd) + text.slice(t.end);
  const shift = (s) => {
    if (s <= t.start) return s;
    if (s >= t.end) return s - offen - 2;
    if (s >= t.contentEnd) return t.contentEnd - offen;
    if (s >= t.contentStart) return s - offen;
    return t.start;
  };
  return { text: neu, start: shift(start), end: shift(end) };
}

function toggleHighlight(raw, start, end) {
  const { text, tokens } = parseTokens(raw, { erweitert: true });
  if (start > end) [start, end] = [end, start];
  if (start === end) return { text, start, end };
  const t = findeToken(tokens, 'highlight', start, end);
  if (t) return entferneHighlight(text, t, start, end);
  const neu = `${text.slice(0, start)}==${text.slice(start, end)}==${text.slice(end)}`;
  return { text: neu, start: start + 2, end: end + 2 };
}

/**
 * Farbige Hervorhebung auf die Auswahl legen. Liegt die Auswahl in einem
 * Highlight: andere Farbe -> umfaerben, gleiche Farbe oder leere farbe -> entfernen.
 * Ohne Highlight und mit farbe: umschliessen. Rueckgabe wie toggleInlineFormat.
 */
export function setzeHighlightFarbe(raw, start, end, farbe) {
  const { text, tokens } = parseTokens(raw, { erweitert: true });
  if (start > end) [start, end] = [end, start];
  if (start === end) return { text, start, end };
  const id = istHighlightFarbe(farbe) ? farbe : '';
  const t = findeToken(tokens, 'highlight', start, end);
  if (t) {
    if (!id || t.farbe === id) return entferneHighlight(text, t, start, end);
    const offen = `=={${id}}`;
    const delta = offen.length - (t.contentStart - t.start);
    const neu = text.slice(0, t.start) + offen + text.slice(t.contentStart);
    const min = t.start + offen.length;
    const max = t.contentEnd + delta;
    const shift = (s) => Math.min(Math.max(s + delta, min), max);
    return { text: neu, start: shift(start), end: shift(end) };
  }
  if (!id) return { text, start, end };
  const offen = `=={${id}}`;
  const neu = `${text.slice(0, start)}${offen}${text.slice(start, end)}==${text.slice(end)}`;
  return { text: neu, start: start + offen.length, end: end + offen.length };
}

/**
 * Link auf die Auswahl setzen, aendern oder (url leer) entfernen.
 * Rueckgabe wie toggleInlineFormat; die Offsets umfassen das Label.
 */
export function setzeLink(raw, start, end, url) {
  const { text, tokens } = parseTokens(raw, { erweitert: true });
  if (start > end) [start, end] = [end, start];
  const href = String(url ?? '').trim();
  const t = findeToken(tokens, 'link', start, end);
  if (t) {
    const label = text.slice(t.contentStart, t.contentEnd);
    if (!href) {
      const neu = text.slice(0, t.start) + label + text.slice(t.end);
      return { text: neu, start: t.start, end: t.start + label.length };
    }
    if (!istSichereLinkUrl(href)) return { text, start, end };
    const neu = `${text.slice(0, t.contentEnd)}](${href})${text.slice(t.end)}`;
    return { text: neu, start: t.contentStart, end: t.contentEnd };
  }
  if (start === end || !href || !istSichereLinkUrl(href)) return { text, start, end };
  const neu = `${text.slice(0, start)}[${text.slice(start, end)}](${href})${text.slice(end)}`;
  return { text: neu, start: start + 1, end: end + 1 };
}

/**
 * Text-Laeufe mit Format-Flags, z.B. fuer das PDF.
 * @returns {Array<{ text: string, bold?: boolean, italic?: boolean, code?: boolean, highlight?: boolean, href?: string }>}
 */
export function inlineMdRuns(raw, opts = { erweitert: true }) {
  const { text, tokens } = parseTokens(raw, opts);
  const runs = [];
  const push = (value, fmt) => {
    if (!value) return;
    const last = runs[runs.length - 1];
    const gleich = last && ['bold', 'italic', 'code', 'highlight', 'href']
      .every((k) => (last[k] || false) === (fmt[k] || false));
    if (gleich) last.text += value;
    else runs.push({ ...fmt, text: value });
  };
  const walk = (list, fmt) => {
    for (const t of list) {
      if (t.type === 'text') { push(text.slice(t.start, t.end), fmt); continue; }
      if (t.type === 'code') { push(text.slice(t.contentStart, t.contentEnd), { ...fmt, code: true }); continue; }
      const next = { ...fmt };
      if (t.type === 'bold' || t.type === 'bolditalic') next.bold = true;
      if (t.type === 'italic' || t.type === 'bolditalic') next.italic = true;
      if (t.type === 'highlight') next.highlight = t.farbe || true;
      if (t.type === 'link') next.href = t.href;
      walk(t.children, next);
    }
  };
  walk(tokens, {});
  return runs;
}

/** Sichtbarer Text ohne Marker. */
export function inlineMdText(raw, opts = { erweitert: true }) {
  return inlineMdRuns(raw, opts).map((r) => r.text).join('');
}

function oeffneEm(art) {
  return art === 'bold' ? '**' : '*';
}

/** Markdown aus Laeufen. Gemeinsames Fett/Kursiv bleibt offen, damit
 *  benachbarte Formate nicht als `****` zusammenkleben. */
function schreibeLaeufe(runs) {
  let out = '';
  let em = [];
  let shell = { href: '', highlight: false, code: false };
  let bereit = false;
  let start = null;
  let end = null;

  const closeEm = () => {
    for (let i = em.length - 1; i >= 0; i -= 1) out += oeffneEm(em[i]);
    em = [];
  };
  const closeShell = () => {
    if (shell.code) out += '`';
    closeEm();
    if (shell.highlight) out += '==';
    if (shell.href) out += `](${shell.href})`;
    shell = { href: '', highlight: false, code: false };
  };
  const syncEm = (bold, italic) => {
    const next = [];
    for (const art of em) {
      if ((art === 'bold' && bold) || (art === 'italic' && italic)) next.push(art);
      else break;
    }
    for (let i = em.length - 1; i >= next.length; i -= 1) out += oeffneEm(em[i]);
    if (bold && !next.includes('bold')) { out += '**'; next.push('bold'); }
    if (italic && !next.includes('italic')) { out += '*'; next.push('italic'); }
    em = next;
  };

  for (const run of runs || []) {
    if (!run.text) continue;
    const href = run.href || '';
    const highlight = run.highlight || false;
    const code = !!run.code;
    const gleich = bereit && shell.href === href && shell.highlight === highlight && shell.code === code;
    if (!gleich) {
      if (bereit) closeShell();
      if (href) out += '[';
      if (highlight) out += `==${typeof highlight === 'string' ? `{${highlight}}` : ''}`;
      if (code) out += '`';
      shell = { href, highlight, code };
      em = [];
      if (!code) syncEm(!!run.bold, !!run.italic);
    } else if (!code) {
      syncEm(!!run.bold, !!run.italic);
    }
    bereit = true;
    if (run.mark && start == null) start = out.length;
    out += run.text;
    if (run.mark) end = out.length;
  }
  if (bereit) closeShell();
  return { text: out, start, end };
}

/** Laeufe zurueck nach Markdown. */
export function runsZuMd(runs) {
  return schreibeLaeufe(runs).text;
}

/**
 * Teilt an einem sichtbaren Offset in zwei gueltige Markdown-Strings
 * (Enter mitten in einem Absatz). Offene Formatierung wird links
 * geschlossen und rechts neu geoeffnet.
 */
export function teileInlineMd(raw, sichtbarerOffset, opts = { erweitert: true }) {
  const runs = inlineMdRuns(raw, opts);
  const links = [];
  const rechts = [];
  let pos = 0;
  for (const run of runs) {
    const ende = pos + run.text.length;
    if (ende <= sichtbarerOffset) links.push(run);
    else if (pos >= sichtbarerOffset) rechts.push(run);
    else {
      const cut = sichtbarerOffset - pos;
      links.push({ ...run, text: run.text.slice(0, cut) });
      rechts.push({ ...run, text: run.text.slice(cut) });
    }
    pos = ende;
  }
  return [runsZuMd(links), runsZuMd(rechts)];
}
