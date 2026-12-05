/* =========================================================
   Espace STAFF : commandes, clients/portefeuilles/photos, tasses,
   menu, horaires, rapports, réglages
========================================================= */

const StaffUI = {
  userSearch: "", userFilter: "all", userLimit: 60,
  report: null, reportMonth: todayKey().slice(0, 7), reportBusy: false, reportTried: false,
  menuDraft: null,
  orderOpenId: null,   // commande ouverte en plein écran
  cupPick: null,       // commande pour laquelle on choisit une tasse précise
};

const STAFF_TABS = [
  ["staff", "🧾 Commandes"], ["staff_delivery", "🛒 Livraisons"], ["staff_clients", "👥 Clients"], ["staff_cups", "🥤 Tasses"],
  ["staff_menu", "📋 Menu"], ["staff_hours", "🕘 Horaires"], ["staff_report", "📊 Rapports"], ["staff_settings", "⚙️ Réglages"],
];

function staffShell(active, content) {
  const top = brandHeader([
    h("button", { class: "btn sm", type: "button", title: "Essayer l'app comme un client, sans rien de réel", onClick: async () => { if (!testId()) await setTestMode(true); go("order"); } }, "🧪 Essai client"),
    h("button", { class: "btn sm", type: "button", onClick: () => signOut() }, "Déconnexion"),
  ]);
  const tabs = h("div", { class: "tabs" }, STAFF_TABS.map(([r, label]) =>
    h("button", { class: "tab" + (active === r ? " active" : ""), type: "button", onClick: () => go(r) }, label)));
  return h("div", {}, [top, tabs, h("main", { class: "wrap" }, [testBanner(), content])]);
}

/* ---------- connexion staff : un seul mot de passe pour tout le café ---------- */
function renderStaffLogin() {
  const err = errBox();
  const pass = h("input", { type: "password", autocomplete: "current-password", placeholder: "Mot de passe du café", required: true, autofocus: true });
  const btn = h("button", { class: "btn primary block", type: "submit" }, "Entrer");
  const notice = (State.session && State.profile && !State.profile.is_staff)
    ? h("p", { class: "muted small" }, "Tu es connecté·e avec un compte client. Entrer dans l'espace staff te déconnectera de ce compte.") : null;
  const form = h("form", {}, [notice, h("label", {}, "Mot de passe staff"), pass, h("div", { style: "margin-top:16px" }, btn), err]);
  form.addEventListener("submit", async (e) => {
    e.preventDefault(); err.classList.remove("show"); btn.disabled = true;
    try {
      await unsubscribePushForThisDevice();
      const r = await sb.auth.signInWithPassword({ email: VD.STAFF_EMAIL, password: pass.value });
      if (r.error) throw new Error(/invalid login/i.test(r.error.message) ? "BAD_STAFF_PASSWORD" : r.error.message);
      State.session = r.data.session;
      await loadProfile();
      if (!State.profile || !State.profile.is_staff) { await sb.auth.signOut(); throw new Error("NOT_STAFF"); }
      go("staff");
    } catch (ex) { showErr(err, errText(ex, "Connexion impossible.")); }
    finally { btn.disabled = false; }
  });
  return h("div", {}, [
    brandHeader([h("a", { class: "btn sm", href: "#login" }, "Espace client")]),
    h("main", { class: "wrap narrow" }, [
      h("img", { class: "authLogo", src: "/logo.png", alt: "" }),
      h("h2", { class: "authTitle" }, "Espace staff"),
      h("p", { class: "muted", style: "text-align:center" }, "Reçois les commandes, gère les tasses, les livraisons et les portefeuilles."),
      h("div", { class: "card" }, form),
    ]),
  ]);
}

/* =========================================================
   COMMANDES
========================================================= */
function renderStaffOrders() {
  const dateInput = h("input", { type: "date", value: State.staffDate, style: "max-width:190px", onChange: async (e) => {
    State.staffDate = e.target.value || todayKey(); State.staffDateAuto = State.staffDate === todayKey(); await loadStaffOrders(); render();
  } });
  const exportBtn = h("button", { class: "btn sm", type: "button", onClick: () => exportOrdersCsv() }, "⬇ Exporter CSV");
  const orders = State.staffOrders;
  const newOrders = orders.filter((o) => o.status === "NOUVELLE").sort((a, b) => a.created_at_ms - b.created_at_ms);
  const other = orders.filter((o) => o.status !== "NOUVELLE");
  const sales = orders.filter((o) => o.status !== "ANNULÉE" && dateKey(o.created_at_ms) === State.staffDate).reduce((s, o) => s + o.total_cents, 0);

  const openOrder = StaffUI.orderOpenId ? newOrders.find((o) => o.id === StaffUI.orderOpenId) : null;
  if (StaffUI.orderOpenId && !openOrder) { StaffUI.orderOpenId = null; StaffUI.cupPick = null; }
  const noPhoto = newOrders.filter((o) => !State.photoCache[o.user_id]).length;
  const pickInput = h("input", { value: State.settings.pickup_local || "", placeholder: "Ex : Local 118", maxlength: "40", style: "max-width:200px", "aria-label": "Local de ramassage du jour" });
  const pickSave = h("button", { class: "btn sm good", type: "button", onClick: async () => {
    try { await staffSaveSetting("pickup_local", pickInput.value.trim()); await loadSettings(); toast("Local de ramassage enregistré ✅", "good"); render(); } catch (e) { toast(errText(e), "bad"); }
  } }, "Enregistrer");

  return staffShell("staff", [
    h("div", { class: "card" }, h("div", { class: "row between" }, [
      h("div", { class: "row" }, [h("b", {}, "Date"), dateInput, h("span", { class: "muted small" }, longDateFr(State.staffDate)), exportBtn]),
      h("div", { class: "row" }, [h("span", { class: "pill" }, ["Ventes du jour : ", h("b", {}, money(sales))]), h("span", { class: "pill" }, ["Tasses libres : ", h("b", {}, `${State.cups.filter((c) => c.status === "available").length}/${State.cups.length}`)])]),
    ])),
    notifBanner("staff"),
    h("div", { class: "card" }, h("div", { class: "row" }, [h("b", {}, "📍 Local de ramassage du jour"), pickInput, pickSave, h("span", { class: "muted small" }, "Affiché aux clients qui viennent chercher leur boisson.")])),
    noPhoto ? h("div", { class: "banner warn" }, `${noPhoto} commande(s) de clients sans photo de profil — ajoute-les dans l'onglet Clients.`) : null,
    h("div", { class: "staffCols" }, [
      h("div", {}, [h("div", { class: "colHead" }, [h("h2", { style: "margin:0" }, "Nouvelles"), h("span", { class: "count" }, String(newOrders.length))]),
        newOrders.length ? h("div", { class: "orderTiles" }, newOrders.map(orderTile)) : h("div", { class: "card muted" }, "Aucune commande en attente ☕")]),
      h("div", {}, [h("div", { class: "colHead" }, [h("h2", { style: "margin:0" }, "Complétées / annulées"), h("span", { class: "count" }, String(other.length))]),
        other.length ? other.map(staffOrderCard) : h("div", { class: "card muted" }, "Rien pour le moment.")]),
    ]),
    openOrder ? orderOverlay(openOrder) : null,
  ]);
}

/* =========================================================
   NOUVELLES COMMANDES : tuiles (photo + nom) → commande en plein écran
========================================================= */
function orderTile(o) {
  const photo = State.photoCache[o.user_id] || "";
  return h("button", { class: "orderTile", type: "button", "aria-label": "Ouvrir la commande de " + o.user_name, onClick: () => { StaffUI.orderOpenId = o.id; StaffUI.cupPick = null; render(); } }, [
    photo ? h("img", { class: "tilePhoto", src: photo, alt: "" }) : h("div", { class: "tilePhoto ph" }, initials(o.user_name)),
    h("div", { class: "tileName" }, o.user_name),
    o.comment ? h("div", { class: "tileComment", title: "Commentaire" }, "💬 Commentaire") : null,
  ]);
}

