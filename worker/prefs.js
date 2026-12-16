// Email preferences and snooze.
// Lists are opt OUT tags ("pref - no ..."), so nobody already on her list changes until they choose.
// A snooze is a tag ("snooze - <series>" or "snooze - all"). Sends must exclude these tags.
// KV "email-snoozes" remembers who is snoozed and until when; the cron removes expired ones.

export const LISTS = [
  { id: "letter", name: "My letter", about: "Personal stories, plus a quick note on what's open", off: "pref - no letter" },
  { id: "retreats", name: "Retreats and events", about: "", off: "pref - no retreats" },
  { id: "offerings", name: "Other offerings", about: "Land stays, mentorship, online programs and more", off: "pref - no offerings" }
];
const SERIES_KEY = "email-series", SNOOZE_KEY = "email-snoozes";
// Each series points at the GHL workflow that sends it, so the admin can name and open it.
const DEFAULT_SERIES = [
  { id: "newsletter", name: "The Newsletter", workflowId: "85742c5a-23a1-41da-b4e3-ef9a44a9783c", snooze: true, ready: false },
  { id: "retreat-waitlist", name: "Retreat Wait List Emails", workflowId: "f38ccbac-57b2-4b5b-b009-9f4e6c8a65c1", snooze: true, ready: false }
];
const MONTHS = [1, 2, 3];

const tagFor = (key) => "snooze - " + key;
const series = async (env) => ((await env.CONFIG.get(SERIES_KEY, "json")) || DEFAULT_SERIES)
  .map((s) => ({ ...s, workflowId: s.workflowId || (DEFAULT_SERIES.find((d) => d.id === s.id) || {}).workflowId || "" }));
const snoozes = async (env) => (await env.CONFIG.get(SNOOZE_KEY, "json")) || {};
const saveSnoozes = (env, all) => env.CONFIG.put(SNOOZE_KEY, JSON.stringify(all));
const validId = (id) => /^[A-Za-z0-9]{15,30}$/.test(String(id || ""));
const addMonths = (n, from = new Date()) => { const d = new Date(from); d.setMonth(d.getMonth() + n); return d.toISOString(); };

async function call(ctx, method, path, body) {
  const res = await fetch(ctx.BASE + path, { method, headers: ctx.headers, body: body ? JSON.stringify(body) : undefined });
  if (!res.ok) throw new Error(`The CRM did not answer (${res.status}).`);
  return res.json();
}
async function contact(ctx, id) {
  if (!validId(id)) throw new Error("That link is not valid.");
  const c = (await call(ctx, "GET", "/contacts/" + id)).contact;
  if (!c || c.locationId !== ctx.LOCATION_ID) throw new Error("That link is not valid.");
  return c;
}
// Add and remove tags one direction at a time. Never send tags in an upsert: it replaces them all.
async function tags(ctx, id, add, remove) {
  if (add.length) await call(ctx, "POST", `/contacts/${id}/tags`, { tags: add });
  if (remove.length) await call(ctx, "DELETE", `/contacts/${id}/tags`, { tags: remove });
}
const listState = (have) => Object.fromEntries(LISTS.map((l) => [l.id, !have.includes(l.off)]));
const unsubscribed = (c) => !!c.dnd || ((c.dndSettings || {}).Email || {}).status === "active";

function listChanges(wanted, have) {
  const add = [], remove = [];
  for (const l of LISTS) {
    if (typeof (wanted || {})[l.id] !== "boolean") continue;
    if (wanted[l.id] && have.includes(l.off)) remove.push(l.off);
    if (!wanted[l.id] && !have.includes(l.off)) add.push(l.off);
  }
  // "subscribed - <topic>" follows the choice for anyone who came through the subscribe page.
  if (have.includes("subscribed")) for (const l of LISTS) {
    const want = (wanted || {})[l.id], tag = "subscribed - " + l.id;
    if (want === true && !have.includes(tag)) add.push(tag);
    if (want === false && have.includes(tag)) remove.push(tag);
  }
  return { add, remove };
}

