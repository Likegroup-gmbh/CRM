// Abfrage einer Masterliste. Die Creator-Felder speisen die Tabelle
// und dasselbe Filtermodul wie die Creator-Übersicht.

export const LIST_SELECT = 'id, name, beschreibung, created_at, hidden_columns, unternehmen_id, unternehmen:unternehmen_id(id, firmenname)';

export const MEMBER_SELECT = `
  id, position, added_at, ig_username, sourcing_creator_id,
  name, typ, follower_instagram, link_tiktok, follower_tiktok, wohnort, email, telefon,
  pool:sourcing_creator_id (
    name, link_instagram, follower_instagram,
    profile_image_url, profile_image_thumb_url,
    email, telefon, wohnort, ig_stats
  ),
  creator:creator_id (
    id, vorname, nachname, instagram, tiktok, hauptplattform,
    instagram_follower, tiktok_follower,
    ig_engagement_rate, ig_engagement_rate_clean, ig_trial_gate,
    geschlecht, geburtsdatum, generation_override, alter_min, alter_max, alter_jahre,
    lieferadresse_stadt, lieferadresse_land, lieferadresse_plz,
    mail, telefonnummer, portfolio_link,
    hat_haustier, hat_kinder, spielt_instrument, rezension_schnitt,
    created_at, updated_at,
    profilbild_thumb_url, profilbild_url,
    branchen:creator_branchen(branche:branche_id(id, name)),
    sprachen:creator_sprachen(sprache:sprache_id(id, name)),
    creator_types:creator_creator_type(creator_type:creator_type_id(id, name))
  )
`;