/** Pastilles d'ajouts (sirop, lait, sucre, guimauves, ajouts du menu) d'une boisson. */
function itemAddons(it) {
  const addons = [];
  if (it.syrup) addons.push({ icon: it.syrup.icon, label: LEVELS_SHORT[it.syrup.level] || "", title: it.syrup.name, color: LEVEL_COLORS[it.syrup.level] });
  ADDONS.forEach((a) => { if (it[a.key]) addons.push({ icon: a.icon, label: "×" + it[a.key], title: a.label }); });
  if (it.marshmallows) addons.push({ icon: "guimauves.jpg", label: "", title: "Guimauves" });
  if (it.dairy_free) addons.push({ emoji: "🌱", label: "sans lait", title: "Sans produits laitiers" });
  (it.extras || []).forEach((e) => addons.push({ icon: e.icon || "", emoji: "➕", label: e.name, title: e.name }));
  return addons;
}
/** Boisson en GRAND (plein écran) : image de la boisson, puis images des ajouts et des sirops. */
function bigItemRow(it, count) {
  return h("div", { class: "bigItem" }, [
    h("div", { class: "bigItemHead" }, [
      it.icon ? iconImg(it.icon, { class: "bigDrink", alt: it.name, onClick: () => openImage(it.icon, it.name) }) : null,
      h("div", { class: "bigItemName" }, (count > 1 ? count + " × " : "") + it.name + (it.free ? " 🎁" : "")),
    ]),
    h("div", { class: "bigAddons" }, itemAddons(it).map((a) => h("button", { class: "bigAddon", type: "button", style: a.color ? "border:5px solid " + a.color : "", onClick: () => openAddonBig(a) }, [
      a.icon ? h("img", { src: iconUrl(a.icon), alt: a.title }) : h("span", { class: "bigAddonEmoji" }, a.emoji),
      h("span", { class: "bigAddonLabel" }, a.label || a.title)]))),
  ]);
}

/** Commande en plein écran : 1) photo et nom 2) tasse 3) images des ajouts et sirops 4) livraison ou ramassage. */
function orderOverlay(o) {
  const photo = State.photoCache[o.user_id] || "";
  const cups = o.cup_numbers || [];
  const nDrinks = (o.items || []).length;
  const missing = o.personal_mug ? 0 : Math.max(0, nDrinks - cups.length);
  const close = () => { StaffUI.orderOpenId = null; StaffUI.cupPick = null; render(); };
  const act = async (fn, okMsg, closeAfter) => {
    try { await fn(); if (okMsg) toast(okMsg, "good"); await Promise.all([loadStaffOrders(), loadCups()]); if (closeAfter) { StaffUI.orderOpenId = null; StaffUI.cupPick = null; } render(); }
    catch (e) { toast(errText(e), "bad"); }
  };

  // 1) photo et nom
  const head = h("div", { class: "ovHead" }, [
    photo ? h("img", { class: "ovPhoto", src: photo, alt: o.user_name, onClick: () => zoomPhoto(o.user_name, photo) }) : avatar(o.user_name, "", 150, true),
    h("div", { class: "ovName" }, o.user_name),
    h("div", { class: "muted" }, `${fmtTime(o.created_at_ms)} · Total ${money(o.total_cents)}${o.free_item ? " · 🎁 gratuite" : ""}`),
  ]);

  // 2) tasse : choix (aléatoire / précise / personnelle), puis seulement le résultat
  const cupBlock = h("div", { class: "ovSection" });
  cupBlock.appendChild(h("div", { class: "ovTitle" }, "Tasse"));
  if (o.personal_mug) {
    cupBlock.appendChild(h("div", { class: "ovCupResult" }, [cupImg("perso", 150), h("b", {}, "Tasse personnelle")]));
    cupBlock.appendChild(h("button", { class: "btn sm", type: "button", onClick: () => act(() => staffSetPersonalMug(o.id, false)) }, "↩ Changer la tasse"));
  } else {
    if (cups.length) {
      cupBlock.appendChild(h("div", { class: "ovCupResult" }, cups.map((n) => cupImg(n, 150))));
      cupBlock.appendChild(h("button", { class: "btn sm", type: "button", style: "margin-bottom:10px", onClick: () => { StaffUI.cupPick = null; act(() => staffClearCups(o.id), "Tasse libérée : choisis-en une autre"); } }, "↩ Changer la tasse"));
    }
    if (missing > 0) {
      if (nDrinks > 1) cupBlock.appendChild(h("p", { class: "muted", style: "margin:6px 0 10px" }, `Il manque ${missing} tasse${missing > 1 ? "s" : ""} (${nDrinks} boissons).`));
      cupBlock.appendChild(h("div", { class: "ovChoices" }, [
        h("button", { class: "ovChoice", type: "button", onClick: () => act(async () => {
          if (o.test_device) {   // simulation : on prend les plus petites tasses libres (comme le fait le vrai système)
            const free = State.cups.filter((c) => c.status === "available").map((c) => c.number).filter((n) => !cups.includes(n));
            if (free.length < missing) throw new Error("NO_CUP_AVAILABLE");
            for (let i = 0; i < missing; i++) await staffAssignCup(o.id, free[i]);
          } else if (missing > 1) await staffAssignCups(o.id, missing); else await staffAssignCup(o.id);
        }, "Tasse attribuée") }, [h("span", {}, "🎲"), "Tasse aléatoire"]),
        h("button", { class: "ovChoice" + (StaffUI.cupPick === o.id ? " on" : ""), type: "button", onClick: () => { StaffUI.cupPick = StaffUI.cupPick === o.id ? null : o.id; render(); } }, [h("span", {}, "🔢"), "Tasse précise"]),
        h("button", { class: "ovChoice", type: "button", onClick: () => act(() => staffSetPersonalMug(o.id, true), "Tasse personnelle") }, [cupImg("perso", 62), "Tasse personnelle"]),
      ]));
      if (StaffUI.cupPick === o.id) {
        const nums = State.cups.filter((c) => c.status === "available").map((c) => c.number).filter((n) => !cups.includes(n));
        cupBlock.appendChild(nums.length
          ? h("div", { class: "ovCupGrid" }, nums.map((n) => h("button", { class: "ovCupPick", type: "button", "aria-label": "Tasse " + n, onClick: () => act(() => staffAssignCup(o.id, n), `Tasse ${n} attribuée`) }, cupImg(n, 74))))
          : h("p", { class: "muted" }, "Aucune tasse disponible."));
      }
    }
  }

  // 3) images des boissons, ajouts et sirops
  const itemsBlock = h("div", { class: "ovSection" }, [h("div", { class: "ovTitle" }, "Commande"), groupItems(o.items).map(({ it, count }) => bigItemRow(it, count))]);

  // 4) livraison ou ramassage
  const deliver = o.mode === "deliver";
  const modeBlock = h("div", { class: "ovSection" }, [
    h("div", { class: "ovMode" }, [
      h("img", { class: "ovPicto", src: deliver ? VD.PICTO_DELIVER : VD.PICTO_PICKUP, alt: deliver ? "Livraison" : "Ramassage" }),
      h("div", { class: "ovModeText" }, [h("b", {}, deliver ? "Livraison" : "Ramassage"), !deliver && State.settings.pickup_local ? h("div", { class: "muted" }, localName(State.settings.pickup_local)) : null]),
    ]),
    deliver ? floorBlock(o.location, o.floor, "lg") : null,
  ]);

  const actions = h("div", { class: "ovActions" }, [
    h("button", { class: "btn good ovBig", type: "button", onClick: () => act(() => staffSetStatus(o.id, "COMPLÉTÉE"), "Commande complétée", true) }, "✔ Complétée"),
    h("div", { class: "row", style: "justify-content:center;gap:10px" }, [
      h("button", { class: "btn bad", type: "button", onClick: async () => {
        const ok = await confirmDialog("Annuler la commande ?", `${o.user_name} sera remboursé·e de ${money(o.total_cents)} et les tasses seront libérées.`, "Annuler la commande", "Retour", true);
        if (ok) act(() => staffSetStatus(o.id, "ANNULÉE"), "Commande annulée et remboursée", true);
      } }, "Annuler la commande"),
      h("button", { class: "btn bad", type: "button", onClick: async () => {
        const ok = await confirmDialog("Supprimer cette commande ?",
          o.test_device ? "Cette commande de test sera effacée." : `La commande de ${o.user_name} sera définitivement effacée${o.total_cents > 0 ? " et le client sera remboursé de " + money(o.total_cents) : ""}. À utiliser pour une commande de test ou en double.`,
          "Supprimer", "Retour", true);
        if (ok) act(() => staffDeleteOrder(o.id), "Commande supprimée", true);
      } }, "🗑 Supprimer"),
    ]),
  ]);

  return h("div", { class: "orderFull", role: "dialog", "aria-label": "Commande de " + o.user_name }, [
    h("button", { class: "ovClose", type: "button", "aria-label": "Fermer", onClick: close }, "✕ Fermer"),
    h("div", { class: "ovBody" }, [
      head,
      o.comment ? h("div", { class: "ovComment" }, [h("div", { class: "ovCommentTitle" }, "💬 Commentaire du client"), o.comment]) : null,
      cupBlock, itemsBlock, modeBlock,
      actions,
    ]),
  ]);
}

