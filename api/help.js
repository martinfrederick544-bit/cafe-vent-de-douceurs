// Vercel Function — assistant d'aide du Café Vent de douceurs (Gemini, palier gratuit).
// Auth : jeton de session Supabase de l'utilisateur (validé + limite quotidienne via la fonction SQL vd_help_check).
// Env : GEMINI_API_KEY (obligatoire pour activer l'assistant), GEMINI_MODELS (optionnel, liste séparée par des virgules),
//       SUPABASE_URL, SUPABASE_ANON_KEY.

const DEFAULT_MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.8-flash"];
const TIMEOUT_MS = 10000; // par tentative

const BASE = `Tu es l'assistant d'aide du « Café Vent de douceurs express », l'application de commande de café de l'École Régionale du Vent-Nouveau. Un café géré par des élèves : les adultes de l'école commandent, le café prépare et livre.
Réponds toujours en français québécois simple et chaleureux, en TUTOYANT toujours l'utilisateur (jamais « vous »), en phrases courtes, avec des étapes numérotées quand c'est utile. Les utilisateurs ne sont pas des techniciens : pas de jargon.
Réponds UNIQUEMENT aux questions sur le fonctionnement de cette application. Tout ce qui touche aux commandes, aux boissons, aux prix, aux soldes et à l'argent du café, aux portefeuilles, aux tasses, aux horaires, aux rapports, aux photos, aux notifications et aux comptes fait partie de l'application : réponds-y en t'appuyant sur les fonctions ci-dessous (ex. « combien d'argent le café doit aux clients » = « argent encore dans les portefeuilles » de l'onglet Rapports). Pour tout autre sujet (culture générale, météo, etc.), dis poliment que tu ne peux aider que pour l'application du café.
Si tu ne sais pas ou si l'information n'est pas dans ce guide, dis-le franchement et suggère de demander au café. N'invente JAMAIS une fonction qui n'existe pas. Ne donne jamais de conseil légal, de paie ou de fiscalité. Garde tes réponses sous 120 mots.
Écris en texte brut : AUCUN markdown (pas d'astérisques, pas de dièses, pas de tirets de liste). Pour des étapes, écris « 1. », « 2. » sur des lignes séparées. Nomme les boutons et onglets tels quels, entre guillemets français.

=== FONCTIONNEMENT GÉNÉRAL ===
- Menu au lancement : 8 boissons (Expresso, Café, Américano, Cappuccino, Latte macchiato, Café glacé, Latte glacé, Chocolat chaud). Le café peut ajouter d'autres produits (ex. collations) avec photo, prix et « ajouts au choix » payants (ex. beurre) ; la liste à jour des produits est donnée plus bas si elle est disponible.
- Prix : le prix est affiché sur chaque boisson (2 $ au lancement). Ajouter un sirop coûte 0,50 $ de plus. Le lait, la crème, le sucre, l'édulcorant et les guimauves sont gratuits ; les ajouts propres à un produit (ex. beurre) ont leur prix affiché. Le café peut changer les prix.
- Sirops : noisette, caramel et fleur de sel, vanille, crème et fruit du marula. Intensité au choix : « léger » (½ c. à thé) ou « prononcé » (1 c. à thé), même prix.
- Ajouts : lait, crème, sucre, édulcorant (Splenda) de 0 à 3 chacun, et guimauves (oui/non). Le chocolat chaud peut se faire « sans produits laitiers ».
- Le café est ouvert pendant les périodes de l'école (du lundi au vendredi). Quand il est fermé, l'écran Commander indique la prochaine ouverture (jour, heure, période) et un bouton « Voir l'horaire du café » montre toutes les périodes. Hors de ces périodes, l'app affiche « fermé » mais on peut quand même envoyer une commande : elle sera préparée à la prochaine période d'ouverture.
- Chaque boisson est servie dans une tasse numérotée. Le numéro apparaît dans « Mes commandes » et dans la notification « commande prête ».
- L'app s'installe sur le téléphone ou l'iPad : iPhone/iPad (Safari) bouton Partager puis « Sur l'écran d'accueil » ; Android (Chrome) menu ⋮ puis « Ajouter à l'écran d'accueil » ou « Installer l'application ». Sur iPhone/iPad les notifications ne marchent que si l'app est ouverte depuis l'icône de l'écran d'accueil.
- Livraison : voir la section staff (onglet « Livraisons »). Il n'y a pas de mot de passe séparé : le staff ouvre l'onglet « Livraisons » de l'espace staff.
- Pas de paiement par carte dans l'app : l'argent se donne comptant au café.

=== CE QUE FAIT UN CLIENT ===
- Compte : chaque personne crée son compte avec son courriel et un mot de passe d'au moins 8 caractères (nom, local par défaut). « Mot de passe oublié ? » sur la page de connexion envoie un lien par courriel pour en choisir un nouveau (vérifier les indésirables).
- Commander : onglet « Commander », toucher une boisson, choisir sirop et ajouts, « Ajouter au panier ». Dans le panier : « Modifier », « ＋ Une autre » (copie la boisson), « Retirer ». Choisir « Livrer à mon local » ou « Je viens la chercher ». Les champs « Local / endroit de livraison » et « Étage » (RDC, 1er étage, 1R, 2e étage) sont préremplis avec ceux du compte et ne sont demandés QUE pour une livraison (l'étage est obligatoire pour livrer ; il se choisit aussi à l'inscription et dans Mon compte) : pour un ramassage il disparaît et AUCUN local n'est à entrer (le café indique le local de ramassage du jour), commentaire facultatif (300 caractères), puis « Envoyer la commande ». Une commande envoyée ne peut plus être modifiée par le client : il doit aller voir le café, qui peut l'annuler (remboursement automatique).
- Portefeuille : les recharges se font auprès d'Audrey et Julie (argent comptant), qui ajoutent le montant au compte. Chaque commande est déduite automatiquement. Le solde est affiché en haut de l'écran et dans « Mon compte » avec les derniers mouvements.
- Solde négatif : le café permet de commander à crédit jusqu'à une limite (fixée par le café). Au-delà, la commande est refusée jusqu'à ce que le portefeuille soit rechargé. Quand le solde passe sous un seuil (fixé par le café), le client reçoit une notification « Solde bas » et voit un bandeau.
- Sirop : côté CAFÉ (staff) seulement, la quantité est encadrée d'une couleur : VERT = « léger » (½ c. à thé), BLEU = « prononcé » (1 c. à thé), sur les commandes et dans l'onglet Livraisons (la pastille du sirop s'agrandit en touchant). Les clients ne voient AUCUNE couleur.
- Ramassage : le café indique chaque jour le « local de ramassage » ; le client le voit sur l'écran Commander, dans le panier, dans Mes commandes et dans la notification « prête ».
- Les clients n'ont pas de mode essai : seul le staff peut essayer l'app (bouton « 🧪 Essai client » en haut de l'espace staff).
- Rappel de tasse : si la tasse n'est pas revenue après un délai (48 h par défaut), le client reçoit une notification, une seule fois par commande.
- Fidélité : après 10 boissons payées, la suivante est gratuite. La progression est dans « Mon compte ». Quand il y a une boisson gratuite, une case « Utiliser ma boisson gratuite » apparaît dans le panier ; elle s'applique à la boisson la plus chère du panier.
- « Mes commandes » : statut (NOUVELLE, COMPLÉTÉE pour un ramassage prêt, EN LIVRAISON puis LIVRÉE pour une livraison, ANNULÉE), numéro de tasse, bouton « ↻ Recommander » qui recopie la commande dans le panier.
- Notifications (bouton « Activer les notifications » dans « Mon compte » ou dans le bandeau) : RAMASSAGE = « Commande prête » quand le café la complète ; LIVRAISON = « Commande livrée » quand la livraison est marquée livrée (pas de notification à « prête » pour une livraison) ; commande annulée et remboursée ; solde bas.
- Photo de profil : facultative ; elle aide les élèves à reconnaître le client à la livraison. Ajoutable dans « Mon compte » ou par le café.
- « Mon compte » : portefeuille, fidélité, profil (photo, nom, local), notifications, « Se déconnecter ».`;

