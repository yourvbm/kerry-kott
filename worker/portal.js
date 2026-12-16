// ---------- Retreat checklist (kerrykott.com/retreat-checklist) ----------
// Registered participants sign in with a 6-digit code (email or text), work
// through their checklist, and see this retreat's calendar.
// Intake answers are the same CRM fields as the intake form (config:intake).
// KV:
//   portal:retreat           { id, secret, preCall, postCall, earlyDeadline, earlyPerks,
//                              roster: {contactId: {name,email}}, past: [contactId], seen: {contactId: day first registered} }
//                              invited: {contactId: {at}}, vip: {contactId: bool} }
//   portal:checks:<rid>:<c>  { item: true }
//   portal:agree:<rid>:<c>   { section number: when she ticked it }   never removed
//   portal:code:<hash>       { cid, hash, tries }   10 minutes
//   portal:sent:<hash>       count                  1 hour
//   portal:s:<hash>          { cid, rid }           30 days
// A new retreat gets a new id, so its calendar and sign-ins start clean.

import { zonedToUtc, addDays, longDate, loadSettings, todayInMichigan } from "./retreat.js";
import { AGREEMENT, agreementFor } from "./agreement.js";

export const REGISTERED_TAG = "retreat - registered";
export const EARLY_TAG = "retreat - early bird";
// VIP = what Kerry picked when she invited or registered her, otherwise what the
// woman chose on the application (the "Retreat Selection" field or its tag).
const SELECTION_FIELD = "D453aEV3rd4oZJk989I1";
const VIP_TAG = "retreat selection - vip earth and flesh";
const isVip = (c, retreat) => retreat?.vip?.[c.id] ?? (hasTag(c, VIP_TAG)
  || (c.customFields || []).some((f) => f.id === SELECTION_FIELD && /^vip/i.test(String(f.value || ""))));
// A GHL workflow listens for each: the invite email, and "8. Retreat - Registered".
const INVITE_TRIGGER = "trigger - retreat invite";
const REGISTER_TRIGGER = "trigger - retreat register";
const PAY_URL = "https://go.kerrykott.com/retreat";
const PAY_URL_VIP = "https://go.kerrykott.com/retreat-vip";
// Invited and not yet paid = not registered. Everyone else with access is.
const isRegistered = (retreat, c) => !retreat.invited?.[c.id] || hasTag(c, REGISTERED_TAG);
// A GHL workflow listens for each of these, sends its email and removes the tag.
export const REMINDER_TAGS = { call: "trigger - retreat call reminder", before: "trigger - retreat before", after: "trigger - retreat after" };
const PRIVATE_CALENDAR = "S4nK46XL0PgAgRqSgcGc"; // Private Retreat Call
const BOOKING_URL = "https://links.kerrykott.com/widget/bookings/private-retreat-calls";
const SITE = "https://kerrykott.com";
const WHATSAPP = "https://chat.whatsapp.com/KGtkbHRJZeA8jrkGIzO2Ir?s=cl&p=i&iam=2";
const KERRY = { name: "Kerry Kott", phone: "906-287-9117", email: "hello@kerrykott.com" };
const PREVIEW_CID = "preview";

// Which intake questions sit under which checklist line. A question Kerry adds
// to the intake form later lands under "A few more questions".
const SECTIONS = [
  { key: "about", title: "About You", fields: ["preferred_name", "mailing_address"] },
  { key: "dob", title: "Date of Birth", fields: ["date_of_birth"] },
  { key: "travel", title: "Travel Plans", fields: ["arrival_method", "vehicle_details", "airport_transport"] },
  { key: "flights", title: "Book Your Flights", fields: ["flight_details"] },
  { key: "emergency", title: "Emergency Contact", fields: ["emergency_contact"] },
  { key: "health", title: "Health & Comfort", fields: ["allergies", "pregnancy_status", "cat_concerns", "snore", "wear_contacts"] },
  { key: "addons", title: "Add-Ons", fields: ["retreat_addons"] },
];
const SIGN_UP_FIELDS = ["first_name", "last_name", "email", "phone"];
// Dropped from the checklist. Its CRM field is left alone.
const RETIRED_FIELDS = ["intake_notes"];
const NONE_OPTION = "None at this time";
// What is saved in the CRM for an add-on: her words without the dash before the price.
const addonValue = (label) => label.replace(/\s*[\u2014\u2013]\s*/g, " ").trim();
// Kerry's add-on list (admin > Details), one label each; until she saves one, the form's own.
async function addonLabels(env, fields) {
  const saved = await readJson(env, "portal:addons", null);
  if (Array.isArray(saved)) return saved;
  const f = fields.find((x) => x.id === "retreat_addons");
  return (f?.options || []).map((o) => o.label).filter((l) => l !== NONE_OPTION);
}
const MANUAL = ["calendar", "flights", "whatsapp", "session", "contact", "prep", "integration", "groupcall", "private"];

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const random = (n = 24) => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha = async (s) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
async function sign(secret, text) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text))).slice(0, 24);
}

async function readJson(env, key, fallback) {
  const raw = await env.CONFIG.get(key);
  if (!raw) return fallback;
  try { return JSON.parse(raw); } catch { return fallback; }
}

export async function loadRetreat(env) {
  const r = await readJson(env, "portal:retreat", null);
  if (r) return r;
  const fresh = { id: "r" + random(4), secret: random(), preCall: "", postCall: "", roster: {}, past: [] };
  await env.CONFIG.put("portal:retreat", JSON.stringify(fresh));
  return fresh;
}
const saveRetreat = (env, r) => env.CONFIG.put("portal:retreat", JSON.stringify(r));

// ----- the CRM -----
async function crm(ctx, path, init = {}) {
  const res = await fetch(ctx.BASE + path, { ...init, headers: ctx.headers });
  if (!res.ok) throw new Error(`CRM ${res.status}`);
  return res.json().catch(() => ({}));
}
const getContact = async (ctx, id) => (await crm(ctx, `/contacts/${id}`)).contact;
const hasTag = (c, tag) => (c.tags || []).some((t) => t.toLowerCase() === tag.toLowerCase());
const fullName = (c) => [c.firstName, c.lastName].filter(Boolean).join(" ") || c.email || c.phone || "";

function eligible(retreat, contact) {
  if (retreat.roster[contact.id] || retreat.invited?.[contact.id]) return true;
  return hasTag(contact, REGISTERED_TAG) && !retreat.past.includes(contact.id);
}

async function join(env, retreat, c) {
  if (retreat.roster[c.id]) return;
  retreat.roster[c.id] = { name: fullName(c), email: c.email || "" };
  await saveRetreat(env, retreat);
}