function staffOrderCard(o) {
  const photo = State.photoCache[o.user_id] || "";
  const cups = o.cup_numbers || [];
  const busyBtns = [];
  const run = async (btn, fn, okMsg) => {
    busyBtns.forEach((b) => (b.disabled = true));
    try { await fn(); if (okMsg) toast(okMsg, "good"); await Promise.all([loadStaffOrders(), loadCups()]); render(); }
    catch (e) { toast(errText(e), "bad"); busyBtns.forEach((b) => (b.disabled = false)); }
  };
  const mk = (cls, label, fn) => { const b = h("button", { class: "btn sm " + cls, type: "button", onClick: () => fn(b) }, label); busyBtns.push(b); return b; };

  const cupChips = cups.map((n) => {
    const cup = State.cups.find((c) => c.number === n);
    const out = cup && cup.status === "in_use" && cup.order_id === o.id;
    return out
      ? h("button", { class: "cupBtn out", type: "button", title: "Toucher quand la tasse est revenue", onClick: () => run(null, () => staffReturnCup(n), `Tasse ${n} disponible`) }, [cupImg(n, 78), h("small", {}, "↩ retourner")])
      : h("span", { class: "cupBtn back" }, [cupImg(n, 78), h("small", {}, "✓ revenue")]);
  });

  const actions = h("div", { class: "actions" });
  const nDrinks = (o.items || []).length;
  const missing = o.personal_mug ? 0 : Math.max(0, nDrinks - cups.length);
  if (o.status === "NOUVELLE") {
    if (!o.personal_mug) actions.appendChild(mk("", "＋ Tasse auto", (b) => run(b, async () => { const n = await staffAssignCup(o.id); toast(`Tasse n° ${n} attribuée`, "good"); })));
    if (missing > 1) actions.appendChild(mk("", `＋ Toutes les tasses (${missing})`, (b) => run(b, async () => { const ns = await staffAssignCups(o.id, missing); toast(`Tasses ${ns.join(", ")} attribuées`, "good"); })));
    const avail = State.cups.filter((c) => c.status === "available");
    if (avail.length && !o.personal_mug && !o.test_device) {
      const sel = h("select", { style: "width:auto;min-height:36px;padding:6px 10px" }, [h("option", { value: "" }, "Choisir…")].concat(avail.map((c) => h("option", { value: String(c.number) }, "n° " + c.number))));
      sel.addEventListener("change", () => { if (sel.value) run(null, async () => { await staffAssignCup(o.id, Number(sel.value)); }, "Tasse attribuée"); });
      sel.title = "Choisir un numéro de tasse précis";
      actions.appendChild(sel);
    }
    actions.appendChild(mk("good", "✔ Complétée", (b) => run(b, () => staffSetStatus(o.id, "COMPLÉTÉE"), "Commande complétée")));
    actions.appendChild(mk("bad", "Annuler", async (b) => {
      const ok = await confirmDialog("Annuler la commande ?", `${o.user_name} sera remboursé·e de ${money(o.total_cents)} et les tasses seront libérées.`, "Annuler la commande", "Retour", true);
      if (ok) run(b, () => staffSetStatus(o.id, "ANNULÉE"), "Commande annulée et remboursée");
    }));
  } else if (o.status === "COMPLÉTÉE") {
    actions.appendChild(mk("", "↩ Remettre en nouvelle", (b) => run(b, () => staffSetStatus(o.id, "NOUVELLE"))));
  }

  actions.appendChild(mk("bad", "🗑 Supprimer", async (b) => {
    const ok = await confirmDialog("Supprimer cette commande ?",
      o.test_device ? "Cette commande de test sera effacée." : `La commande de ${o.user_name} sera définitivement effacée${o.status !== "ANNULÉE" && o.total_cents > 0 ? " et le client sera remboursé de " + money(o.total_cents) : ""}. À utiliser pour une commande de test ou en double.`,
      "Supprimer", "Retour", true);
    if (ok) run(b, () => staffDeleteOrder(o.id), "Commande supprimée");
  }));
  const mugBox = o.status === "ANNULÉE" ? null : h("label", { class: "row small", style: "margin:8px 0 0;color:var(--text);cursor:pointer" }, [
    h("input", { type: "checkbox", checked: !!o.personal_mug, onChange: (e) => run(null, () => staffSetPersonalMug(o.id, e.target.checked), e.target.checked ? "Tasse personnelle" : "Tasse du café") }),
    "☕ Tasse personnelle du client (pas de tasse du café, pas de rappel de retour)"]);

  // photo, tasse (image + numéro), pictogramme livraison/ramassage, local en gros pour une livraison
  const cupsNode = o.personal_mug
    ? h("div", { class: "cups" }, h("span", { class: "cupBtn back" }, [cupImg("perso", 90), h("small", {}, "Tasse personnelle")]))
    : (cups.length ? h("div", { class: "cups" }, cupChips) : null);
  const deliverMode = o.mode === "deliver";
  const modeRow = h("div", { class: "cardMode" }, [
    h("img", { class: "cardPicto", src: deliverMode ? VD.PICTO_DELIVER : VD.PICTO_PICKUP, alt: deliverMode ? "Livraison" : "Ramassage" }),
    deliverMode ? floorBlock(o.location, o.floor, "md") : h("div", { class: "cardModeText" }, ["Ramassage", State.settings.pickup_local ? h("div", { class: "muted small" }, localName(State.settings.pickup_local)) : null]),
  ]);

  return h("div", { class: "order" }, [
    h("div", { class: "orderHead" }, [
      avatar(o.user_name, photo, 56, !photo, true),
      h("div", { class: "who" }, [
        h("b", {}, o.user_name),
        h("div", { class: "small" }, [`${fmtTime(o.created_at_ms)}${dateKey(o.created_at_ms) !== State.staffDate ? " · " + fmtDate(o.created_at_ms) : ""} · `, h("b", {}, o.mode === "pickup" ? "Ramassage" + (State.settings.pickup_local ? " · " + localName(State.settings.pickup_local) : "") : "📍 " + o.location + (o.floor ? " · " + o.floor : ""))]),
        h("div", { class: "small muted" }, `Total ${money(o.total_cents)}${o.free_item ? " · 🎁 gratuite" : ""}`),
      ]),
      h("span", { class: "status " + o.status }, o.status),
    ]),
    cupsNode,
    modeRow,
    h("div", {}, groupItems(o.items).map(({ it, count }) => staffItemRow(it, count))),
    o.comment ? h("div", { class: "ovComment small" }, "💬 " + o.comment) : null,
    o.status === "COMPLÉTÉE" && o.mode === "deliver" ? h("div", { class: "small", style: "margin-top:8px;font-weight:700;color:" + (o.delivered_at ? "var(--good)" : "var(--warn)") },
      o.delivered_at ? "🛒 Livrée à " + fmtTime(new Date(o.delivered_at).getTime()) : "🛒 En attente de livraison") : null,
    mugBox,
    actions,
  ]);
}