function view(c, all, list) {
  const have = c.tags || [];
  const mine = (all[c.id] || {}).items || {};
  const on = (key) => have.includes(tagFor(key));
  return {
    lists: listState(have),
    pause: on("all") ? { until: mine.all || null } : null,
    series: list.filter((s) => (s.snooze && s.ready) || on(s.id)).map((s) => ({ id: s.id, name: s.name, snoozed: on(s.id), until: mine[s.id] || null })),
    unsubscribed: unsubscribed(c)
  };
}

// ---------- public: kerry's readers ----------

export async function prefsGet(env, ctx, id) {
  const c = await contact(ctx, id);
  return { ...view(c, await snoozes(env), await series(env)), about: LISTS.map(({ id, name, about }) => ({ id, name, about })) };
}

// body: { c, lists:{letter:bool,...}, pause: 0|1|2|3 (omit to leave), series: { <id>: bool snoozed } }
export async function prefsSave(env, ctx, body) {
  const c = await contact(ctx, body.c);
  const have = c.tags || [];
  const { add, remove } = listChanges(body.lists, have);
  const all = await snoozes(env);
  const rec = all[c.id] || { items: {} };
  rec.name = [c.firstName, c.lastName].filter(Boolean).join(" ");
  rec.email = c.email || "";
  const set = (key, until) => { rec.items[key] = until; if (!have.includes(tagFor(key))) add.push(tagFor(key)); };
  const clear = (key) => { delete rec.items[key]; if (have.includes(tagFor(key))) remove.push(tagFor(key)); };

  if (MONTHS.includes(body.pause)) set("all", addMonths(body.pause));
  else if (body.pause === 0) clear("all");
  for (const s of await series(env)) {
    const want = (body.series || {})[s.id];
    if (want === true && s.snooze && s.ready && !have.includes(tagFor(s.id))) set(s.id, null);
    if (want === false) clear(s.id);
  }
  await tags(ctx, c.id, add, remove);
  if (Object.keys(rec.items).length) all[c.id] = rec; else delete all[c.id];
  await saveSnoozes(env, all);
  const now = [...have.filter((t) => !remove.includes(t)), ...add];
  return view({ ...c, tags: now }, all, await series(env));
}

export async function prefsSubscribe(env, ctx, body, ip) {
  if (body.website) return { ok: true }; // honeypot
  const email = String(body.email || "").trim().toLowerCase();
  const firstName = String(body.firstName || "").trim().slice(0, 60);
  if (!firstName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Please add your first name and email.");
  if (!LISTS.some((l) => (body.lists || {})[l.id] === true)) throw new Error("Pick at least one thing to hear about.");
  const key = `rl:subscribe:${ip}:${new Date().toISOString().slice(0, 13)}`;
  const used = Number((await env.CONFIG.get(key)) || 0);
  if (used >= 8) throw new Error("Too many tries. Please wait an hour.");
  await env.CONFIG.put(key, String(used + 1), { expirationTtl: 7200 });

  const up = await call(ctx, "POST", "/contacts/upsert", { locationId: ctx.LOCATION_ID, email, firstName, source: "Subscribe page" });
  const id = (up.contact && up.contact.id) || up.id;
  const have = (up.contact && up.contact.tags) || [];
  // A public form can only turn things ON for someone already in the CRM; it never switches a list off for them.
  const wanted = up.new ? body.lists : Object.fromEntries(Object.entries(body.lists).filter(([, v]) => v === true));
  const { add, remove } = listChanges(wanted, have);
  if (body.lists.letter && !have.includes("newsletter")) add.push("newsletter"); // fires her Newsletter workflow
  add.push("subscribed", ...LISTS.filter((l) => body.lists[l.id] === true && !have.includes("subscribed - " + l.id)).map((l) => "subscribed - " + l.id));
  await tags(ctx, id, [...new Set(add)], remove);
  // Added last, so the topic tags are in place when the confirmation workflow starts.
  // Taken off first so that signing up again sends the confirmation again.
  if (have.includes("trigger - subscribed")) await tags(ctx, id, [], ["trigger - subscribed"]);
  await tags(ctx, id, ["trigger - subscribed"], []);
  return { ok: true };
}

// ---------- admin ----------

// Read live, so a workflow built later shows up in the picker on its own. null = could not read.
async function workflows(ctx) {
  try {
    const found = await call(ctx, "GET", "/workflows/?locationId=" + ctx.LOCATION_ID);
    return (found.workflows || []).map((w) => ({ id: w.id, name: w.name, published: w.status === "published" }))
      .sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));
  } catch (err) { return null; }
}

