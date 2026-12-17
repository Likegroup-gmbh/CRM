# 0099 Link-Zugang liest über share-view, nie über einen Gast-JWT

> Teilweise abgelöst durch ADR 0102: Der Link-Token liegt zusätzlich verschlüsselt in `token_enc`, „Link kopieren“ geht jederzeit. Gelesen wird weiter nur über den Hash.

Teilen sollte auf allen Seiten gleich funktionieren (ein Dropdown statt Drawer und Sonderwegen je Seite) und für Masterliste und Casting auch ohne Code gehen. Ein Zugang ohne Code ist ein Link, den jeder weiterleiten kann. Gäbe er denselben Gast-JWT wie der Code-Zugang aus, hinge die Sicherheit an jeder RLS-Policy, die `share_claim_has_access` nutzt: jede neue Policy und jede neue Spalte wäre ohne Code lesbar, und der JWT öffnete Routen der App.

## Entscheidung

- **Zwei Zugangsarten an `list_shares`:** `zugangsart` `code` (Link + Code, Gast-JWT unter RLS wie bisher) oder `link` (nur Link). Eine Registry `ZUGANG_REGELN` legt je Ressource fest, welche Arten, welche Rechte und wie viele Zugänge es gibt (`_shared/zugang/zugangsarten.ts`, Spiegel `src/modules/share/shareKonfig.js`, Paritätstest). Ohne Code: nur `creator_list` und `sourcing`, nur „Nur ansehen“. Der Server prüft das bei `create` und `update`, egal was der Client schickt.
- **Kein JWT, keine Sitzung ohne Code:** `/l#<token>` lädt eine eigene Seite außerhalb des Routers. Sie ruft die öffentliche Edge Function `share-view` mit dem Token auf. Die liest mit der Service Role über `share_liste_lesen` (feste Spaltenliste, nur `service_role` darf sie ausführen) und kürzt das Ergebnis in TypeScript ein zweites Mal (`share-view/leser/`). Profil-Links nur als https auf Instagram/TikTok, Profilbilder nur als https-URL ohne Zugangsdaten (Migration 20270118). Lädt ein Bild nicht, steht das Initial da.
- **RLS kennt nur Code-Zugänge:** `share_claim_sitzung_passt` verlangt `zugangsart = 'code'` und die aktuelle `session_version` (Claim `sv`). „Neuer Code“ erhöht sie und beendet damit alle Sitzungen mit dem alten Code.
- **Token nur als Hash:** Link-Zugänge speichern `token_hash = sha256("share-token:" + token)`, kein Klartext. Der Link steht nur in der Antwort beim Anlegen bzw. bei „Neuen Link erzeugen“. Erneut senden schickt den eben erzeugten Link mit; der Server nimmt ihn nur, wenn sein Hash passt. Staff liest die Hashes nicht (Spalten-Grant ohne `code_hash`, `token_hash`).
- **Token im Fragment:** `/l#…` geht nicht in Server-Logs und nicht in den Referer; Seite und Function senden `no-referrer`, `noindex`, `no-store`. Aufrufe zählen pro IP und Zugang (`share_verify_attempts.aktion = 'view'`).
- **Code hinzufügen:** Ein Link-Zugang wird zum Code-Zugang und behält seinen Hash. `share-view` antwortet dann `codeNoetig`, die Seite leitet auf `/share/<token>` weiter.
- **Staff teilt nur, was er sieht:** Vor jeder Staff-Aktion der Function `share-list` prüft `darfTeilen` die Ressource mit dem Client des Mitarbeiters (sein JWT, seine RLS).
- **Code-Gäste der Masterliste** lesen über `masterliste_gast_lesen` (prüft den Claim) dieselbe feste Spaltenliste, gekürzt mit demselben Leser. Die Masterliste bekommt keine Gast-Policies auf `creator`.
- **Mail:** Der Code steht nie in der Einladungsmail, auch nicht beim erneuten Senden.

## Folgen

- Neue Spalten einer Liste erscheinen im Link-Zugang erst, wenn `share_liste_lesen` und der Leser sie ausdrücklich aufnehmen.
- Ein verlorener Link lässt sich nicht wieder anzeigen, nur ersetzen.
- Weitere Ressourcen ohne Code brauchen einen Leser in `share-view`, nicht nur einen Eintrag in der Registry.
- Rollout: erst Migration `20270116_zugangsart_link_zugang.sql`, dann `share-view` und `share-list` deployen, dann Frontend. `share-view` ist öffentlich (Aufruf mit dem anon-Key).