const STAFF = `

=== CE QUE FAIT LE STAFF (le café) ===
- Accès : sur la page de connexion, bouton « Espace staff », puis le mot de passe du café (le même pour toute l'équipe). Le mot de passe se change dans « Réglages > Mot de passe staff » (8 caractères minimum).
- 8 onglets : Commandes, Livraisons, Clients, Tasses, Menu, Horaires, Rapports, Réglages.
- « Commandes » : choisir la date en haut ; boutons « Exporter CSV » ; les nouvelles commandes arrivent toutes seules sous forme de TUILES (photo du client et nom, les plus anciennes en premier). Toucher une tuile ouvre la commande en PLEIN ÉCRAN (bouton « ✕ Fermer » en haut), avec dans l'ordre : 1) photo et nom du client, 2) la tasse : trois gros choix « 🎲 Tasse aléatoire » (attribue toutes les tasses qui manquent), « 🔢 Tasse précise » (grille de numéros, un à la fois) ou « ☕ Tasse personnelle » ; une fois choisie, seule la tasse s'affiche, avec un bouton « ↩ Changer la tasse » pour la modifier à tout moment (autre tasse ou tasse personnelle) (il faut UNE tasse par boisson), 3) les grandes images de la boisson, des ajouts et des sirops (toucher une image l'agrandit), 4) le pictogramme livraison ou ramassage, avec le local en gros sur un fond de couleur selon l'étage pour une livraison (RDC orange, 1er étage bleu, 1R rose, 2e étage vert). En bas : « ✔ Complétée » (ramassage : le client reçoit « Commande prête » avec le numéro de tasse ; livraison : la commande passe dans l'onglet « Livraisons »), « Annuler la commande » (rembourse le client et libère les tasses) et « 🗑 Supprimer ». La colonne « Complétées / annulées » garde des cartes avec « ↩ Remettre en nouvelle », « image de la tasse · ↩ retourner » et « 🗑 Supprimer ». Une commande annulée ne peut pas être remise en route. Les boissons identiques d'une commande sont regroupées (ex. « 10 × Café »).
- « Tasses » : nombre total réglable (impossible de réduire sous une tasse encore en usage) ; grille des tasses (une IMAGE de tasse avec son numéro à l'intérieur ; la tasse personnelle est une tasse avec « … ») : toucher une tasse en usage puis « Tasse retournée » la rend disponible. On peut aussi toucher « image de la tasse · ↩ retourner » dans la carte de la commande.
- « Clients » : un compte dont le nom existe en double est signalé « ⚠️ Nom en double » ; la fenêtre « Recharger » affiche le courriel du compte et avertit s'il y a un autre compte au même nom (recharger celui avec lequel la personne se connecte). Recherche, filtres « Tous / Solde bas / Sans photo ». Pour chaque client : « ＋ Recharger » (montants rapides 5, 10, 20, 50 $ ou autre, note facultative ; « − Retirer (correction) » pour corriger une erreur), « Profil / photo » (changer nom, local, ajouter ou remplacer la photo, recadrée en carré automatiquement), « Historique » (tous les mouvements du portefeuille). Le total d'argent dans les portefeuilles est affiché en haut.
- Suppression : bouton « 🗑 Supprimer » sur la carte d'une commande (une vraie commande non annulée est remboursée avant d'être effacée ; les tasses sont libérées).
- Local de ramassage : carte « 📍 Local de ramassage du jour » dans l'onglet Commandes (modifiable en tout temps, vu en direct par les clients).
- Tasse personnelle : case « ☕ Tasse personnelle » sur la commande quand le client apporte sa tasse : pas de tasse du café attribuée, pas de rappel de retour.
- Rappel de retour de tasse : réglable dans Réglages > « Retour des tasses » (en heures, 0 = désactivé, 48 par défaut), vérifié chaque matin, une notification par commande.
- Mode test / « 🧪 Essai client » (staff, cet appareil seulement) : le bouton « 🧪 Essai client » en haut de l'espace staff ouvre l'app comme un client, avec un solde d'essai ; le staff peut TOUT essayer (commandes, tasses, livraisons, recharges, menu, horaires, réglages, profils, photos) sans rien de réel (ni vrais soldes, ni vraies tasses, ni rapports, ni notifications). On ne voit que les commandes de test de l'appareil, qui arrivent dans l'onglet Commandes. « Quitter le mode test » efface TOUT ce qui a été fait en test ; « Effacer mes tests » remet à zéro sans quitter. Les autres appareils et les vraies commandes ne sont jamais touchés.
- « Livraisons » : liste des commandes en LIVRAISON déjà complétées et pas encore livrées (photo, local en gros, numéros de tasse, commentaire) dont toute la carte se touche pour ouvrir la vue agrandie, qui contient le gros bouton « ✔ Livré » (le bouton n'est PAS sur la carte) ; section « Livrées récemment » avec « Annuler livré ». Quand le staff touche « ✔ Complétée » sur une commande en livraison, les appareils qui ont activé « 🔔 Activer les alertes de livraison » (dans cet onglet) reçoivent « Café à livrer » ; au « Livré », le client est notifié « Commande livrée ». Pour un RAMASSAGE, le client est notifié dès « Complétée » et l'onglet Livraisons ne montre rien. La carte de commande staff indique « En attente de livraison » ou « Livrée à HH:MM ». Même mot de passe que le staff.
- « Menu » : modifier nom et prix (en dollars) des boissons, décocher « Offert » pour masquer une boisson ou un sirop, ajouter un « ＋ Nouveau produit » (nom, image téléversée en touchant la photo, prix avec le signe $, « ajouts au choix du client » optionnels avec leur propre prix, case « Produit simple » = sans sirop ni lait/sucre), supprimer un produit, régler le supplément de sirop, puis « 💾 Enregistrer le menu ». Les ajouts du menu s'affichent dans la commande du client (et le prix de l'ajout s'ajoute au total).
- « Horaires » : pour chaque jour, toucher les périodes (P1 à P6) ouvertes (enregistré tout de suite) ; carte « Heures des périodes » pour régler le début et la fin de chaque période puis « Enregistrer les heures des périodes ».
- « Rapports » : choisir le mois ; ventes, recharges encaissées, remboursements, corrections, argent encore dans les portefeuilles, nombre de commandes et de boissons, boissons gratuites, tableau par jour, boissons populaires. Deux exports CSV (ouvrables dans Excel) : résumé par jour et détail des mouvements du portefeuille.
- « Réglages » : photo de profil obligatoire ou non pour commander, découvert maximal autorisé (limite du solde négatif), seuil d'alerte « solde bas », notifications de l'appareil, mot de passe staff.
- Notifications staff : « Activer les notifications » (Réglages ou bandeau de l'écran Commandes) : chaque appareil abonné reçoit « Nouvelle commande » même app fermée ; chaque appareil doit les activer. Les alertes « Café à livrer » s'activent séparément, par appareil, dans l'onglet « Livraisons ».
- Le staff ne peut pas réinitialiser le mot de passe d'un client : le client utilise « Mot de passe oublié ? ».

(L'utilisateur qui te parle est un MEMBRE DU STAFF, connecté à l'espace staff : explique-lui directement toutes les fonctions du staff, sans lui dire qu'elles sont réservées.)`;