function staffItemRow(it, count) {
  const addons = [];
  if (it.syrup) addons.push({ icon: it.syrup.icon, label: LEVELS_SHORT[it.syrup.level] || "", title: it.syrup.name, color: LEVEL_COLORS[it.syrup.level] });
  ADDONS.forEach((a) => { if (it[a.key]) addons.push({ icon: a.icon, label: "×" + it[a.key], title: a.label }); });
  if (it.marshmallows) addons.push({ icon: "guimauves.jpg", label: "", title: "Guimauves" });
  if (it.dairy_free) addons.push({ emoji: "🌱", label: "sans lait", title: "Sans produits laitiers" });
  (it.extras || []).forEach((e) => addons.push({ icon: e.icon || "", emoji: "➕", label: e.name, title: e.name }));
  return h("div", { class: "itemLine" }, [
    it.icon ? iconImg(it.icon, { class: "big", alt: it.name, onClick: () => openImage(it.icon, it.name) }) : null,
    h("div", { class: "desc" }, [
      h("b", {}, (count > 1 ? count + " × " : "") + it.name + (it.free ? " 🎁" : "")),
      h("div", { class: "addons" }, addons.map((a) => h("button", { class: "addon", type: "button", title: a.title, style: a.color ? "border:3px solid " + a.color : "", onClick: () => openAddonBig(a) }, [
        a.icon ? h("img", { src: iconUrl(a.icon), alt: a.title }) : h("span", { style: "padding-left:6px" }, a.emoji), a.label || a.title]))),
    ]),
  ]);
}

/** Agrandit un ajout (pictogramme + nom + quantité) quand le staff touche la pastille. */
function openAddonBig(a) {
  openSheet(a.title, h("div", { style: "text-align:center" }, [
    a.icon ? h("img", { src: iconUrl(a.icon), alt: a.title, style: "width:min(260px,70vw);height:min(260px,70vw);object-fit:contain;border-radius:18px" + (a.color ? ";border:12px solid " + a.color + ";box-sizing:border-box" : "") })
           : h("div", { style: "font-size:7rem;line-height:1.3" }, a.emoji),
    h("h2", { style: "margin:10px 0 0" }, a.title),
    a.label && a.label !== a.title ? h("p", { style: "font-size:1.6rem;font-weight:800;margin:8px auto 0;display:inline-block;padding:4px 18px;border-radius:999px" + (a.color ? ";background:" + a.color + ";color:#fff" : "") }, a.label) : null,
  ]));
}

function exportOrdersCsv() {
  const rows = [["Date", "Heure", "Client", "Local", "Étage", "Mode", "Boissons", "Total", "Statut", "Tasses", "Commentaire"].join(",")];
  State.staffOrders.filter((o) => dateKey(o.created_at_ms) === State.staffDate).sort((a, b) => a.created_at_ms - b.created_at_ms).forEach((o) => {
    const items = (o.items || []).map((it) => `${it.name}${describeItem(it) ? " [" + describeItem(it) + "]" : ""}${it.free ? " (GRATUIT)" : ""}`).join(" ; ");
    rows.push([fmtDate(o.created_at_ms), fmtTime(o.created_at_ms), o.user_name, o.location, o.floor || "", o.mode === "pickup" ? "Ramassage" : "Livraison", items,
      (o.total_cents / 100).toFixed(2).replace(".", ","), o.status, (o.cup_numbers || []).join(" "), o.comment || ""].map(csvEsc).join(","));
  });
  downloadText(`commandes_${State.staffDate}.csv`, rows.join("\n"));
}

/* =========================================================
   CLIENTS : portefeuille + photos
========================================================= */
function renderStaffClients() {
  const q = normKey(StaffUI.userSearch);
  const low = (State.settings || {}).low_balance_cents || 0;
  let list = State.users.filter((u) => !q || normKey(u.name).includes(q) || normKey(u.email).includes(q) || normKey(u.location).includes(q));
  if (StaffUI.userFilter === "nophoto") list = list.filter((u) => !u.has_photo);
  if (StaffUI.userFilter === "low") list = list.filter((u) => u.balance_cents < low);
  const total = list.length;
  const shown = list.slice(0, StaffUI.userLimit);
  ensurePhotos(shown.filter((u) => u.has_photo).map((u) => u.id)).then((n) => { if (n) rerenderClientsList(); }).catch(() => {});

  const search = h("input", { type: "search", placeholder: "Rechercher un nom, un courriel, un local…", value: StaffUI.userSearch, onInput: (e) => {
    StaffUI.userSearch = e.target.value; StaffUI.userLimit = 60; rerenderClientsList();
  } });
  const filters = h("div", { class: "row" }, [["all", "Tous"], ["low", "Solde bas"], ["nophoto", "Sans photo"]].map(([k, label]) =>
    h("button", { class: "btn sm" + (StaffUI.userFilter === k ? " on" : ""), type: "button", onClick: () => { StaffUI.userFilter = k; StaffUI.userLimit = 60; render(); } }, label)));

  const listEl = h("div", { id: "clientsList" }, clientRows(shown, total));
  return staffShell("staff_clients", [
    h("div", { class: "card" }, [
      h("div", { class: "row between" }, [h("h2", { style: "margin:0" }, `Clients (${State.users.length})`),
        h("span", { class: "pill" }, ["Argent dans les portefeuilles : ", h("b", {}, money(State.users.reduce((s, u) => s + u.balance_cents, 0)))])]),
      h("div", { style: "margin:12px 0" }, search), filters,
      h("div", { class: "divider" }), listEl,
    ]),
  ]);
}
function rerenderClientsList() {
  const el = $("#clientsList"); if (!el) return;
  const q = normKey(StaffUI.userSearch);
  const low = (State.settings || {}).low_balance_cents || 0;
  let list = State.users.filter((u) => !q || normKey(u.name).includes(q) || normKey(u.email).includes(q) || normKey(u.location).includes(q));
  if (StaffUI.userFilter === "nophoto") list = list.filter((u) => !u.has_photo);
  if (StaffUI.userFilter === "low") list = list.filter((u) => u.balance_cents < low);
  const shown = list.slice(0, StaffUI.userLimit);
  el.innerHTML = "";
  clientRows(shown, list.length).forEach((n) => el.appendChild(n));
  ensurePhotos(shown.filter((u) => u.has_photo).map((u) => u.id)).then((n) => { if (n) rerenderClientsList(); }).catch(() => {});
}
/** Clé de comparaison des noms (sans accents ni majuscules). */
const nameKey = (s) => normKey(s).replace(/[^a-z]/g, "");
/** Autres comptes qui portent le même nom que u. */
function sameNameUsers(u) { const k = nameKey(u.name); return (State.users || []).filter((x) => x.id !== u.id && k && nameKey(x.name) === k); }
function clientRows(shown, total) {
  const low = (State.settings || {}).low_balance_cents || 0;
  const rows = shown.map((u) => h("div", { class: "userRow" }, [
    avatar(u.name, State.photoCache[u.id], 48, !u.has_photo, true),
    h("div", { class: "meta" }, [h("b", {}, u.name), h("small", {}, `${u.location || "—"} · ${u.email || ""}`),
      sameNameUsers(u).length ? h("small", { class: "dupWarn" }, "⚠️ Nom en double : vérifie le courriel avant de recharger") : null]),
    h("span", { class: "pill " + (u.balance_cents < low ? "warn" : "good") }, [h("b", {}, money(u.balance_cents))]),
    h("div", { class: "row", style: "gap:6px" }, [
      h("button", { class: "btn sm good", type: "button", onClick: () => openTopup(u) }, "＋ Recharger"),
      h("button", { class: "btn sm", type: "button", onClick: () => openUserEdit(u) }, "Profil / photo"),
      h("button", { class: "btn sm", type: "button", onClick: () => openUserHistory(u) }, "Historique"),
    ]),
  ]));
  if (!rows.length) rows.push(h("p", { class: "muted" }, "Aucun client trouvé."));
  if (total > shown.length) rows.push(h("button", { class: "btn block", type: "button", style: "margin-top:10px", onClick: () => { StaffUI.userLimit += 60; rerenderClientsList(); } }, `Afficher plus (${total - shown.length})`));
  return rows;
}

