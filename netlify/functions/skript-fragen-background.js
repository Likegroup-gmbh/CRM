// Netlify Background Function: Rueckfragen VOR der Skript-Generierung
// (Slot-Filling, "Grill Me"). Die pending Assistant-Message in
// skript_chat_messages IST der Job (wie beim Editor-Chat):
//   pending -> running -> fertig    (weitere Frage-Runde)
//                      -> vorschlag (alles geklaert -> UI zeigt "Jetzt generieren")
//                      -> error
// Der inhaltliche Leitfaden liegt editierbar in
// _shared/prompts/skript-rueckfragen.md und wird zur Laufzeit geladen.

const fs = require('fs');
const path = require('path');
const { callClaude, extractJson, MODELS } = require('./_shared/anthropic');
const { loadContext, buildKontextText, cap, KONTEXT_MAX } = require('./_shared/skript-context');
const { fmtMasterBlock, MASTER_BEREICH_LABELS } = require('./_shared/skript-master');
const { vertragBlock } = require('./_shared/skript-vertrag');
const { withSkriptHandler } = require('./_shared/skript-handler');
const { starteKiRequest } = require('./_shared/ki-log');
const {
  beansprucheNachricht, autorisiereSkript, istNachrichtAbgebrochen,
  schreibeNachricht, markiereNachrichtFehler, sichereNachrichtAbgeschlossen
} = require('./_shared/skript-auftrag');
const { setThinking } = require('./_shared/thinking');
const { verlaufZuMessages } = require('./_shared/chat-verlauf');
const { logPrompt } = require('./_shared/prompt-log');
const {
  ladePersonaOptionen, personaOffenBlock, gueltigePersonaId, setzePersonaAmSkript
} = require('./_shared/skript-persona');
const { gueltigerBereich, bereichVomStub, setzeBereichAmSkript } = require('./_shared/skript-bereich');

// Erzwungener Tool-Call: strukturell garantiertes JSON statt Text-Parsing
const FRAGEN_TOOL = {
  name: 'rueckfrage_abgeben',
  description: 'Gibt die naechste Rueckfragen-Runde oder die Abschluss-Zusammenfassung strukturiert ab.',
  input_schema: {
    type: 'object',
    properties: {
      nachricht: { type: 'string', description: 'Nachricht an den User (Deutsch, locker, kurz)' },
      fertig: { type: 'boolean', description: 'true, wenn alle kritischen Punkte geklaert sind' },
      persona_id: {
        type: ['string', 'null'],
        description: 'Nur wenn der Block PERSONA DIESES SKRIPTS offen ist und der User eindeutig gewaehlt hat: die ID aus der Liste. Sonst null.'
      },
      bereich: {
        type: ['string', 'null'],
        description: 'Nur wenn der BEREICH DIESES SKRIPTS unbekannt ist und der User ihn eindeutig genannt hat: '
          + 'owned_social, paid_creator_ads oder influencer_marketing. Sonst null.'
      }
    },
    required: ['nachricht', 'fertig']
  }
};

// ---------------------------------------------------------------------------
// Leitfaden aus Markdown-Datei (mehrere Kandidaten, da esbuild __dirname
// verschieben kann; included_files in netlify.toml liefert die Datei mit aus)
// ---------------------------------------------------------------------------
const LEITFADEN_FALLBACK = 'Interviewe den Mitarbeiter zu allen offenen Punkten dieses Skript-Auftrags, '
  + 'bis ihr ein gemeinsames Verstaendnis erreicht habt. Wenn eine Frage durch die vorliegenden '
  + 'CRM-Daten beantwortbar ist, beantworte sie selbst aus den Daten, statt sie zu stellen. '
  + 'Wichtigster Punkt: der CTA - erfinde NIE einen Registrierungs- oder Kaufweg, sondern frag nach. '
  + 'Maximal 2 Fragen pro Runde.';

function leitfadenOhneMaster(text) {
  return String(text || '')
    .replace('Master-Regelwerk, ', '')
    .replace('aus dem Master-Regelwerk', 'aus Video-Idee und Briefing');
}