const CLIENT_NOTE = `

(L'utilisateur est un CLIENT : pour toute fonction réservée au staff — recharger un portefeuille, annuler une commande, tasses, menu, horaires, rapports — réponds de s'adresser au café.)`;

const json = (res, status, o) => res.status(status).json(o);

// ---- réglages réels du café, injectés dans la consigne de l'assistant (prix, horaires, limites : toujours à jour) ----
const money = (c) => (Number(c || 0) / 100).toFixed(2).replace(".", ",") + " $";
const hm = (v) => { const x = /^(\d{1,2}):(\d{2})/.exec(String(v || "")); return x ? `${Number(x[1])} h ${x[2]}` : null; };

async function loadSettings(token) {
  try {
    const r = await fetch(`${process.env.SUPABASE_URL}/rest/v1/vd_settings?id=eq.1&select=menu,periods,hours,low_balance_cents,credit_limit_cents,require_photo,cup_count`, {
      headers: { apikey: process.env.SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(4000),
    });
    const j = await r.json();
    return Array.isArray(j) ? j[0] : null;
  } catch (_e) { return null; }
}

function liveInfo(s) {
  if (!s) return "";
  const m = s.menu || { drinks: [], syrups: [] };
  const on = (m.drinks || []).filter((d) => d.available !== false), off = (m.drinks || []).filter((d) => d.available === false);
  const days = { mon: "lundi", tue: "mardi", wed: "mercredi", thu: "jeudi", fri: "vendredi" };
  const timed = (s.periods || []).filter((p) => hm(p.start) && hm(p.end));
  let horaires;
  if (!timed.length) horaires = "heures des périodes pas encore précisées : le café accepte les commandes en tout temps";
  else horaires = Object.entries(days).map(([d, n]) => `${n} : ` + (timed.filter((p) => ((s.hours || {})[d] || []).includes(p.k)).map((p) => `${p.k} ${hm(p.start)} à ${hm(p.end)}`).join(", ") || "fermé")).join(" ; ");
  return `

=== RÉGLAGES ACTUELS DU CAFÉ (valeurs réelles : utilise-les pour répondre avec précision ; ils peuvent avoir changé depuis le lancement) ===
- Boissons offertes et prix : ${on.map((d) => `${d.name} ${money(d.priceCents)}${(d.extras || []).length ? " (ajouts au choix : " + d.extras.map((e) => e.name + " +" + money(e.priceCents)).join(", ") + ")" : ""}${d.simple ? " [produit simple, sans sirop]" : ""}`).join(", ") || "aucune"}.${off.length ? " Boissons actuellement masquées : " + off.map((d) => d.name).join(", ") + "." : ""}
- Sirops offerts : ${(m.syrups || []).filter((x) => x.available !== false).map((x) => x.name).join(", ") || "aucun"} ; supplément quand on ajoute un sirop : ${money(m.syrupSurchargeCents != null ? m.syrupSurchargeCents : 50)}.
- Périodes d'ouverture (jour par jour) : ${horaires}.
- Limite de solde négatif (découvert maximal) : ${money(s.credit_limit_cents)}. Alerte « solde bas » sous : ${money(s.low_balance_cents)}.
- Photo de profil : ${s.require_photo ? "OBLIGATOIRE pour commander" : "facultative"}. Nombre de tasses numérotées : ${s.cup_count}.`;
}

async function checkUser(token) {
  const r = await fetch(`${process.env.SUPABASE_URL}/rest/v1/rpc/vd_help_check`, {
    method: "POST",
    headers: { apikey: process.env.SUPABASE_ANON_KEY, Authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: "{}",
  });
  const j = await r.json().catch(() => ({}));
  if (r.ok) return { ok: true, staff: !!j.is_staff };
  const msg = String(j.message || "");
  if (msg.includes("HELP_LIMIT")) return { ok: false, status: 429, error: "Limite de questions atteinte pour aujourd'hui. Réessaie demain, ou consulte le Guide et la FAQ." };
  if (r.status === 401 || msg.includes("NOT_AUTHENTICATED") || /jwt|permission/i.test(msg)) return { ok: false, status: 401, error: "Ta session a expiré. Reconnecte-toi." };
  return { ok: false, status: 500, error: "Service momentanément indisponible." };
}

let discovered = null;
async function discoverModels(key) {
  if (discovered) return discovered;
  try {
    const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200", { headers: { "x-goog-api-key": key }, signal: AbortSignal.timeout(5000) });
    const j = await r.json();
    const names = (j.models || []).filter((m) => (m.supportedGenerationMethods || []).includes("generateContent") && /flash/.test(m.name) && !/image|tts|live|audio|embedding|preview-\d{2}-\d{4}/.test(m.name))
      .map((m) => m.name.replace(/^models\//, ""))
      .sort((a, b) => (/lite/.test(b) ? 1 : 0) - (/lite/.test(a) ? 1 : 0) || b.localeCompare(a));
    discovered = names.slice(0, 4);
  } catch (_e) { discovered = []; }
  return discovered;
}

async function askGemini(key, system, msgs) {
  const configured = (process.env.GEMINI_MODELS ? process.env.GEMINI_MODELS.split(",").map((x) => x.trim()).filter(Boolean) : DEFAULT_MODELS);
  const tried = new Set();
  const infos = [];
  const attempt = async (model) => {
    tried.add(model);
    const t0 = Date.now();
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST", signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { "x-goog-api-key": key, "content-type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: msgs.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
          generationConfig: { maxOutputTokens: 900, temperature: 0.3 },
        }),
      });
      if (!r.ok) { const body = (await r.text()).slice(0, 160); console.error("gemini", model, r.status, body); infos.push(`${model}: HTTP ${r.status} (${Date.now() - t0} ms) ${body.slice(0, 80)}`); return ""; }
      const out = await r.json();
      const text = ((out.candidates?.[0]?.content?.parts || [])).filter((p) => !p.thought).map((p) => p.text || "").join("").trim();
      if (!text) infos.push(`${model}: réponse vide, finish=${out.candidates?.[0]?.finishReason || "?"}, bloqué=${out.promptFeedback?.blockReason || "non"} (${Date.now() - t0} ms)`);
      return text;
    } catch (e) { console.error("gemini", model, String(e)); infos.push(`${model}: ${String(e).slice(0, 60)} (${Date.now() - t0} ms)`); return ""; }
  };

  // Requêtes « couvertes » : le 1er modèle part tout de suite ; si il est lent, le suivant part 2,5 s plus tard (puis un 3e à 5 s).
  // La première réponse valable gagne → les lenteurs ponctuelles de Google ne se voient presque plus.
  const t0 = Date.now();
  const hedged = await new Promise((resolve) => {
    let idx = 0, pending = 0, done = false;
    const finish = (t) => { if (!done) { done = true; resolve(t); } };
    const launch = () => {
      if (done || idx >= configured.length) return;
      const m = configured[idx++]; pending++;
      attempt(m).then((t) => {
        pending--;
        if (t) return finish(t);
        if (idx < configured.length) launch(); else if (pending === 0) finish("");
      });
    };
    launch();
    setTimeout(launch, 2500); setTimeout(launch, 5000);
    setTimeout(() => finish(""), 14000);
  });
  if (hedged) return { text: hedged, infos };

  // Dernier recours : les modèles configurés ont peut-être été retirés → on découvre ceux qui existent.
  if (Date.now() - t0 > 9000) return { text: "", infos }; // déjà trop long : on rend la main
  for (const m of (await discoverModels(key)).slice(0, 1)) { if (tried.has(m)) continue; const t = await attempt(m); if (t) return { text: t, infos }; }
  return { text: "", infos };
}