function openTopup(u) {
  let sign = 1;
  const amount = h("input", { type: "number", inputmode: "decimal", step: "0.25", min: "0", placeholder: "Montant ($)", style: "font-size:1.4rem;font-weight:800" });
  const note = h("input", { placeholder: "Note (optionnel) — ex : argent comptant" });
  const err = errBox();
  const quick = h("div", { class: "row" }, [5, 10, 20, 50].map((n) => h("button", { class: "btn", type: "button", onClick: () => { amount.value = String(n); } }, n + " $")));
  const segAdd = h("button", { class: "btn on", type: "button" }, "＋ Ajouter");
  const segSub = h("button", { class: "btn", type: "button" }, "− Retirer (correction)");
  segAdd.onclick = () => { sign = 1; segAdd.classList.add("on"); segSub.classList.remove("on"); };
  segSub.onclick = () => { sign = -1; segSub.classList.add("on"); segAdd.classList.remove("on"); };
  const go = h("button", { class: "btn primary block", type: "button", style: "margin-top:14px" }, "Confirmer");
  go.onclick = async () => {
    err.classList.remove("show");
    const cents = Math.round(parseFloat(String(amount.value).replace(",", ".")) * 100);
    if (!isFinite(cents) || cents <= 0) return showErr(err, "Entre un montant valide.");
    go.disabled = true;
    try {
      const r = await staffTopup(u.id, sign * cents, note.value);
      u.balance_cents = r.balance_cents;
      closeSheet(); toast(`${u.name} : nouveau solde ${money(r.balance_cents)} ✅`, "good"); render();
    } catch (e) { showErr(err, errText(e)); go.disabled = false; }
  };
  const dups = sameNameUsers(u);
  openSheet("Recharger — " + u.name, [
    h("p", { style: "margin:0 0 4px" }, ["Compte : ", h("b", {}, u.email || "—")]),
    dups.length ? h("div", { class: "banner warn" }, [h("b", {}, "⚠️ Attention : " + (dups.length + 1) + " comptes portent ce nom. "), "Recharge celui avec lequel la personne se connecte. Autre(s) compte(s) : ", dups.map((x) => x.email).join(", ")]) : null,
    h("p", { class: "muted" }, ["Solde actuel : ", h("b", {}, money(u.balance_cents))]),
    h("div", { class: "seg", style: "margin-bottom:10px" }, [segAdd, segSub]),
    quick, h("label", {}, "Montant"), amount, h("label", {}, "Note"), note, go, err,
  ]);
  setTimeout(() => amount.focus(), 80);
}

function openUserEdit(u) {
  const err = errBox();
  const name = h("input", { value: u.name }); const loc = h("input", { value: u.location || "" }); const floorSel = floorSelect(u.floor || "");
  const preview = h("div", {}, avatar(u.name, State.photoCache[u.id], 96, !u.has_photo));
  const picker = photoPicker(u.has_photo ? "Changer la photo" : "Ajouter une photo", async (dataUrl) => {
    await staffSetPhoto(u.id, dataUrl); u.has_photo = true; preview.innerHTML = ""; preview.appendChild(avatar(u.name, dataUrl, 96)); toast("Photo enregistrée ✅", "good"); render();
  });
  const save = h("button", { class: "btn good block", type: "button", style: "margin-top:14px", onClick: async () => {
    try { await staffUpdateUser(u.id, name.value, loc.value, floorSel.value); u.name = name.value.trim(); u.location = loc.value.trim(); u.floor = floorSel.value; closeSheet(); toast("Profil mis à jour ✅", "good"); render(); }
    catch (e) { showErr(err, errText(e)); }
  } }, "Enregistrer le nom / local");
  openSheet("Profil — " + u.name, [
    h("div", { class: "row", style: "gap:14px" }, [preview, h("div", {}, [h("div", { class: "muted small" }, u.email || ""), picker])]),
    h("p", { class: "muted small", style: "margin-top:10px" }, "Astuce : télécharge les photos depuis le dossier OneDrive de l'école, puis choisis-les ici (recadrées automatiquement en carré)."),
    h("label", {}, "Nom"), name, h("label", {}, "Local par défaut"), loc, h("label", {}, "Étage"), floorSel, save, err,
  ]);
}

async function openUserHistory(u) {
  const body = h("div", {}, h("div", { class: "spinner" }));
  openSheet("Historique — " + u.name, body);
  try {
    const tx = await staffUserTx(u.id, 60);
    body.innerHTML = "";
    body.appendChild(h("p", { class: "muted" }, ["Solde : ", h("b", {}, money(u.balance_cents))]));
    if (!tx.length) body.appendChild(h("p", { class: "muted" }, "Aucun mouvement."));
    tx.forEach((t) => {
      const label = { topup: "Recharge", order: "Commande", refund: "Remboursement", adjust: "Ajustement" }[t.kind] || t.kind;
      body.appendChild(h("div", { class: "txRow" }, [
        h("span", {}, [`${fmtDate(new Date(t.created_at).getTime())} ${fmtTime(new Date(t.created_at).getTime())} · ${label}`, t.note ? h("span", { class: "muted small" }, " — " + t.note) : null]),
        h("span", { class: t.amount_cents >= 0 ? "pos" : "neg" }, (t.amount_cents >= 0 ? "+" : "−") + money(Math.abs(t.amount_cents))),
      ]));
    });
  } catch (e) { body.innerHTML = ""; body.appendChild(h("p", { class: "error show" }, errText(e))); }
}

/* =========================================================
   TASSES
========================================================= */
function renderStaffCups() {
  const byOrder = {};
  State.staffOrders.forEach((o) => { byOrder[o.id] = o; });
  const inUse = State.cups.filter((c) => c.status === "in_use").length;
  const countInput = h("input", { type: "number", min: "1", max: "300", value: String((State.settings || {}).cup_count || State.cups.length), style: "max-width:110px" });
  const saveCount = h("button", { class: "btn sm good", type: "button", onClick: async () => {
    try { await staffSetCupCount(parseInt(countInput.value, 10)); await Promise.all([loadSettings(), loadCups()]); toast("Nombre de tasses mis à jour ✅", "good"); render(); }
    catch (e) { toast(errText(e), "bad"); }
  } }, "Enregistrer");
  const tiles = State.cups.map((c) => {
    const o = c.order_id ? byOrder[c.order_id] : null;
    const use = c.status === "in_use";
    return h("button", { class: "cupTile " + (use ? "use" : "free"), type: "button",
      onClick: async () => {
        if (!use) return toast(`Tasse ${c.number} disponible`);
        const ok = await confirmDialog(`Tasse n° ${c.number}`, `${o ? "Commande de " + o.user_name + ". " : ""}Marquer cette tasse comme retournée et disponible ?`, "Tasse retournée", "Non");
        if (ok) { try { await staffReturnCup(c.number); await loadCups(); toast(`Tasse ${c.number} disponible ✅`, "good"); render(); } catch (e) { toast(errText(e), "bad"); } }
      } }, [cupImg(c.number, 64), h("small", {}, use ? (o ? o.user_name : (c.user_name || "en usage")) : "disponible")]);
  });
  return staffShell("staff_cups", [h("div", { class: "card" }, [
    h("div", { class: "row between" }, [h("h2", { style: "margin:0" }, "Tasses numérotées"), h("span", { class: "pill" }, [h("b", {}, String(inUse)), ` en usage / ${State.cups.length}`])]),
    h("p", { class: "muted small" }, "Une tasse est attribuée à chaque commande (bouton « Tasse auto » ou choix manuel). Touche une tasse en usage quand elle est revenue."),
    h("div", { class: "row", style: "margin:10px 0" }, [h("b", {}, "Nombre total de tasses"), countInput, saveCount]),
    h("div", { class: "cupGrid" }, tiles),
  ])]);
}