function ladeLeitfaden(masterAktiv = true) {
  const kandidaten = [
    path.resolve(__dirname, '_shared/prompts/skript-rueckfragen.md'),
    path.resolve(__dirname, '../../netlify/functions/_shared/prompts/skript-rueckfragen.md'),
    path.resolve(process.cwd(), 'netlify/functions/_shared/prompts/skript-rueckfragen.md')
  ];
  for (const p of kandidaten) {
    try {
      const text = fs.readFileSync(p, 'utf8');
      return masterAktiv ? text : leitfadenOhneMaster(text);
    } catch (_) { /* naechsten Kandidaten versuchen */ }
  }
  console.warn('[skript-fragen] Leitfaden-Datei nicht gefunden, nutze Fallback');
  return masterAktiv ? LEITFADEN_FALLBACK : leitfadenOhneMaster(LEITFADEN_FALLBACK);
}

// ---------------------------------------------------------------------------
// Prompt
// ---------------------------------------------------------------------------
/**
 * Bereich als eigener Block (nicht nur Nebensatz in der Rolle). Mischkampagnen
 * (mehrere Kampagnenarten) bekommen den Hinweis, dass nur der Bereich dieses
 * Skripts gilt. Ohne Bereich ist der Bereich die erste Frage.
 */
function bereichBlock(ctx) {
  if (!ctx.bereich) {
    return '# BEREICH DIESES SKRIPTS: unbekannt\n'
      + 'Weder Briefing noch Kampagne legen den Bereich eindeutig fest. '
      + 'Deine ERSTE Frage ist der Bereich: Owned Social (Organic), Paid Creator Ads oder Influencer Marketing. '
      + 'Ohne Bereich kann das Skript nicht generiert werden. Stelle sie vor allen anderen Fragen, '
      + 'ausser der Dialog beantwortet sie schon. Ist die Antwort eindeutig, setze bereich auf '
      + 'owned_social, paid_creator_ads oder influencer_marketing. Solange er offen ist, ist fertig=false.\n\n';
  }
  const label = MASTER_BEREICH_LABELS[ctx.bereich] || ctx.bereich;
  let text = `# BEREICH DIESES SKRIPTS: ${label}\n`
    + 'Das steht fest. Frage nie nach dem Bereich und stelle keine Fragen, die zu einem anderen Bereich gehoeren.\n';
  const arten = Array.isArray(ctx.kampagne?.art_der_kampagne) ? ctx.kampagne.art_der_kampagne : [];
  if (new Set(arten).size > 1) {
    text += 'Die Kampagne umfasst mehrere Arten. Massgeblich fuer dieses Skript ist nur der Bereich oben.\n';
  }
  return `${text}\n`;
}

function buildFragenPrompt(ctx, params, history, { personaOptionen = [] } = {}) {
  const masterAktiv = ctx.masterAktiv !== false;
  // Block 1 (stabil, cachebar): Rolle + Leitfaden
  const bereichLabel = MASTER_BEREICH_LABELS[ctx.bereich] || ctx.bereich || 'unbekannt';
  let stable = 'Du bist ein erfahrener Creative Director fuer Social-Video-Content '
    + 'und bereitest die Generierung eines drehfertigen Konzepts vor '
    + `(Bereich: ${bereichLabel}). `
    + 'BEVOR das Dokument geschrieben wird, klaerst du im Dialog mit einem Mitarbeiter alle offenen Punkte. '
    + 'Du schreibst in dieser Phase KEIN Skript und KEIN Konzept.\n';
  if (masterAktiv) stable += fmtMasterBlock(ctx.master);
  stable += '\n# LEITFADEN FUER DIE RUECKFRAGEN\n' + ladeLeitfaden(masterAktiv);

  // Block 2 (variabel): Kontext (inkl. Campaign-Briefing) + bisheriger Dialog
  let task = bereichBlock(ctx);
  task += personaOffenBlock(personaOptionen);
  task += '# VORLIEGENDE CRM-DATEN ZU DIESEM AUFTRAG\n';
  task += buildKontextText(ctx, params) || '(keine Daten vorhanden)\n';

  task += '\n# AUFGABE\n';
  task += history.some((h) => h.rolle === 'user')
    ? 'Werte die Antworten des Users aus. Pruefe anhand des Leitfadens, ob noch kritische Punkte offen sind.\n'
    : 'Das ist die erste Runde. Pruefe den Auftrag anhand des Leitfadens auf kritische Luecken.\n';

  task += '\n# AUSGABEFORMAT\nAntworte AUSSCHLIESSLICH ueber das Tool "rueckfrage_abgeben" '
    + `(Felder: nachricht, fertig${personaOptionen.length ? ', persona_id' : ''}${ctx.bereich ? '' : ', bereich'}).\n`
    + 'Regeln:\n'
    + '- Innerhalb der Texte typografische Anfuehrungszeichen (\u201e\u2026\u201c) statt gerader (") verwenden.\n'
    + '- fertig=false: nachricht enthaelt deine naechste(n) Rueckfrage(n) (max. 2, die wichtigste zuerst).\n'
    + '- fertig=true: alle kritischen Punkte sind geklaert (oder es gab nichts zu klaeren). '
    + 'nachricht fasst in 1-2 Saetzen zusammen, was du aus den Antworten mitnimmst, und sagt, dass du bereit bist.\n'
    + '- Stelle KEINE Frage, deren Antwort bereits im CAMPAIGN-BRIEFING, in den CRM-Daten oder im bisherigen Dialog steht.\n'
    + '- Steht im CRM-Kontext eine Creator-Sektion mit status "zugewiesen", ist der Creator final: '
    + 'keine Frage zum Creator-Status und keine creatorunabhaengige Fassung anbieten.';
  task += vertragBlock(ctx.bereich, { masterAktiv });

  return {
    stable,
    task,
    messages: verlaufZuMessages(history, {
      task,
      format: (row) => {
        if (!row?.inhalt) return null;
        const role = row.rolle === 'user' ? 'user' : 'assistant';
        const content = cap(row.inhalt, KONTEXT_MAX.userText).trim();
        return content ? { role, content } : null;
      }
    })
  };
}

