// inlineFormatEmphasis.js
// Stern-Laeufe zu Fett/Kursiv verschachteln. Ein Lauf darf gleichzeitig
// schliessen und oeffnen, damit **Hallo *Welt*** und *Hallo **Welt***
// dasselbe Wort fett und kursiv tragen, ohne dass die Marker ineinanderlaufen.

function istWs(ch) {
  return ch === ' ' || ch === '\n' || ch === '\t' || ch === '\r' || ch === '\f' || ch === '\u00a0';
}

export function sternLauf(raw, i, start, end) {
  let j = i + 1;
  while (j < end && raw[j] === '*') j += 1;
  const prevWs = i === start || istWs(raw[i - 1]);
  const nextWs = j === end || istWs(raw[j]);
  const isoliert = prevWs && nextWs;
  return {
    start: i,
    end: j,
    remaining: j - i,
    usedOpen: 0,
    usedClose: 0,
    canOpen: !nextWs || isoliert,
    canClose: !prevWs || isoliert
  };
}

function naechsterOpener(delims, bis) {
  for (let i = bis - 1; i >= 0; i -= 1) {
    const d = delims[i];
    if (d.canOpen && d.remaining > 0) return d;
  }
  return null;
}

// 3+3 wird innen kursiv und aussen fett (<strong><em>), damit ***text*** bleibt.
function verbrauch(offen, zu) {
  if (offen >= 2 && zu >= 2 && (offen % 2 === 0 || zu % 2 === 0)) return 2;
  if (offen >= 1 && zu >= 1) return 1;
  return 0;
}

function nimmOpener(delim, use) {
  const end = delim.end - delim.usedOpen;
  delim.usedOpen += use;
  delim.remaining -= use;
  return { start: end - use, end };
}

function nimmCloser(delim, use) {
  const start = delim.start + delim.usedClose;
  delim.usedClose += use;
  delim.remaining -= use;
  return { start, end: start + use };
}

function paare(delims) {
  const matches = [];
  for (let ci = 0; ci < delims.length; ci += 1) {
    const closer = delims[ci];
    while (closer.canClose && closer.remaining > 0) {
      const opener = naechsterOpener(delims, ci);
      if (!opener || closer.start <= opener.end) break;
      const use = verbrauch(opener.remaining, closer.remaining);
      if (!use || opener.remaining < use || closer.remaining < use) break;
      const o = nimmOpener(opener, use);
      const c = nimmCloser(closer, use);
      matches.push({
        type: use === 2 ? 'bold' : 'italic',
        openStart: o.start,
        openEnd: o.end,
        closeStart: c.start,
        closeEnd: c.end
      });
    }
  }
  return matches;
}

function liegtIn(match, start, end) {
  return match.openStart >= start && match.closeEnd <= end;
}

function umschliesst(aussen, innen) {
  return aussen.openStart <= innen.openStart && aussen.closeEnd >= innen.closeEnd
    && (aussen.openStart < innen.openStart || aussen.closeEnd > innen.closeEnd);
}

function atomInMatch(atom, match) {
  return atom.start >= match.openEnd && atom.end <= match.closeStart;
}

function baue(start, end, matches, atoms) {
  const hier = matches.filter((m) => liegtIn(m, start, end));
  const direkt = hier.filter((m) => !hier.some((anderes) => umschliesst(anderes, m)));
  const stuecke = [
    ...atoms.filter((a) => a.start >= start && a.end <= end && !hier.some((m) => atomInMatch(a, m))),
    ...direkt
  ].sort((a, b) => (a.openStart ?? a.start) - (b.openStart ?? b.start));

  const tokens = [];
  let cursor = start;
  for (const stueck of stuecke) {
    const von = stueck.openStart ?? stueck.start;
    if (von < cursor) continue;
    if (cursor < von) tokens.push({ type: 'text', start: cursor, end: von });
    if (stueck.openStart != null) {
      tokens.push({
        type: stueck.type,
        start: stueck.openStart,
        contentStart: stueck.openEnd,
        contentEnd: stueck.closeStart,
        end: stueck.closeEnd,
        children: baue(stueck.openEnd, stueck.closeStart, matches, atoms)
      });
      cursor = stueck.closeEnd;
    } else {
      tokens.push(stueck);
      cursor = stueck.end;
    }
  }
  if (cursor < end) tokens.push({ type: 'text', start: cursor, end });
  return tokens.filter((t) => t.type !== 'text' || t.start < t.end);
}

export function baueEmphasis(start, end, delims, atoms) {
  return baue(start, end, paare(delims), atoms);
}