/* =========================================================
   MENU
========================================================= */
/** Champ de prix avec le signe $ devant. */
function moneyInput(cents, onChange, label) {
  return h("div", { class: "moneyInput" }, [
    h("span", { "aria-hidden": "true" }, "$"),
    h("input", { type: "number", inputmode: "decimal", step: "0.05", min: "0", "aria-label": label || "Prix en dollars", value: ((cents || 0) / 100).toFixed(2),
      onChange: (e) => onChange(Math.max(0, Math.round((parseFloat(e.target.value) || 0) * 100))) }),
  ]);
}
async function uploadMenuImage(file, key) {
  const dataUrl = await resizeImageToDataUrl(file, 512, 0.85);
  // data URL -> Blob sans fetch() (la politique de sécurité bloque fetch sur data:)
  const bin = atob(dataUrl.split(",")[1]); const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const blob = new Blob([bytes], { type: "image/jpeg" });
  const path = key + "-" + Date.now() + ".jpg";
  const up = await sb.storage.from("menu-images").upload(path, blob, { contentType: "image/jpeg" });
  if (up.error) throw up.error;
  return sb.storage.from("menu-images").getPublicUrl(path).data.publicUrl;
}
/** Bouton image (téléverse dans Supabase Storage, met l'adresse dans obj.icon). */
function imagePicker(obj, keyBase, small) {
  const file = h("input", { type: "file", accept: "image/*", style: "display:none", onChange: async (e) => {
    const f = e.target.files && e.target.files[0]; if (!f) return;
    try { toast("Téléversement de l'image…"); obj.icon = testId() ? await resizeImageToDataUrl(f, 512, 0.85) : await uploadMenuImage(f, keyBase); toast("Image ajoutée ✅ (pense à enregistrer le menu)", "good"); render(); }
    catch (er) { console.warn(er); toast("Impossible de téléverser l'image : " + ((er && er.message) || "erreur"), "bad"); }
  } });
  const btn = h("button", { class: "prodPic" + (small ? " sm" : ""), type: "button", title: "Changer l'image", onClick: () => file.click() },
    obj.icon ? [iconImg(obj.icon, { alt: "", class: "" }), h("small", {}, "Changer")] : [h("span", { style: "font-size:1.4rem" }, "📷"), h("small", {}, "Image")]);
  return [file, btn];
}
function renderStaffMenu() {
  if (!StaffUI.menuDraft) StaffUI.menuDraft = JSON.parse(JSON.stringify(menu()));
  const m = StaffUI.menuDraft;
  if (!Array.isArray(m.drinks)) m.drinks = [];
  const slug = (s) => normKey(s).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "item";
  const uid = (base, list) => { let id = slug(base), n = 2; const root = id; while (list.some((x) => x.id === id)) id = root + "-" + n++; return id; };

  const drinkCards = m.drinks.map((d, i) => {
    if (!Array.isArray(d.extras)) d.extras = [];
    const [file, pic] = imagePicker(d, d.id || "produit");
    const extraRows = d.extras.map((x, k) => {
      const [xfile, xpic] = imagePicker(x, (d.id || "produit") + "-" + (x.id || "ajout"), true);
      return h("div", { class: "extraRow" }, [
        xfile, xpic,
        h("div", { class: "extraMain" }, [
          h("input", { value: x.name, placeholder: "Nom de l'ajout", maxlength: "40", "aria-label": "Nom de l'ajout", onChange: (e) => { x.name = e.target.value.trim() || x.name; } }),
          moneyInput(x.priceCents, (c) => { x.priceCents = c; }, "Prix de l'ajout"),
        ]),
        h("button", { class: "btn sm bad", type: "button", "aria-label": "Retirer cet ajout", onClick: () => { d.extras.splice(k, 1); render(); } }, "✕"),
      ]);
    });
    return h("div", { class: "prodCard" }, [
      h("div", { class: "prodTop" }, [file, pic, h("div", { class: "prodMain" }, [
        h("input", { value: d.name, maxlength: "40", "aria-label": "Nom du produit", onChange: (e) => { d.name = e.target.value.trim() || d.name; } }),
        h("div", { class: "row", style: "gap:10px;margin-top:8px" }, [
          moneyInput(d.priceCents, (c) => { d.priceCents = c; }, "Prix du produit"),
          h("label", { class: "row", style: "margin:0;color:var(--text);cursor:pointer" }, [h("input", { type: "checkbox", checked: d.available !== false, onChange: (e) => { d.available = e.target.checked; } }), "Offert"]),
        ]),
      ])]),
      h("div", { class: "prodExtras" }, [
        h("b", { class: "small" }, "Ajouts au choix du client (optionnel)"),
        extraRows,
        h("button", { class: "btn sm", type: "button", onClick: () => { d.extras.push({ id: uid("ajout", d.extras), name: "Nouvel ajout", priceCents: 0 }); render(); } }, "＋ Ajouter un ajout"),
      ]),
      h("div", { class: "row between", style: "margin-top:10px" }, [
        h("label", { class: "row", style: "margin:0;color:var(--text);cursor:pointer;flex:1;flex-wrap:nowrap" }, [
          h("input", { type: "checkbox", checked: !!d.simple, onChange: (e) => { d.simple = e.target.checked; } }),
          h("span", { class: "small" }, "Produit simple (sans sirop ni lait/sucre)")]),
        h("button", { class: "btn sm bad", type: "button", onClick: async () => { if (await confirmDialog("Supprimer ce produit ?", d.name + " sera retiré du menu une fois le menu enregistré.", "Supprimer", "Retour", true)) { m.drinks.splice(i, 1); render(); } } }, "Supprimer"),
      ]),
    ]);
  });
  const syrupRows = (m.syrups || []).map((s) => h("div", { class: "editRow", style: "grid-template-columns:1fr auto" }, [
    h("input", { value: s.name, onChange: (e) => { s.name = e.target.value.trim() || s.name; } }),
    h("label", { class: "row", style: "margin:0;color:var(--text);cursor:pointer" }, [h("input", { type: "checkbox", checked: s.available !== false, onChange: (e) => { s.available = e.target.checked; } }), "Offert"]),
  ]));

  const addBtn = h("button", { class: "btn good block", type: "button", onClick: () => {
    m.drinks.push({ id: uid("produit", m.drinks), name: "Nouveau produit", priceCents: 200, icon: "", available: true, simple: true, extras: [] });
    render(); setTimeout(() => { const cards = document.querySelectorAll(".prodCard"); const last = cards[cards.length - 1]; if (last) { last.scrollIntoView({ behavior: "smooth", block: "center" }); const inp = last.querySelector("input[aria-label='Nom du produit']"); if (inp) inp.select(); } }, 50);
  } }, "＋ Nouveau produit");
  const surcharge = moneyInput(m.syrupSurchargeCents || 0, (c) => { m.syrupSurchargeCents = c; }, "Supplément sirop");

  const save = h("button", { class: "btn primary block", type: "button", style: "margin-top:14px", onClick: async () => {
    try { await staffSaveSetting("menu", m); StaffUI.menuDraft = null; await loadSettings(); toast("Menu enregistré ✅", "good"); render(); }
    catch (e) { toast(errText(e), "bad"); }
  } }, "💾 Enregistrer le menu");

  return staffShell("staff_menu", [h("div", { class: "grid2 even" }, [
    h("div", { class: "card" }, [h("h2", {}, "Produits"), h("p", { class: "muted small" }, "Touche l'image pour la changer. Décoche « Offert » pour masquer un produit sans le supprimer. N'oublie pas d'enregistrer le menu."),
      h("div", {}, drinkCards), h("div", { style: "margin-top:12px" }, addBtn)]),
    h("div", { class: "card" }, [h("h2", {}, "Sirops"), h("div", {}, syrupRows),
      h("div", { class: "divider" }), h("div", { class: "row" }, [h("b", {}, "Supplément avec sirop"), surcharge]), save]),
  ])]);
}