// ---------------------------------------------------------------------------
// Handler
// ---------------------------------------------------------------------------
// Als benannte Funktion + Export, damit Tests die Logik ohne den
// Auth-Wrapper (withSkriptHandler) aufrufen koennen.
async function verarbeiteRueckfrage({ supabase, user, payload }) {
  const { messageId } = payload;
  if (!messageId) return { statusCode: 400, body: 'messageId fehlt' };

  // Fehler-Update mit Pruefung/Retry; ueberschreibt weder Abbruch noch fertiges Ergebnis
  const fail = (msg) => markiereNachrichtFehler(supabase, messageId, msg);

  let ki = null;
  let geclaimt = false;

  try {
    const { data: message } = await supabase.from('skript_chat_messages')
      .select('*').eq('id', messageId).single();
    if (!message) return { statusCode: 404, body: 'Message nicht gefunden' };
    if (message.rolle !== 'assistant') {
      return { statusCode: 409, body: 'Message ist kein Assistant-Job' };
    }
    // Service Role umgeht RLS - Scope des Aufrufers explizit pruefen
    if (!(await autorisiereSkript(supabase, user, message.skript_id))) {
      return { statusCode: 403, body: 'Kein Zugriff auf dieses Skript' };
    }

    // Atomarer Claim pending -> running: Netlify-Auto-Retry nach einem
    // Gateway-Fehler (502/503) oder ein doppelter Client-Invoke bekommt
    // null und no-opt, statt Claude zweimal auf dieselbe Message zu rufen
    const claimed = await beansprucheNachricht(supabase, messageId);
    if (!claimed) return { statusCode: 409, body: 'Message bereits claimed oder beendet' };
    geclaimt = true;
    console.log(`[skript-fragen ${messageId}] geclaimt`);

    // Frequenz-Limit pruefen + Protokoll-Zeile anlegen (Fehlermeldung
    // landet ueber den catch als error_message in der Chat-Message)
    ki = await starteKiRequest(supabase, { userId: user.id, feature: 'skript_rueckfragen' });

    // Stub-Skript mit den Generator-Vorgaben laden
    const { data: skript } = await supabase.from('skripte')
      .select('*').eq('id', message.skript_id).single();
    if (!skript) throw new Error('Skript nicht gefunden');

    let params = skript.prompt_kontext?.generator_payload || {
      unternehmen_id: skript.unternehmen_id,
      marke_id: skript.marke_id,
      kampagne_id: skript.kampagne_id,
      produkt_id: skript.produkt_id,
      persona_id: skript.persona_id,
      branche_id: skript.branche_id,
      briefing_id: skript.briefing_id,
      bereich: skript.bereich,
      video_idee: skript.video_idee,
      location: skript.location,
      video_laenge: skript.video_laenge,
      funnel_stufe: skript.funnel_stufe,
      tonalitaet: skript.tonalitaet
    };
    // Persona kann nach dem Anlegen gesetzt worden sein (Rueckfrage, Editor)
    if (!params.persona_id && skript.persona_id) params.persona_id = skript.persona_id;
    if (!params.produkt_id && skript.produkt_id) params.produkt_id = skript.produkt_id;
    params.master_regelwerk = skript.master_regelwerk !== false;
    params = await bereichVomStub(supabase, params, skript);

    const ctx = await loadContext(supabase, params);
    const personaOptionen = await ladePersonaOptionen(supabase, {
      personaId: params.persona_id, briefing: ctx.briefing
    });

    // Bisheriger Rueckfragen-Dialog (ohne die pending Assistant-Message)
    const { data: historyRaw } = await supabase.from('skript_chat_messages')
      .select('rolle, inhalt')
      .eq('skript_id', message.skript_id).eq('aktion', 'rueckfrage')
      .neq('id', message.id)
      .order('created_at');
    const history = (historyRaw || []).filter((h) => (h.inhalt || '').trim());

    const { stable, task, messages } = buildFragenPrompt(ctx, params, history, { personaOptionen });
    logPrompt({ job: 'skript_rueckfragen', id: message.skript_id, aktion: 'rueckfrage', stable, task, messages });

    // Abbruch waehrend des Kontext-Ladens: kein Claude-Call mehr
    if (await istNachrichtAbgebrochen(supabase, messageId)) {
      return { statusCode: 200 };
    }

    await setThinking(supabase, 'skript_chat_messages', messageId, {
      step: 'fragen',
      label: 'Ich formuliere die Rückfragen…'
    });

    // Fragen, kein Skripttext. Der Entwurf danach laeuft in skript-generate auf Opus.
    const result = await callClaude({
      model: MODELS.edit_fast,
      systemBlocks: [{ text: stable, cache: true }],
      userPrompt: task,
      messages,
      maxTokens: 2048,
      tool: FRAGEN_TOOL,
      // Konservativ: ein haengender Claude-Call soll nicht bis zum
      // Netlify-Limit blockieren, sondern als Chat-Fehler sichtbar werden
      timeoutMs: 480000
    });
    await ki.abschliessen(result);

    // Abbruch waehrend des Calls: Ergebnis verwerfen, Message bleibt cancelled
    if (await istNachrichtAbgebrochen(supabase, messageId)) {
      return { statusCode: 200 };
    }

    const parsed = result.json || extractJson(result.text, { keys: ['nachricht', 'fertig'] });

    const bereich = ctx.bereich || gueltigerBereich(parsed.bereich);
    if (bereich && !ctx.bereich) {
      await setzeBereichAmSkript(supabase, skript, bereich);
      console.log(`[skript-fragen ${messageId}] Bereich ${bereich} gesetzt`);
    }

    const gewaehlt = gueltigePersonaId(personaOptionen, parsed.persona_id);
    if (gewaehlt) {
      const { produktId } = await setzePersonaAmSkript(supabase, skript, gewaehlt);
      console.log(`[skript-fragen ${messageId}] Persona ${gewaehlt} gesetzt${produktId ? `, Produkt ${produktId}` : ''}`);
    }

    // Nur solange running: ein Abbruch gewinnt. Fehler werfen (-> catch -> error).
    const geschrieben = await schreibeNachricht(supabase, messageId, {
      // 'vorschlag' = alles geklaert, UI zeigt "Skript jetzt generieren"
      // Ohne Bereich scheitert die Generierung; dann kein "Jetzt generieren"
      status: parsed.fertig === true && bereich ? 'vorschlag' : 'fertig',
      inhalt: (parsed.nachricht || '').trim() || null,
      model: result.model,
      usage: result.usage
    }, { nurWennStatus: 'running' });
    console.log(`[skript-fragen ${messageId}] Ergebnis ${geschrieben ? 'geschrieben' : 'verworfen (Message nicht mehr running)'}`);

    return { statusCode: 200 };
  } catch (error) {
    console.error(`[skript-fragen ${messageId}] Fehler:`, error.message);
    if (ki) await ki.fehlgeschlagen(error);
    try { await fail(error.message); } catch (err) {
      console.error(`[skript-fragen ${messageId}] Fehlerstatus nicht gesetzt:`, err.message);
    }
    return { statusCode: 500 };
  } finally {
    // Sicherheitsnetz: keine geclaimte Message bleibt auf running haengen
    if (geclaimt) await sichereNachrichtAbgeschlossen(supabase, messageId);
  }
}

exports.handler = withSkriptHandler(verarbeiteRueckfrage);
exports._verarbeiteRueckfrage = verarbeiteRueckfrage;
exports.buildFragenPrompt = buildFragenPrompt;
