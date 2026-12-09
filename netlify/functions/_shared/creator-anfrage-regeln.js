// _shared/creator-anfrage-regeln.js
// Brücke zu den Regeln der Creator-Anfrage (supabase/functions/_shared/creator-anfrage/).
// Eine Quelle für Netlify, Browser und Tests, wie mail-system.js.

module.exports = {
  ...require('../../../supabase/functions/_shared/creator-anfrage/regeln.ts'),
  ...require('../../../supabase/functions/_shared/creator-anfrage/kontext.ts'),
};