/* =========================================================
   HORAIRES
========================================================= */
function renderStaffHours() {
  const s = State.settings;
  const hours = JSON.parse(JSON.stringify(s.hours || {}));
  const periods = JSON.parse(JSON.stringify(s.periods || []));
  const persistHours = async () => { try { await staffSaveSetting("hours", hours); await loadSettings(); render(); } catch (e) { toast(errText(e), "bad"); } };

  const grid = h("div", { class: "periodGrid" }, DAY_KEYS.map((day) => h("div", { class: "dayBox" }, [
    h("div", { class: "row between" }, [h("b", {}, DAY_LABELS[day]), h("span", { class: "pill" }, `${(hours[day] || []).length} période(s)`)]),
    h("div", { class: "pRow" }, periods.map((p) => h("button", { class: "pBtn" + ((hours[day] || []).includes(p.k) ? " on" : ""), type: "button", onClick: () => {
      const arr = hours[day] || []; const i = arr.indexOf(p.k);
      if (i >= 0) arr.splice(i, 1); else arr.push(p.k);
      hours[day] = arr.sort((a, b) => periods.findIndex((x) => x.k === a) - periods.findIndex((x) => x.k === b));
      persistHours();
    } }, p.k))),
  ])));

  const perRows = periods.map((p) => h("div", { class: "perRow" }, [
    h("b", {}, p.k),
    h("input", { type: "time", value: p.start, "aria-label": "Début " + p.k, onChange: (e) => { p.start = e.target.value; } }),
    h("span", { "aria-hidden": "true" }, "→"),
    h("input", { type: "time", value: p.end, "aria-label": "Fin " + p.k, onChange: (e) => { p.end = e.target.value; } }),
  ]));
  const savePer = h("button", { class: "btn sm good", type: "button", onClick: async () => {
    try { await staffSaveSetting("periods", periods); await loadSettings(); toast("Périodes enregistrées ✅", "good"); render(); } catch (e) { toast(errText(e), "bad"); }
  } }, "Enregistrer les heures des périodes");

  const unset = !timedPeriods().length;
  return staffShell("staff_hours", [unset ? h("div", { class: "banner" }, [h("b", {}, "Heures des périodes non renseignées. "), "Tant qu'elles sont vides, le café est considéré ouvert en tout temps (aucun message « fermé »). Entre les heures de chaque période dans la carte de droite, puis enregistre."]) : null, h("div", { class: "grid2 even" }, [
    h("div", { class: "card" }, [h("h2", {}, "Jours et périodes d'ouverture"), h("p", { class: "muted small" }, "Active les périodes où le café est ouvert. Hors de ces périodes, les clients voient « fermé » mais peuvent quand même commander pour la prochaine ouverture."), grid]),
    h("div", { class: "card" }, [h("h2", {}, "Heures des périodes"), h("p", { class: "muted small" }, "À ajuster selon l'horaire de l'école."), h("div", {}, perRows), h("div", { style: "margin-top:10px" }, savePer)]),
  ])]);
}

/* =========================================================
   RAPPORTS
========================================================= */
function monthRange(ym) {
  const [y, m] = ym.split("-").map(Number);
  const last = new Date(y, m, 0).getDate();
  return [`${ym}-01`, `${ym}-${pad2(last)}`];
}
async function loadReport() {
  StaffUI.reportBusy = true; render();
  try { const [from, to] = monthRange(StaffUI.reportMonth); StaffUI.report = await staffReport(from, to); }
  catch (e) { toast(errText(e), "bad"); StaffUI.report = null; }
  StaffUI.reportBusy = false; render();
}
function renderStaffReport() {
  const r = StaffUI.report;
  // chargement automatique à l'ouverture de l'onglet (une seule tentative, « Actualiser » permet de réessayer)
  if (!r && !StaffUI.reportBusy && !StaffUI.reportTried) { StaffUI.reportTried = true; setTimeout(loadReport, 0); }
  const [ry, rm] = StaffUI.reportMonth.split("-").map(Number);
  const nowY = new Date().getFullYear();
  const setMonth = (y, mo) => { StaffUI.reportMonth = y + "-" + pad2(mo); StaffUI.report = null; loadReport(); };
  const monthSel = h("select", { style: "width:auto", "aria-label": "Mois", onChange: (e) => setMonth(ry, Number(e.target.value)) },
    MOIS_FR.map((n, k) => h("option", { value: String(k + 1), selected: k + 1 === rm }, n.charAt(0).toUpperCase() + n.slice(1))));
  const yearSel = h("select", { style: "width:auto", "aria-label": "Année", onChange: (e) => setMonth(Number(e.target.value), rm) },
    [nowY + 1, nowY, nowY - 1, nowY - 2].map((y) => h("option", { value: String(y), selected: y === ry }, String(y))));
  const monthInput = h("div", { class: "row", style: "gap:6px" }, [monthSel, yearSel]);
  const body = [];
  if (StaffUI.reportBusy) body.push(h("div", { class: "spinner" }));
  else if (!r) body.push(h("p", { class: "muted" }, "Choisis un mois pour voir le roulement d'argent."));
  else {
    const kpi = (label, val) => h("div", { class: "kpi" }, [h("small", {}, label), h("b", {}, val)]);
    body.push(h("div", { class: "kpis" }, [
      kpi("Ventes (boissons)", money(r.sales_cents)), kpi("Recharges encaissées", money(r.topups_cents)),
      kpi("Remboursements", money(r.refunds_cents)), kpi("Argent dans les portefeuilles (maintenant)", money(r.outstanding_cents)),
      kpi("Commandes", String(r.orders)), kpi("Boissons servies", String(r.drinks)), kpi("Boissons gratuites", String(r.free_drinks)), kpi("Corrections manuelles", money(r.adjusts_cents)),
    ]));
    body.push(h("p", { class: "muted small" }, "Ventes = argent « dépensé » en boissons. Recharges = argent comptant remis au café. L'écart entre les deux est l'argent qui reste dans les portefeuilles."));
    const rows = (r.days || []).map((d) => h("tr", {}, [h("td", {}, dmyFr(d.d)), h("td", {}, String(d.orders)), h("td", {}, String(d.drinks)), h("td", {}, money(d.sales)), h("td", {}, money(d.topups))]));
    body.push(h("div", { class: "tblWrap" }, h("table", { class: "tbl" }, [h("thead", {}, h("tr", {}, [["Jour", "Jour"], ["Cmd.", "Commandes"], ["Bois.", "Boissons"], ["Ventes", "Ventes"], ["Rech.", "Recharges"]].map(([t, f]) => h("th", { title: f }, t)))), h("tbody", {}, rows)])));
    body.push(h("p", { class: "muted small", style: "margin:6px 0 0" }, "Cmd. = commandes · Bois. = boissons · Rech. = recharges"));
    if ((r.top || []).length) body.push(h("div", { style: "margin-top:14px" }, [h("h3", {}, "Boissons les plus populaires"), h("p", {}, r.top.map((t) => `${t.name} (${t.n})`).join(" · "))]));
    body.push(h("div", { class: "actions" }, [
      h("button", { class: "btn", type: "button", onClick: () => exportReportCsv(r) }, "⬇ Résumé par jour (CSV)"),
      h("button", { class: "btn", type: "button", onClick: () => exportTxCsv() }, "⬇ Détail des mouvements du portefeuille (CSV)"),
    ]));
  }
  return staffShell("staff_report", [h("div", { class: "card" }, [
    h("div", { class: "row between" }, [h("h2", { style: "margin:0" }, "Rapport — " + monthLabelFr(StaffUI.reportMonth)), h("div", { class: "row" }, [monthInput, h("button", { class: "btn sm", type: "button", onClick: () => loadReport() }, "Actualiser")])]),
    h("div", { class: "divider" }), h("div", {}, body),
  ])]);
}
function exportReportCsv(r) {
  const c = (v) => (v / 100).toFixed(2).replace(".", ",");
  const rows = [["Jour", "Commandes", "Boissons", "Ventes ($)", "Recharges ($)", "Corrections ($)", "Remboursements ($)"].join(",")];
  (r.days || []).forEach((d) => rows.push([d.d, d.orders, d.drinks, c(d.sales), c(d.topups), c(d.adjusts), c(d.refunds)].map(csvEsc).join(",")));
  rows.push(["TOTAL", r.orders, r.drinks, c(r.sales_cents), c(r.topups_cents), c(r.adjusts_cents), c(r.refunds_cents)].map(csvEsc).join(","));
  downloadText(`rapport_${StaffUI.reportMonth}.csv`, rows.join("\n"));
}
async function exportTxCsv() {
  try {
    const [from, to] = monthRange(StaffUI.reportMonth);
    const [y, m] = StaffUI.reportMonth.split("-").map(Number);
    const tx = await staffTxBetween(new Date(y, m - 1, 1).toISOString(), new Date(y, m, 1).toISOString());
    const names = {}; State.users.forEach((u) => { names[u.id] = u.name; });
    if (!State.users.length) await loadUsers().then(() => State.users.forEach((u) => { names[u.id] = u.name; }));
    const label = { topup: "Recharge", order: "Commande", refund: "Remboursement", adjust: "Correction" };
    const rows = [["Date", "Heure", "Client", "Type", "Montant ($)", "Solde après ($)", "Note"].join(",")];
    tx.forEach((t) => { const ms = new Date(t.created_at).getTime();
      rows.push([fmtDate(ms), fmtTime(ms), names[t.user_id] || t.user_id, label[t.kind] || t.kind, (t.amount_cents / 100).toFixed(2).replace(".", ","), (t.balance_after / 100).toFixed(2).replace(".", ","), t.note || ""].map(csvEsc).join(",")); });
    downloadText(`portefeuille_${from.slice(0, 7)}.csv`, rows.join("\n"));
  } catch (e) { toast(errText(e), "bad"); }
}