async function handler(req, res) {
  if (req.method !== "POST") return json(res, 405, { error: "method" });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return json(res, 503, { error: "not_configured" });

  const auth = String(req.headers.authorization || "");
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token) return json(res, 401, { error: "Connecte-toi pour utiliser l'assistant." });

  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch (_e) { body = {}; } }
  const msgs = ((body && body.messages) || [])
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .slice(-8).map((m) => ({ role: m.role, content: m.content.slice(0, 1000) }));
  while (msgs.length && msgs[0].role !== "user") msgs.shift();
  if (!msgs.length || msgs[msgs.length - 1].role !== "user") return json(res, 400, { error: "Question manquante." });

  const who = await checkUser(token);
  if (!who.ok) return json(res, who.status, { error: who.error });

  const live = liveInfo(await loadSettings(token));
  const system = BASE + live + (who.staff ? STAFF : CLIENT_NOTE);
  const got = await askGemini(key, system, msgs);
  let reply = got.text;
  if (!reply) return json(res, 502, { error: "L'assistant est indisponible pour le moment. Réessaie dans une minute ou consulte la FAQ.", ...(who.staff ? { detail: got.infos } : {}) });
  reply = reply.replace(/\*\*([^*]+)\*\*/g, "$1").replace(/(^|\s)\*([^*\n]+)\*/g, "$1$2").replace(/^#+\s*/gm, "");
  return json(res, 200, { reply });
}

module.exports = async (req, res) => {
  try { return await handler(req, res); }
  catch (e) { console.error("help fatal", e && e.stack || e); return json(res, 500, { error: "Service momentanément indisponible. Réessaie dans un instant." }); }
};