// ----- personal sign-in link -----
// Each woman's own link is kept on her contact, so emails can merge it:
// {{contact.retreat_checklist_signin_link}}. The secret part sits after the #, so
// it never reaches a server log. It stops working when a new retreat is started
// or she is removed. Never put her email or phone in a link: anyone could type one.
const LINK_FIELD = "vLw3lukNHeuJ7lppnTDt";
const linkKey = async (retreat, cid) => `${cid}.${retreat.id}.${await sign(retreat.secret, `link.${retreat.id}.${cid}`)}`;

export async function stampLink(retreat, ctx, c) {
  const link = `${SITE}/retreat-checklist#k=${await linkKey(retreat, c.id)}`;
  if ((c.customFields || []).some((f) => f.id === LINK_FIELD && f.value === link)) return false;
  await crm(ctx, `/contacts/${c.id}`, { method: "PUT", body: JSON.stringify({ customFields: [{ id: LINK_FIELD, field_value: link }] }) });
  return true;
}

// Everyone registered or added by Kerry. 20 writes a run is plenty and stays well
// inside the CRM's limits.
export async function stampLinks(env, ctx) {
  const retreat = await loadRetreat(env);
  const tagged = (await taggedContacts(ctx)).filter((c) => !retreat.past.includes(c.id));
  const added = Object.keys({ ...retreat.roster, ...retreat.invited }).filter((id) => !tagged.some((c) => c.id === id));
  let left = 20;
  for (const c of [...tagged, ...added.map((id) => ({ id }))]) {
    if (!left) break;
    try {
      const full = c.customFields ? c : await getContact(ctx, c.id);
      if (await stampLink(retreat, ctx, full)) left--;
    } catch (e) { console.log("link failed", e.message); }
  }
}

// POST /portal/stamp, from the registration workflow just before its welcome
// email. It only writes her own link onto her own contact and returns nothing.
export async function portalStamp(request, env, cors, json, ctx) {
  const d = await request.json().catch(() => ({}));
  const id = String(d.contact_id || d.contactId || "");
  if (!/^[A-Za-z0-9]{10,40}$/.test(id)) return json({ error: "Missing contact" }, 400, cors);
  try { await stampLink(await loadRetreat(env), ctx, await getContact(ctx, id)); }
  catch (e) { console.log("stamp failed", e.message); return json({ error: "Not stamped" }, 502, cors); }
  return json({ ok: true }, 200, cors);
}

async function startSession(env, ctx, contact) {
  try { await markEarlyBirds(env, ctx, [contact]); } catch { /* the 15 minute check will catch it */ }
  const retreat = await loadRetreat(env);
  await join(env, retreat, contact);
  const token = random();
  await env.CONFIG.put("portal:s:" + (await sha(token)), JSON.stringify({ cid: contact.id, rid: retreat.id }), { expirationTtl: 2592000 });
  return token;
}

// POST /portal/link {key}
export async function portalLink(request, env, cors, json, ctx) {
  const d = await request.json().catch(() => ({}));
  const bad = () => json({ error: "That link has expired. Sign in with a code instead." }, 401, cors);
  const key = String(d.key || "");
  const cid = key.split(".")[0];
  const retreat = await loadRetreat(env);
  if (!/^[A-Za-z0-9]{3,40}$/.test(cid) || key !== (await linkKey(retreat, cid))) return bad();
  try {
    const contact = await getContact(ctx, cid);
    if (!contact || !eligible(retreat, contact)) return bad();
    return json({ ok: true, token: await startSession(env, ctx, contact) }, 200, cors);
  } catch (e) {
    return json({ error: "We couldn't sign you in just now. Please try again." }, 502, cors);
  }
}

// ----- early bird -----
// The CRM does not say when a tag was added, so the day a woman is first seen as
// registered is noted here (a check runs every 15 minutes). Seen on or before the
// deadline = early bird.
export async function markEarlyBirds(env, ctx, contacts) {
  const retreat = await loadRetreat(env);
  retreat.seen = retreat.seen || {};
  // 20 minutes back, so a registration just before midnight still counts that day.
  const today = todayInMichigan(new Date(Date.now() - 20 * 60000));
  let changed = false;
  for (const c of contacts) {
    if (retreat.past.includes(c.id) || !hasTag(c, REGISTERED_TAG)) continue;
    if (!retreat.seen[c.id]) { retreat.seen[c.id] = today; changed = true; }
    if (retreat.earlyDeadline && retreat.seen[c.id] <= retreat.earlyDeadline && !hasTag(c, EARLY_TAG)) {
      await crm(ctx, `/contacts/${c.id}/tags`, { method: "POST", body: JSON.stringify({ tags: [EARLY_TAG] }) });
      c.tags = [...(c.tags || []), EARLY_TAG];
    }
  }
  if (changed) await saveRetreat(env, retreat);
}
export const earlyBirdCheck = async (env, ctx) => markEarlyBirds(env, ctx, await taggedContacts(ctx));

// ----- reminder emails -----
// Timed here from the dates in the admin, so a moved date simply moves the email.
//   call:   from 24 hours to 1 hour before each group call
//   before: the day preparation begins (two weeks out); late sign-ups get it on joining
//   after:  the day after the retreat ends (and up to a week after)
// Each goes once per woman, between 9am and 8pm Michigan time.
export function dueReminders(retreat, settings, now = new Date()) {
  const hour = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Detroit", hourCycle: "h23", hour: "2-digit" }).format(now));
  if (hour < 9 || hour >= 20) return [];
  const due = [];
  for (const local of [retreat.preCall, retreat.postCall]) {
    if (!local) continue;
    const left = zonedToUtc(local).getTime() - now.getTime();
    if (left > 3600000 && left <= 86400000) due.push({ kind: "call", key: "call " + local, local });
  }
  const start = settings.datesConfirmed ? settings.startDate : "";
  if (start) {
    const today = todayInMichigan(now);
    const end = settings.endDate || start;
    if (today >= addDays(start, -14) && today < start) due.push({ kind: "before", key: "before " + start });
    if (today > end && today <= addDays(end, 7)) due.push({ kind: "after", key: "after " + end });
  }
  return due;
}

const callWords = (local) => {
  const at = zonedToUtc(local);
  const f = (o) => new Intl.DateTimeFormat("en-US", { timeZone: "America/Detroit", ...o }).format(at);
  return `${f({ hour: "numeric", minute: "2-digit" })} Eastern on ${f({ weekday: "long", month: "long", day: "numeric" })}`;
};

// A tag added while its workflow is still a draft sends nothing, yet she would be
// logged as reminded. So wait until the workflow is published (checked each run).
const REMINDER_FLOWS = { call: "40390f7f-0526-4b7e-ba29-2e8288304f78", before: "c3170da3-f7a8-4340-9db4-f062b1f7495a", after: "7c1b9bec-06a6-435d-888a-95fc8093919a" };