export async function prefsAdminGet(env, ctx) {
  const all = await snoozes(env);
  const list = await series(env);
  const nameOf = (key) => (key === "all" ? "Everything (paused)" : (list.find((s) => s.id === key) || { name: key }).name);
  const snoozed = Object.entries(all).flatMap(([c, r]) => Object.entries(r.items).map(([key, until]) => ({ c, key, name: r.name, email: r.email, what: nameOf(key), until })));
  return { workflows: await workflows(ctx), locationId: ctx.LOCATION_ID, series: list, snoozed: snoozed.sort((a, b) => String(a.name).localeCompare(b.name)), lists: LISTS.map(({ id, name }) => ({ id, name })) };
}

export async function prefsSeriesSave(env, input) {
  const seen = new Set();
  const out = (Array.isArray(input.series) ? input.series : []).slice(0, 30).map((s) => {
    const name = String(s.name || "").trim().slice(0, 80);
    const workflowId = /^[A-Za-z0-9-]{10,60}$/.test(s.workflowId || "") ? s.workflowId : "";
    if (!workflowId) throw new Error("Pick the workflow for each series.");
    if (!name) throw new Error("Each series needs a name.");
    let id = String(s.id || name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "series";
    if (id === "all") id = "series-all";
    while (seen.has(id)) id += "-2";
    seen.add(id);
    return { id, name, workflowId, snooze: !!s.snooze, ready: !!s.ready };
  });
  await env.CONFIG.put(SERIES_KEY, JSON.stringify(out));
  return { series: out };
}

export async function prefsUnsnooze(env, ctx, body) {
  if (!validId(body.c)) throw new Error("Unknown person.");
  const key = String(body.key || "");
  await tags(ctx, body.c, [], [tagFor(key)]);
  const all = await snoozes(env);
  if (all[body.c]) {
    delete all[body.c].items[key];
    if (!Object.keys(all[body.c].items).length) delete all[body.c];
    await saveSnoozes(env, all);
  }
  return prefsAdminGet(env, ctx);
}

export async function prefsFind(env, ctx, email) {
  const found = await call(ctx, "POST", "/contacts/search", { locationId: ctx.LOCATION_ID, pageLimit: 1, filters: [{ field: "email", operator: "eq", value: String(email || "").trim().toLowerCase() }] });
  const c = (found.contacts || [])[0];
  if (!c) throw new Error("No one with that email.");
  return { c: c.id, name: [c.firstName || c.firstNameLowerCase, c.lastName || c.lastNameLowerCase].filter(Boolean).join(" "), lists: listState(c.tags || []), unsubscribed: unsubscribed(c) };
}

// Admin changes a person's lists (only when they asked). A note on the contact records the date.
// This never lifts a full unsubscribe.
export async function prefsAdminSet(env, ctx, body) {
  const c = await contact(ctx, body.c);
  const { add, remove } = listChanges(body.lists, c.tags || []);
  await tags(ctx, c.id, add, remove);
  if (add.length || remove.length) {
    const now = listState([...(c.tags || []).filter((t) => !remove.includes(t)), ...add]);
    const on = LISTS.filter((l) => now[l.id]).map((l) => l.name).join(", ") || "nothing";
    await call(ctx, "POST", `/contacts/${c.id}/notes`, { body: `Email preferences changed in the website admin on ${new Date().toISOString().slice(0, 10)}. Now receiving: ${on}.` });
  }
  return { ok: true };
}

export async function expireSnoozes(env, ctx) {
  const all = await snoozes(env);
  const now = new Date().toISOString();
  let changed = false;
  for (const [id, rec] of Object.entries(all)) {
    const done = Object.entries(rec.items).filter(([, until]) => until && until <= now).map(([k]) => k);
    if (!done.length) continue;
    try { await tags(ctx, id, [], done.map(tagFor)); } catch (err) { continue; } // try again next run
    done.forEach((k) => delete rec.items[k]);
    if (!Object.keys(rec.items).length) delete all[id];
    changed = true;
  }
  if (changed) await saveSnoozes(env, all);
}