/* =========================================================
   RÉGLAGES
========================================================= */
function renderStaffSettings() {
  const s = State.settings;
  const lowInput = h("input", { type: "number", step: "0.5", min: "0", value: String(s.low_balance_cents / 100), style: "max-width:120px" });
  const creditInput = h("input", { type: "number", step: "1", min: "0", value: String((s.credit_limit_cents || 0) / 100), style: "max-width:120px" });
  const newPass = h("input", { type: "password", autocomplete: "new-password", placeholder: "Nouveau mot de passe staff (8 caractères min.)" });
  const newPass2 = h("input", { type: "password", autocomplete: "new-password", placeholder: "Répète le nouveau mot de passe" });
  const content = h("div", { class: "grid2 even" }, [
    h("div", { class: "card" }, [
      h("h2", {}, "Commandes"),
      h("label", { class: "row", style: "color:var(--text);cursor:pointer" }, [
        h("input", { type: "checkbox", checked: s.require_photo, onChange: async (e) => { try { await staffSaveSetting("require_photo", e.target.checked); await loadSettings(); toast("Réglage enregistré ✅", "good"); render(); } catch (er) { toast(errText(er), "bad"); } } }),
        h("span", {}, "Photo de profil obligatoire pour commander")]),
      h("div", { class: "divider" }),
      h("label", { style: "margin-top:0" }, "Découvert maximal autorisé ($) — un client peut commander à crédit jusqu'à ce montant négatif"),
      h("div", { class: "row" }, [creditInput, h("button", { class: "btn sm good", type: "button", onClick: async () => {
        try { await staffSaveSetting("credit_limit_cents", Math.round((parseFloat(creditInput.value) || 0) * 100)); await loadSettings(); toast("Découvert enregistré ✅", "good"); render(); } catch (e) { toast(errText(e), "bad"); }
      } }, "Enregistrer")]),
      h("div", { class: "divider" }),
      h("label", { style: "margin-top:0" }, "Alerte « solde bas » sous ($)"),
      h("div", { class: "row" }, [lowInput, h("button", { class: "btn sm good", type: "button", onClick: async () => {
        try { await staffSaveSetting("low_balance_cents", Math.round((parseFloat(lowInput.value) || 0) * 100)); await loadSettings(); toast("Seuil enregistré ✅", "good"); render(); } catch (e) { toast(errText(e), "bad"); }
      } }, "Enregistrer")]),
    ]),
    h("div", { class: "card" }, [
      h("h2", {}, "Notifications"),
      pushSupported()
        ? h("div", {}, [h("p", { class: "muted small" }, "Active les notifications sur cet appareil pour être averti à chaque nouvelle commande."),
            h("button", { class: "btn block", type: "button", onClick: async () => { try { await enablePush("staff"); toast("Notifications activées ✅", "good"); } catch (e) { toast(pushErrorText(e), "bad"); } } }, "🔔 Activer les notifications")])
        : h("p", { class: "muted" }, "Les notifications push ne sont pas encore configurées."),
      h("div", { class: "divider" }),
      h("p", { class: "muted small" }, "Sur iPad/iPhone : ouvre le site dans Safari → Partager → « Sur l'écran d'accueil », puis lance l'app depuis l'icône."),
    ]),
  ]);
  const passCard = h("div", { class: "card" }, [
    h("h2", {}, "Mot de passe staff"),
    h("p", { class: "muted small" }, "Ce mot de passe est partagé par tous les membres du café : quiconque le connaît peut entrer dans l'espace staff. Change-le si quelqu'un d'externe l'a obtenu ; les appareils déjà connectés restent connectés jusqu'à leur déconnexion."),
    newPass, h("div", { style: "height:8px" }), newPass2,
    h("div", { style: "margin-top:10px" }, h("button", { class: "btn good", type: "button", onClick: async () => {
      if (newPass.value.length < 8) return toast("8 caractères minimum.", "bad");
      if (newPass.value !== newPass2.value) return toast("Les deux mots de passe ne sont pas identiques.", "bad");
      try { const r = await sb.auth.updateUser({ password: newPass.value }); if (r.error) throw r.error; newPass.value = ""; newPass2.value = ""; toast("Mot de passe staff modifié ✅", "good"); }
      catch (e) { toast(errText(e, "Modification impossible."), "bad"); }
    } }, "Changer le mot de passe")),
  ]);
  const mugInput = h("input", { type: "number", min: "0", max: "720", step: "1", value: String(s.mug_reminder_hours != null ? s.mug_reminder_hours : 48), style: "max-width:110px" });
  const mugCard = h("div", { class: "card" }, [
    h("h2", {}, "Retour des tasses"),
    h("label", { style: "margin-top:0" }, "Rappel de retour de tasse après (heures) — 0 pour désactiver"),
    h("div", { class: "row" }, [mugInput, h("button", { class: "btn sm good", type: "button", onClick: async () => {
      try { await staffSaveSetting("mug_reminder_hours", Math.max(0, Math.round(parseFloat(mugInput.value) || 0))); await loadSettings(); toast("Rappel enregistré ✅", "good"); render(); } catch (e) { toast(errText(e), "bad"); }
    } }, "Enregistrer")]),
    h("p", { class: "muted small" }, "Le client reçoit une notification si sa tasse n'est pas revenue après ce délai (une seule fois par commande, vérifié chaque matin). Pour un client qui apporte sa propre tasse, coche « Tasse personnelle » sur sa commande : aucun rappel."),
  ]);
  return staffShell("staff_settings", [content, mugCard, passCard]);
}