export async function sendReminders(env, ctx, now = new Date()) {
  const retreat = await loadRetreat(env);
  const due = dueReminders(retreat, await loadSettings(env), now);
  if (!due.length) return;
  // Anyone invited but not yet paid gets no reminders (once paid she is tagged).
  const people = new Set(Object.keys(retreat.roster).filter((id) => !retreat.invited?.[id]));
  for (const c of await taggedContacts(ctx)) if (!retreat.past.includes(c.id)) people.add(c.id);
  const logKey = `portal:reminded:${retreat.id}`;
  const log = await readJson(env, logKey, {});
  const flows = (await crm(ctx, `/workflows/?locationId=${ctx.LOCATION_ID}`)).workflows || [];
  const live = new Set(flows.filter((w) => w.status === "published").map((w) => w.id));
  for (const r of due) {
    if (!live.has(REMINDER_FLOWS[r.kind])) continue;
    const todo = [...people].filter((id) => !(log[r.key] || []).includes(id)).slice(0, 20);
    if (!todo.length) continue;
    // The email names the call, so that value has to be right before anyone is tagged.
    if (r.kind === "call") await ctx.setNextCall(callWords(r.local));
    for (const id of todo) {
      try {
        await crm(ctx, `/contacts/${id}/tags`, { method: "POST", body: JSON.stringify({ tags: [REMINDER_TAGS[r.kind]] }) });
        log[r.key] = [...(log[r.key] || []), id];
      } catch (e) { console.log("reminder failed", r.kind, e.message); }
    }
    await env.CONFIG.put(logKey, JSON.stringify(log));
  }
}

// ----- dates -----
export async function retreatEvents(env, retreat, values) {
  const s = await loadSettings(env);
  const out = [];
  const where = values.retreat_location || "";
  const name = values.retreat_name || "Earth & Flesh";
  const zoom = values.zoom_link ? `Join on Zoom: ${values.zoom_link}` : "";
  const call = (key, title, local) => {
    if (!local) return;
    const start = zonedToUtc(local);
    out.push({ key, title, start: start.toISOString(), end: new Date(start.getTime() + 3600000).toISOString(), description: zoom, location: values.zoom_link || "Zoom" });
  };
  const days = (key, title, from, to, description, location) =>
    out.push({ key, title, allDay: true, start: from, end: addDays(to, 1), description, location: location || "" });

  call("precall", "Pre-Retreat Group Call", retreat.preCall);
  // Dates left over from an earlier retreat are never shown.
  if (s.datesConfirmed && s.startDate) {
    const prep = addDays(s.startDate, -14);
    const end = s.endDate || s.startDate;
    days("prep", "Begin Preparing Your Body, Mind & Spirit", prep, prep, "Two weeks until the retreat.");
    days("retreat", `${name} Retreat`, s.startDate, end,
      [values.retreat_arrival_window && `Arrive: ${values.retreat_arrival_window}`, values.retreat_departure_window && `Depart: ${values.retreat_departure_window}`].filter(Boolean).join("\n"), where);
    days("integration", "Integration: Two Weeks of Body, Mind & Spirit", addDays(end, 1), addDays(end, 14), "Keep tending what opened.");
  }
  call("postcall", "Post-Retreat Group Integration Call", retreat.postCall);
  return out.sort((a, b) => a.start.localeCompare(b.start));
}

async function appointments(ctx, cid) {
  if (cid === PREVIEW_CID) return [];
  try {
    const list = (await crm(ctx, `/contacts/${cid}/appointments`)).events || [];
    return list
      .filter((a) => a.calendarId === PRIVATE_CALENDAR && !a.deleted && !/cancel|noshow|invalid/i.test(a.appointmentStatus || ""))
      .map((a) => {
        const at = (v) => (/[zZ]|[+-]\d\d:\d\d$/.test(v) ? new Date(v) : zonedToUtc(v.replace(" ", "T").slice(0, 16))).toISOString();
        return { key: "mine-" + a.id, title: "Your Private Call with Kerry", start: at(a.startTime), end: at(a.endTime), description: "", location: a.address || "", mine: true };
      });
  } catch { return []; } // a calendar hiccup must not lock anyone out
}

// ----- calendar feed -----
const icsText = (s) => String(s || "").replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
const stamp = (iso) => iso.replace(/[-:]/g, "").replace(/\.\d{3}/, "");
function fold(line) {
  const out = [];
  let cur = "";
  for (const ch of line) {
    if (new TextEncoder().encode(cur + ch).length > 73) { out.push(cur); cur = " "; }
    cur += ch;
  }
  out.push(cur);
  return out.join("\r\n");
}
export function ics(name, events, rid) {
  const now = stamp(new Date().toISOString());
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Kerry Kott//Retreat//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    `X-WR-CALNAME:${icsText(name)}`, "REFRESH-INTERVAL;VALUE=DURATION:PT6H", "X-PUBLISHED-TTL:PT6H"];
  for (const e of events) {
    lines.push("BEGIN:VEVENT", `UID:${rid}-${e.key}@kerrykott.com`, `DTSTAMP:${now}`,
      e.allDay ? `DTSTART;VALUE=DATE:${e.start.replace(/-/g, "")}` : `DTSTART:${stamp(e.start)}`,
      e.allDay ? `DTEND;VALUE=DATE:${e.end.replace(/-/g, "")}` : `DTEND:${stamp(e.end)}`,
      `SUMMARY:${icsText(e.title)}`);
    if (e.description) lines.push(`DESCRIPTION:${icsText(e.description)}`);
    if (e.location) lines.push(`LOCATION:${icsText(e.location)}`);
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

export async function calendarLinks(retreat, who = "group") {
  const https = `${SITE}/retreat-calendar/${retreat.id}.${who}.${await sign(retreat.secret, retreat.id + "." + who)}.ics`;
  const webcal = https.replace(/^https:/, "webcal:");
  return {
    feed: https,
    google: "https://calendar.google.com/calendar/r?cid=" + encodeURIComponent(webcal),
    outlook: "https://outlook.live.com/calendar/0/addfromweb?url=" + encodeURIComponent(https) + "&name=" + encodeURIComponent("Earth & Flesh Retreat"),
    apple: https + "?apple=1",
  };
}

// GET /portal/cal?f=<rid>.<who>.<sig>.ics
export async function portalCalendar(request, env, ctx) {
  const m = /^(r[0-9a-f]+)\.([A-Za-z0-9]+)\.([0-9a-f]{24})\.ics$/.exec(new URL(request.url).searchParams.get("f") || "");
  const send = (body) => new Response(body, { headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
  if (!m) return new Response("Not found", { status: 404 });
  const [, rid, who, sig] = m;
  const retreat = await loadRetreat(env);
  // A finished retreat's calendar empties itself.
  if (rid !== retreat.id) return send(ics("Earth & Flesh Retreat (ended)", [], rid));
  if (sig !== (await sign(retreat.secret, rid + "." + who))) return new Response("Not found", { status: 404 });
  const values = await ctx.values();
  const events = await retreatEvents(env, retreat, values);
  if (who !== "group") events.push(...(await appointments(ctx, who)));
  return send(ics(`${values.retreat_name || "Earth & Flesh"} Retreat`, events, rid));
}

// ----- sign in -----
const cleanEmail = (v) => String(v || "").trim().toLowerCase();

export async function findContact(ctx, channel, who) {
  const q = channel === "sms" ? `number=${encodeURIComponent(who)}` : `email=${encodeURIComponent(who)}`;
  const c = (await crm(ctx, `/contacts/search/duplicate?locationId=${ctx.LOCATION_ID}&${q}`)).contact;
  return c ? getContact(ctx, c.id) : null;
}

function identify(ctx, d) {
  const channel = d.channel === "sms" ? "sms" : "email";
  const who = channel === "sms" ? ctx.e164(d.to) : cleanEmail(d.to);
  const ok = channel === "sms" ? /^\+\d{10,15}$/.test(who) : /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(who);
  return ok ? { channel, who } : null;
}

// POST /portal/code {channel, to}
export async function portalSendCode(request, env, cors, json, ctx) {
  const d = await request.json().catch(() => ({}));
  const id = identify(ctx, d);
  if (!id) return json({ error: d.channel === "sms" ? "Please enter your mobile number." : "Please enter your email address." }, 400, cors);
  const h = await sha(id.channel + ":" + id.who);
  const ip = await sha("ip:" + (request.headers.get("CF-Connecting-IP") || ""));
  for (const [key, max] of [["portal:sent:" + h, 5], ["portal:sent:" + ip, 20]]) {
    const used = Number(await env.CONFIG.get(key)) || 0;
    if (used >= max) return json({ error: "Too many codes requested. Please try again in an hour." }, 429, cors);
    await env.CONFIG.put(key, String(used + 1), { expirationTtl: 3600 });
  }
  // The same answer either way, so nobody can test who is registered.
  const same = json({ ok: true }, 200, cors);
  try {
    const c = await findContact(ctx, id.channel, id.who);
    const retreat = await loadRetreat(env);
    if (!c || !eligible(retreat, c)) return same;
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, "0");
    await env.CONFIG.put("portal:code:" + h, JSON.stringify({ cid: c.id, hash: await sha(h + code), tries: 0 }), { expirationTtl: 600 });
    const message = id.channel === "sms"
      ? { type: "SMS", contactId: c.id, message: `Your Earth & Flesh sign-in code is ${code}. It works for 10 minutes.` }
      : { type: "Email", contactId: c.id, subject: `${code} is your sign-in code`,
          html: `<p>Here is your code for your Earth &amp; Flesh retreat checklist:</p><p style="font-size:30px;letter-spacing:6px"><b>${code}</b></p><p>It works for 10 minutes.</p><p>With love,<br>Kerry</p>` };
    await crm(ctx, "/conversations/messages", { method: "POST", body: JSON.stringify(message) });
  } catch (e) {
    console.log("portal code failed", e.message);
    return json({ error: "We couldn't send a code just now. Please try again." }, 502, cors);
  }
  return same;
}

// POST /portal/verify {channel, to, code}
export async function portalVerify(request, env, cors, json, ctx) {
  const d = await request.json().catch(() => ({}));
  const id = identify(ctx, d);
  const bad = (msg) => json({ error: msg || "That code didn't match. Check it and try again." }, 401, cors);
  if (!id) return bad();
  const h = await sha(id.channel + ":" + id.who);
  const rec = await readJson(env, "portal:code:" + h, null);
  if (!rec || rec.tries >= 5) return bad("That code has expired. Please ask for a new one.");
  if (rec.hash !== (await sha(h + String(d.code || "").replace(/\D/g, "")))) {
    await env.CONFIG.put("portal:code:" + h, JSON.stringify({ ...rec, tries: rec.tries + 1 }), { expirationTtl: 600 });
    return bad();
  }
  await env.CONFIG.delete("portal:code:" + h);
  const token = await startSession(env, ctx, await getContact(ctx, rec.cid));
  return json({ ok: true, token }, 200, cors);
}

async function session(request, env) {
  const token = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/, "");
  if (!token) return null;
  const s = await readJson(env, "portal:s:" + (await sha(token)), null);
  if (!s) return null;
  const retreat = await loadRetreat(env);
  if (s.rid !== retreat.id) return null;
  if (s.cid !== PREVIEW_CID && !retreat.roster[s.cid] && !retreat.invited?.[s.cid]) return null; // removed by Kerry
  return { ...s, retreat };
}

// ----- the checklist -----
async function intakeFields(env) {
  const cfg = await readJson(env, "config:intake", null);
  const stage = cfg && cfg.stages[0];
  if (!stage) throw new Error("The intake form is missing.");
  const fields = stage.fields.filter((f) => !SIGN_UP_FIELDS.includes(f.id) && !RETIRED_FIELDS.includes(f.id));
  const addons = fields.find((f) => f.id === "retreat_addons");
  if (addons) {
    const labels = await addonLabels(env, fields);
    addons.options = [...labels, NONE_OPTION].map((l) => ({ label: l, value: addonValue(l) }));
  }
  return { stage, fields };
}

function contactValues(fields, c) {
  const custom = Object.fromEntries((c.customFields || []).map((f) => [f.id, f.value]));
  const out = {};
  for (const f of fields) {
    let v = f.standard ? c[f.standardKey] : custom[f.ghlFieldId];
    if (f.type === "date" && v) v = String(v).slice(0, 10);
    if (f.type === "checkbox-group") v = Array.isArray(v) ? v : v ? String(v).split(/,\s*/) : [];
    out[f.id] = v ?? "";
  }
  return out;
}

const filled = (v) => (Array.isArray(v) ? v.length > 0 : String(v ?? "").trim() !== "");
const shown = (f, values) => !f.showIf || values[f.showIf.field] === f.showIf.equals;
const needed = (f, values) => f.required && shown(f, values);

function sections(fields, values) {
  const placed = new Set(SECTIONS.flatMap((s) => s.fields));
  const extra = fields.filter((f) => !placed.has(f.id)).map((f) => f.id);
  const all = extra.length ? [...SECTIONS, { key: "more", title: "A Few More Questions", fields: extra }] : SECTIONS;
  return all.map((s) => {
    const mine = s.fields.map((id) => fields.find((f) => f.id === id)).filter(Boolean);
    const must = mine.filter((f) => needed(f, values));
    const done = must.length ? must.every((f) => filled(values[f.id])) : mine.some((f) => filled(values[f.id]));
    return { key: s.key, title: s.title, done, fields: mine.map((f) => ({ id: f.id, label: f.label, type: f.type, options: f.options, required: !!f.required, note: f.note,
      // Only when the question it depends on is in the same box.
      showIf: f.showIf && s.fields.includes(f.showIf.field) ? f.showIf : undefined })) };
  }).filter((s) => s.fields.length);
}

async function view(env, ctx, s) {
  const preview = s.cid === PREVIEW_CID;
  const contact = preview ? { id: PREVIEW_CID, firstName: "Wild One", tags: [] } : await getContact(ctx, s.cid);
  const { fields } = await intakeFields(env);
  const stored = preview ? await readJson(env, `portal:preview:${s.rid}`, {}) : null;
  const values = preview ? { ...contactValues(fields, contact), ...stored } : contactValues(fields, contact);
  const cv = await ctx.values();
  const events = [...(await retreatEvents(env, s.retreat, cv)), ...(await appointments(ctx, s.cid))].sort((a, b) => a.start.localeCompare(b.start));
  const checks = await readJson(env, `portal:checks:${s.rid}:${s.cid}`, {});
  const settings = await loadSettings(env);
  const start = settings.datesConfirmed ? settings.startDate : "";
  const mine = events.filter((e) => e.mine);
  delete checks.session; delete checks.private; // only a real booking ticks these
  const startMs = start ? zonedToUtc(start + "T00:00").getTime() : Infinity;
  const afterMs = start ? zonedToUtc(addDays(settings.endDate || start, 1) + "T00:00").getTime() : Infinity;
  const auto = {
    session: mine.some((e) => Date.parse(e.start) < startMs),
    private: mine.some((e) => Date.parse(e.start) >= afterMs),
    flights: filled(values.flight_details),
  };
  const over = Date.now() >= afterMs;
  const registered = preview || isRegistered(s.retreat, contact);
  const vip = preview ? !!cv.retreat_vip_perks : isVip(contact, s.retreat);
  const ticks = await readJson(env, `portal:agree:${s.rid}:${s.cid}`, {});
  const agreement = agreementFor({ ...agreementWords(settings), inclusions: splitLines(cv.retreat_inclusions), vipPerks: vip ? splitLines(cv.retreat_vip_perks) : [] }, ticks);
  const signature = await signatureOf(env, s, ticks);
  // Until she has paid: the agreement, the payment form and the dates. No intake,
  // no call or group links.
  if (!registered) return {
    preview, registered,
    firstName: contact.firstName || "",
    email: contact.email || "",
    earlyBird: null,
    vip: vip ? { perks: cv.retreat_vip_perks || "" } : null,
    retreat: { name: cv.retreat_name || "Earth & Flesh", dates: start ? `${longDate(start)} to ${longDate(settings.endDate || start)}` : "", location: cv.retreat_location || "", over },
    agreement, signature,
    payment: vip ? PAY_URL_VIP : PAY_URL,
    links: { kerry: KERRY },
  };
  return {
    preview, registered, agreement, signature,
    firstName: values.preferred_name || contact.firstName || "",
    earlyBird: (preview ? !!s.retreat.earlyDeadline : hasTag(contact, EARLY_TAG)) ? { perks: cv.retreat_early_bird_perks || "" } : null,
    retreat: {
      name: cv.retreat_name || "Earth & Flesh",
      startsOn: start ? longDate(start) : "",
      dates: start ? `${longDate(start)} to ${longDate(settings.endDate || start)}` : "",
      location: cv.retreat_location || "",
      arrival: start ? cv.retreat_arrival_window || "" : "",
      departure: start ? cv.retreat_departure_window || "" : "",
      prepDate: start ? longDate(addDays(start, -14)) : "",
      integrationEnds: start ? longDate(addDays(settings.endDate || start, 14)) : "",
      over,
    },
    vip: vip ? { perks: cv.retreat_vip_perks || "" } : null,
    sections: sections(fields, values),
    values,
    checks: { ...checks, ...Object.fromEntries(Object.entries(auto).filter(([, v]) => v)) },
    auto: Object.keys(auto).filter((k) => auto[k]),
    flying: values.arrival_method === "Flying",
    events,
    calendar: await calendarLinks(s.retreat, s.cid),
    links: { booking: BOOKING_URL, whatsapp: cv.retreat_whatsapp_link || WHATSAPP, kerry: KERRY },
  };
}

function agreementWords(settings) {
  const start = settings.datesConfirmed ? settings.startDate : "";
  const end = settings.endDate || start;
  return {
    dates: start ? (end === start ? longDate(start) : `${longDate(start)} to ${longDate(end)}`) : "the dates announced by Kott",
    prepBy: start ? longDate(addDays(start, -1)) : "the day before the Event",
    integrationBy: start ? longDate(addDays(end, 31)) : "one month after the Event",
  };
}

const splitLines = (v) => String(v || "").split("\n").map((x) => x.replace(/^\s*[-\u2022*]\s+/, "").trim()).filter(Boolean);

// Who signed and when. Women who ticked every section before signing was one step
// have the date only.
async function signatureOf(env, s, ticks) {
  const sig = await readJson(env, `portal:sign:${s.rid}:${s.cid}`, null);
  if (sig?.name) return { name: sig.name, at: sig.at };
  const done = Object.keys(ticks);
  return done.length === AGREEMENT.length ? { name: "", at: done.map((k) => ticks[k]).sort().pop() } : null;
}

// POST /portal/agree {name}. She has read the whole agreement and types her full
// name to sign it. That signs every section at once, and it is kept for good.
// A typed name is a valid electronic signature (U.S. ESIGN Act and UETA); the name,
// the moment and where it came from are kept with it.
export async function portalAgree(request, env, cors, json, ctx) {
  const s = await session(request, env);
  if (!s) return json({ error: "Please sign in." }, 401, cors);
  const d = await request.json().catch(() => ({}));
  const name = String(d.name || "").replace(/\s+/g, " ").trim();
  if (name.length < 5 || name.length > 100 || name.split(" ").length < 2 || !/^[\p{L}][\p{L}\p{M} .'\u2019-]+$/u.test(name)) return json({ error: "Please type your first and last name." }, 400, cors);
  const preview = s.cid === PREVIEW_CID;
  const ttl = preview ? { expirationTtl: 86400 } : undefined;
  const key = `portal:agree:${s.rid}:${s.cid}`;
  const ticks = await readJson(env, key, {});
  if (Object.keys(ticks).length === AGREEMENT.length) return json({ ok: true, signature: await signatureOf(env, s, ticks) }, 200, cors);
  const now = new Date().toISOString();
  for (let n = 1; n <= AGREEMENT.length; n++) ticks[n] = ticks[n] || now;
  const sig = { name, at: now, from: request.headers.get("CF-Connecting-IP") || "", agent: (request.headers.get("User-Agent") || "").slice(0, 200) };
  await env.CONFIG.put(`portal:sign:${s.rid}:${s.cid}`, JSON.stringify(sig), ttl);
  await env.CONFIG.put(key, JSON.stringify(ticks), ttl);
  if (!preview) {
    const w = agreementWords(await loadSettings(env));
    try {
      await crm(ctx, `/contacts/${s.cid}/notes`, { method: "POST", body: JSON.stringify({ body: `Signed the Earth & Flesh Retreat Agreement (retreat of ${w.dates}) by typing the name "${name}" on her checklist, ${longDate(todayInMichigan())}.` }) });
    } catch (e) { console.log("agreement note failed", e.message); }
  }
  return json({ ok: true, signature: { name, at: now } }, 200, cors);
}

// Invited and unpaid women may only agree and pay.
async function notYet(ctx, s) {
  if (s.cid === PREVIEW_CID || !s.retreat.invited?.[s.cid]) return false;
  return !isRegistered(s.retreat, await getContact(ctx, s.cid));
}

// GET /portal/me
export async function portalMe(request, env, cors, json, ctx) {
  const s = await session(request, env);
  if (!s) return json({ error: "Please sign in." }, 401, cors);
  try { return json(await view(env, ctx, s), 200, cors); }
  catch (e) { return json({ error: "We couldn't load your checklist. Please try again." }, 502, cors); }
}

// POST /portal/check {item, done}
export async function portalCheck(request, env, cors, json, ctx) {
  const s = await session(request, env);
  if (!s) return json({ error: "Please sign in." }, 401, cors);
  const d = await request.json().catch(() => ({}));
  if (!MANUAL.includes(d.item)) return json({ error: "Unknown item" }, 400, cors);
  if (await notYet(ctx, s)) return json({ error: "This opens once you are registered." }, 403, cors);
  const key = `portal:checks:${s.rid}:${s.cid}`;
  const checks = await readJson(env, key, {});
  if (d.done) checks[d.item] = true; else delete checks[d.item];
  await env.CONFIG.put(key, JSON.stringify(checks), s.cid === PREVIEW_CID ? { expirationTtl: 86400 } : undefined);
  return json({ ok: true }, 200, cors);
}

// POST /portal/save {section, values}
export async function portalSave(request, env, cors, json, ctx) {
  const s = await session(request, env);
  if (!s) return json({ error: "Please sign in." }, 401, cors);
  const d = await request.json().catch(() => ({}));
  const preview = s.cid === PREVIEW_CID;
  try {
    if (await notYet(ctx, s)) return json({ error: "This opens once you are registered." }, 403, cors);
    const { stage, fields } = await intakeFields(env);
    const contact = preview ? { customFields: [], tags: [] } : await getContact(ctx, s.cid);
    const before = preview ? await readJson(env, `portal:preview:${s.rid}`, {}) : contactValues(fields, contact);
    const section = sections(fields, before).find((x) => x.key === d.section);
    if (!section) return json({ error: "Unknown section" }, 400, cors);

    const next = { ...before };
    const changed = [];
    for (const { id } of section.fields) {
      if (!(id in (d.values || {}))) continue;
      const f = fields.find((x) => x.id === id);
      let v = d.values[id];
      if (f.type === "checkbox-group") v = (Array.isArray(v) ? v : []).filter((o) => (f.options || []).some((x) => x.value === o));
      else {
        v = String(v ?? "").trim().slice(0, 3000);
        if (v && f.type === "radio" && !(f.options || []).some((x) => x.value === v)) return json({ error: `Please choose an answer for: ${f.label}` }, 400, cors);
        if (v && f.type === "date" && !/^(19|20)\d\d-\d\d-\d\d$/.test(v)) return json({ error: "Please enter a full date." }, 400, cors);
      }
      next[id] = v;
      changed.push(f);
    }
    const missing = changed.find((f) => needed(f, next) && !filled(next[f.id]));
    if (missing) return json({ error: `Please answer: ${missing.label}` }, 400, cors);

    if (preview) {
      await env.CONFIG.put(`portal:preview:${s.rid}`, JSON.stringify(next), { expirationTtl: 86400 });
      return json(await view(env, ctx, s), 200, cors);
    }

    const body = {};
    const custom = [];
    for (const f of changed) {
      // An emptied answer is left alone rather than wiping what the CRM holds.
      if (!filled(next[f.id])) continue;
      const v = Array.isArray(next[f.id]) ? next[f.id].join(", ") : next[f.id];
      if (f.standard) body[f.standardKey] = v;
      else if (f.ghlFieldId) custom.push({ id: f.ghlFieldId, field_value: v });
    }
    if (custom.length) body.customFields = custom;
    // Never send `tags` here: it would replace every tag the contact has.
    if (Object.keys(body).length) await crm(ctx, `/contacts/${s.cid}`, { method: "PUT", body: JSON.stringify(body) });

    // Same tag as the intake form, so the same "intake received" automation runs.
    const complete = fields.filter((f) => needed(f, next)).every((f) => filled(next[f.id]));
    const tags = stage.tag ? [].concat(stage.tag) : [];
    if (complete && tags.some((t) => !hasTag(contact, t))) await crm(ctx, `/contacts/${s.cid}/tags`, { method: "POST", body: JSON.stringify({ tags }) });
    return json(await view(env, ctx, s), 200, cors);
  } catch (e) {
    console.log("portal save failed", e.message);
    return json({ error: "That didn't save. Please try again." }, 502, cors);
  }
}

// ----- admin -----
async function taggedContacts(ctx) {
  const out = [];
  for (let page = 1; page <= 5; page++) {
    const d = await crm(ctx, "/contacts/search", { method: "POST", body: JSON.stringify({ locationId: ctx.LOCATION_ID, page, pageLimit: 100, filters: [{ field: "tags", operator: "contains", value: REGISTERED_TAG }] }) });
    const list = (d.contacts || []).filter((c) => hasTag(c, REGISTERED_TAG));
    out.push(...list);
    if ((d.contacts || []).length < 100) break;
  }
  return out;
}

// The same checklist lines she sees, in the same order.
const PROGRESS = [["calendar", "Calendar"], ["about", "About You"], ["dob", "Birthday"], ["travel", "Travel"], ["flights", "Flights"],
  ["emergency", "Emergency"], ["health", "Health"], ["addons", "Add-Ons"], ["more", "More"], ["whatsapp", "WhatsApp"], ["session", "1:1 Call"],
  ["contact", "Kerry's Number"], ["prep", "Prep"]];
const AFTER = [["integration", "Integration"], ["groupcall", "Group Call"], ["private", "Private Call"]];

// Every private call in one request, so the list stays inside the Worker's limits.
async function privateCalls(ctx) {
  try {
    const now = Date.now();
    const d = await crm(ctx, `/calendars/events?locationId=${ctx.LOCATION_ID}&calendarId=${PRIVATE_CALENDAR}&startTime=${now - 200 * 86400000}&endTime=${now + 400 * 86400000}`);
    return (d.events || []).filter((a) => !a.deleted && !/cancel|noshow|invalid/i.test(a.appointmentStatus || ""))
      .map((a) => ({ cid: a.contactId, at: Date.parse(a.startTime) }));
  } catch (e) { console.log("calls failed", e.message); return []; }
}

async function adminView(env, ctx) {
  const retreat = await loadRetreat(env);
  const s = await loadSettings(env);
  const { fields } = await intakeFields(env);
  const start = s.datesConfirmed ? s.startDate : "";
  const startMs = start ? zonedToUtc(start + "T00:00").getTime() : Infinity;
  const afterMs = start ? zonedToUtc(addDays(s.endDate || start, 1) + "T00:00").getTime() : Infinity;
  const over = Date.now() >= afterMs;
  const people = new Map(Object.entries(retreat.roster).map(([id, p]) => [id, { id, ...p, signedIn: true }]));
  for (const [id, p] of Object.entries(retreat.invited || {})) if (!people.has(id)) people.set(id, { id, name: p.name, email: p.email, signedIn: false });
  for (const c of await taggedContacts(ctx)) {
    const id = c.id;
    if (!people.has(id) && !retreat.past.includes(id)) people.set(id, { id, name: [c.firstName || c.firstNameLowerCase, c.lastName || c.lastNameLowerCase].filter(Boolean).join(" ") || c.email, email: c.email || "", signedIn: false });
  }
  const calls = people.size ? await privateCalls(ctx) : [];
  const columns = [["agreement", "Agreement"], ...PROGRESS, ...(over ? AFTER : [])];
  const used = new Set();
  const list = [];
  for (const p of [...people.values()].slice(0, 35)) {
    const crmLink = `https://app.yourvbm.com/v2/location/${ctx.LOCATION_ID}/contacts/detail/${p.id}`;
    try {
      const contact = await getContact(ctx, p.id);
      const values = contactValues(fields, contact);
      const secs = sections(fields, values);
      const checks = await readJson(env, `portal:checks:${retreat.id}:${p.id}`, {});
      const mine = calls.filter((c) => c.cid === p.id);
      delete checks.session; delete checks.private;
      if (mine.some((c) => c.at < startMs)) checks.session = true;
      if (mine.some((c) => c.at >= afterMs)) checks.private = true;
      if (filled(values.flight_details)) checks.flights = true;
      const flying = values.arrival_method === "Flying" && secs.some((x) => x.key === "travel" && x.done);
      const ticks = await readJson(env, `portal:agree:${retreat.id}:${p.id}`, {});
      const agreed = Object.keys(ticks).length;
      const registered = isRegistered(retreat, contact);
      const items = { agreement: agreed === AGREEMENT.length };
      for (const [key] of registered ? columns.slice(1) : []) {
        const sec = secs.find((x) => x.key === key);
        if (key === "flights") { if (sec && flying) items[key] = !!checks.flights; }
        else if (sec) items[key] = sec.done;
        else if (MANUAL.includes(key)) items[key] = !!checks[key];
      }
      if (registered) Object.keys(items).forEach((k) => used.add(k));
      const done = Object.values(items).filter(Boolean).length;
      // Her personal sign-in link, for Kerry to send. Admin only.
      list.push({ ...p, link: `${SITE}/retreat-checklist#k=${await linkKey(retreat, p.id)}`, name: fullName(contact) || p.name, email: contact.email || "", phone: contact.phone || "", crm: crmLink,
        registered, agreed, agreedOn: agreed === AGREEMENT.length ? Object.values(ticks).sort().pop().slice(0, 10) : "",
        early: hasTag(contact, EARLY_TAG), vip: isVip(contact, retreat), items, answers: values, done, total: Object.keys(items).length });
    } catch { list.push({ ...p, registered: !retreat.invited?.[p.id], agreed: 0, crm: crmLink, phone: "", items: {}, done: 0, total: 0 }); }
  }
  list.sort((a, b) => String(a.name).localeCompare(String(b.name)));
  return {
    dates: { startDate: start, endDate: s.datesConfirmed ? s.endDate : "", preCall: retreat.preCall, postCall: retreat.postCall, arrivalTime: retreat.arrivalTime || "", departureTime: retreat.departureTime || "" },
    early: { deadline: retreat.earlyDeadline || "", perks: (await ctx.values()).retreat_early_bird_perks || "" },
    prepDate: s.datesConfirmed && s.startDate ? longDate(addDays(s.startDate, -14)) : "",
    people: list,
    sections: AGREEMENT.length,
    addons: await addonLabels(env, fields),
    // For the export: every intake question, in the order of the form.
    questions: fields.filter((f) => f.id && !SIGN_UP_FIELDS.includes(f.id)).map((f) => ({ id: f.id, label: f.label || f.id })),
    columns: columns.filter(([k]) => used.has(k)).map(([key, label]) => ({ key, label })),
    calendar: await calendarLinks(retreat),
    page: `${SITE}/retreat-checklist`,
  };
}

// A text or email Kerry writes in the admin. It goes through the CRM, so a text
// comes from her business number and both show in that woman's conversation.
async function sendMessage(env, ctx, retreat, d) {
  const text = String(d.message || "").trim().slice(0, 4000);
  const sms = d.channel === "sms";
  const subject = String(d.subject || "").trim().slice(0, 200);
  const id = String(d.id || "");
  if (!text) return "Write your message first.";
  if (!sms && !subject) return "Add a subject.";
  if (!/^[A-Za-z0-9]{3,40}$/.test(id)) return "Unknown person.";
  const c = await getContact(ctx, id);
  if (!c || !eligible(retreat, c)) return "She is not registered for this retreat.";
  if (sms ? !c.phone : !c.email) return sms ? "There is no mobile number on her contact." : "There is no email on her contact.";
  const safe = text.replace(/[&<>]/g, (x) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[x]).replace(/\n/g, "<br>");
  await crm(ctx, "/conversations/messages", { method: "POST", body: JSON.stringify(sms
    ? { type: "SMS", contactId: id, message: text }
    : { type: "Email", contactId: id, subject, html: `<p>${safe}</p>` }) });
  return "";
}

// Kerry's "Invite" (agree, then pay) and "Register" (already paid or a guest),
// each as standard or VIP. Someone new to the CRM is added to it.
async function addWoman(env, ctx, retreat, d) {
  const email = cleanEmail(d.email);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return "Enter their email address.";
  let c = await findContact(ctx, "email", email);
  if (!c) {
    const [firstName, ...rest] = String(d.name || "").trim().slice(0, 120).split(/\s+/);
    const made = (await crm(ctx, "/contacts/", { method: "POST", body: JSON.stringify({ locationId: ctx.LOCATION_ID, email, ...(firstName ? { firstName, lastName: rest.join(" ") } : {}) }) })).contact;
    c = { ...made, tags: made.tags || [], customFields: made.customFields || [] };
  }
  const tags = async (method, list) => crm(ctx, `/contacts/${c.id}/tags`, { method, body: JSON.stringify({ tags: list }) });
  const wasPast = retreat.past.includes(c.id);
  if (d.action === "invite" && hasTag(c, REGISTERED_TAG) && !wasPast) return "She is already registered for this retreat.";
  // Tags left from an earlier retreat would make her look registered.
  if (wasPast && hasTag(c, REGISTERED_TAG)) {
    await tags("DELETE", [REGISTERED_TAG, EARLY_TAG]);
    c.tags = c.tags.filter((t) => ![REGISTERED_TAG, EARLY_TAG].includes(t.toLowerCase()));
  }
  retreat.past = retreat.past.filter((x) => x !== c.id);
  retreat.vip = { ...retreat.vip, [c.id]: !!d.vip };
  retreat.invited = retreat.invited || {};
  if (d.action === "invite") retreat.invited[c.id] = { at: new Date().toISOString(), name: fullName(c), email };
  else delete retreat.invited[c.id];
  retreat.roster[c.id] = { name: fullName(c), email };
  await saveRetreat(env, retreat);
  if (d.vip) await tags("POST", [VIP_TAG]);
  else if (hasTag(c, VIP_TAG)) await tags("DELETE", [VIP_TAG]);
  await stampLink(retreat, ctx, c); // before the trigger, so the email has her link
  const trigger = d.action === "invite" ? INVITE_TRIGGER : REGISTER_TRIGGER;
  if (d.action === "register" && hasTag(c, REGISTERED_TAG)) return "";
  if (hasTag(c, trigger)) await tags("DELETE", [trigger]); // so a second invite sends again
  await tags("POST", d.action === "invite" ? [trigger] : [REGISTERED_TAG, trigger]);
  return "";
}

// GET /admin/portal
export async function portalAdminGet(env, cors, json, ctx) {
  try { return json(await adminView(env, ctx), 200, cors); }
  catch (e) { return json({ error: "Couldn't load the checklist details. " + e.message }, 502, cors); }
}

// POST /admin/portal {action, ...}
export async function portalAdminSave(request, env, cors, json, ctx) {
  const d = await request.json().catch(() => ({}));
  const retreat = await loadRetreat(env);
  try {
    if (d.action === "preview") {
      const token = random();
      await env.CONFIG.put("portal:s:" + (await sha(token)), JSON.stringify({ cid: PREVIEW_CID, rid: retreat.id }), { expirationTtl: 3600 });
      return json({ ok: true, url: `${SITE}/retreat-checklist#preview=${token}` }, 200, cors);
    }
    if (d.action === "dates") {
      const day = /^\d{4}-\d\d-\d\d$/, when = /^\d{4}-\d\d-\d\dT\d\d:\d\d$/;
      for (const [k, re] of [["startDate", day], ["endDate", day], ["preCall", when], ["postCall", when]]) {
        if (d[k] && !re.test(d[k])) return json({ error: "Please pick dates and times from the calendar." }, 400, cors);
      }
      if (d.earlyDeadline && !day.test(d.earlyDeadline)) return json({ error: "Please pick the early bird deadline from the calendar." }, 400, cors);
      if (d.endDate && !d.startDate) return json({ error: "Pick the start date too." }, 400, cors);
      if (d.startDate && d.endDate && d.endDate < d.startDate) return json({ error: "The end date is before the start date." }, 400, cors);
      retreat.preCall = d.preCall || "";
      retreat.postCall = d.postCall || "";
      retreat.earlyDeadline = d.earlyDeadline || "";
      if (d.closeDate !== undefined) {
        if (d.closeDate && !day.test(d.closeDate)) return json({ error: "Please pick the last day to apply from the calendar." }, 400, cors);
        retreat.closeDate = d.closeDate;
      }
      for (const k of ["arrivalTime", "departureTime"]) if (d[k] !== undefined) retreat[k] = String(d[k]).trim().slice(0, 60);
      retreat.earlyPerks = String(d.earlyPerks || "").trim().slice(0, 1000);
      await saveRetreat(env, retreat);
      await ctx.saveDates(d.startDate || "", d.endDate || d.startDate || "", retreat);
      await earlyBirdCheck(env, ctx);
    } else if (d.action === "addons") {
      const list = (Array.isArray(d.addons) ? d.addons : []).map((x) => String(x).replace(/\s+/g, " ").trim().slice(0, 120)).filter((x) => x && x !== NONE_OPTION);
      if (new Set(list.map(addonValue)).size !== list.length) return json({ error: "Two add-ons read the same. Please make each one different." }, 400, cors);
      await env.CONFIG.put("portal:addons", JSON.stringify(list.slice(0, 20)));
    } else if (d.action === "invite" || d.action === "register") {
      const problem = await addWoman(env, ctx, retreat, d);
      if (problem) return json({ error: problem }, 400, cors);
    } else if (d.action === "message") {
      const problem = await sendMessage(env, ctx, retreat, d);
      return problem ? json({ error: problem }, 400, cors) : json({ ok: true }, 200, cors);
    } else if (d.action === "remove") {
      delete retreat.roster[d.id];
      delete retreat.invited?.[d.id];
      delete retreat.vip?.[d.id];
      if (!retreat.past.includes(d.id)) retreat.past.push(d.id);
      await saveRetreat(env, retreat);
    } else if (d.action === "new") {
      // Close this retreat: its people stop having access and its calendar empties.
      const done = new Set([...retreat.past, ...Object.keys(retreat.roster), ...Object.keys(retreat.invited || {}), ...(await taggedContacts(ctx)).map((c) => c.id)]);
      // The early bird tag belongs to this retreat only.
      for (const c of await taggedContacts(ctx)) {
        if (hasTag(c, EARLY_TAG) && !retreat.past.includes(c.id)) await crm(ctx, `/contacts/${c.id}/tags`, { method: "DELETE", body: JSON.stringify({ tags: [EARLY_TAG] }) });
      }
      const next = { id: "r" + random(4), secret: random(), preCall: "", postCall: "", closeDate: "", roster: {}, past: [...done] };
      await saveRetreat(env, next);
      await ctx.saveDates("", "", next);
    } else return json({ error: "Unknown action" }, 400, cors);
    return json(await adminView(env, ctx), 200, cors);
  } catch (e) {
    return json({ error: e.message }, 502, cors);
  }
}
