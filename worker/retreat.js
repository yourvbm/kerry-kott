// ---------- Retreat (kerrykott.com/retreat) ----------
// One switch decides what /retreat shows: the full retreat page or the wait
// list. It is the wait list when Kerry says so, or once the date has passed.
// Dates and other merged details are GHL Custom Values, so the same words fill
// the website and any email that uses {{custom_values.<key>}}.
// KV:
//   retreat:settings          { mode, closeApplication, startDate, endDate, closeDate, values, previewKey }
//   retreat:page:<page>       { overrides: {editKey: value}, history: [overrides, ...] }

const PAGES = ["main", "waitlist"];

// key = GHL custom value fieldKey. `name` is what creates that key in GHL.
// page: true -> may appear on the public website. Everything else (Zoom,
// Telegram, address) is for emails only and is never returned publicly.
export const RETREAT_FIELDS = [
  { key: "retreat_name", name: "Retreat Name", group: "The retreat", page: true, seed: "Earth & Flesh" },
  { key: "retreat_dates", auto: true, name: "Retreat Dates", group: "The retreat", page: true, seed: "August 6-10, 2027" },
  { key: "retreat_location", name: "Retreat Location", group: "The retreat", page: true, seed: "Stalwart, Michigan" },
  { key: "retreat_price", name: "Retreat Price", group: "The retreat", page: true, seed: "$3,600" },
  { key: "retreat_payment_plan", name: "Retreat Payment Plan", group: "The retreat", page: true, seed: "2 payments of $1500 is available." },
  { key: "retreat_vip_price", name: "Retreat VIP Price", group: "The retreat", page: true, seed: "$3,300" },
  { key: "retreat_vip_payment_plan", name: "Retreat VIP Payment Plan", group: "The retreat", page: true, seed: "2 payments of $1,700 or 3 payments of $1,133 are available." },
  { key: "retreat_inclusions", long: true, name: "Retreat Inclusions", group: "Inclusions", page: true },
  { key: "retreat_registration_closes", auto: true, name: "Retreat Registration Closes", group: "The retreat", page: true, seed: "August 13, 2026" },
  { key: "retreat_call_time", auto: true, name: "Retreat Call Time", group: "Calls, arrival and departure", page: true, seed: "All calls take place on Fridays at 10:00 AM Eastern Time." },
  { key: "retreat_call_dates", auto: true, name: "Retreat Call Dates", group: "Calls, arrival and departure", page: true, seed: "August 14, August 21, September 4, September 11" },
  { key: "retreat_session_deadline", auto: true, name: "Retreat Session Deadline", group: "Calls, arrival and departure", seed: "August 1" },
  { key: "retreat_early_bird_deadline", name: "Retreat Early Bird Deadline", group: "Early bird and VIP", page: true, auto: true },
  { key: "retreat_early_bird_perks", name: "Retreat Early Bird Perks", group: "Early bird and VIP", page: true },
  { key: "retreat_early_bird_discount", name: "Retreat Early Bird Discount", group: "Early bird and VIP", page: true, seed: "$500" },
  { key: "retreat_included", long: true, name: "Retreat What's Included", group: "Inclusions", page: true, seed: "5 Deeply Healing and Nourishing Days ($5,000 value)\n1 Additional Nights on the Land ($400 value)\nTwo Group Preparation Calls ($500 value)\nTwo Group Integration Calls ($500 value)\nGroup Communication Channel ($250 value)\nOrganic, Locally Sourced Omnivore Meals ($1,200 value)\nPure, Clean Well Water (priceless)\nCandid Retreat Photos ($2,000 value)\n100\u2019s of Acres of Wild Land (priceless)\nPrivate Access to the Healing Waters of the Bay (priceless)\nPlant Allies ($250 value)\nField Herbal Medicine and Bathing Essentials ($200 value)\nInvitation to Community Reunion Calls ($350 value)" },
  { key: "retreat_included_total", name: "Retreat What's Included Total", group: "Inclusions", page: true, seed: "$10,650 value and all the priceless access to wild nature" },
  { key: "retreat_not_included", long: true, name: "Retreat What's Not Included", group: "Inclusions", page: true, seed: "Sleeping accommodations upgrades\nTravel costs to and from the venue: Chippewa International Airport (CIU) is the closest airport.\nPersonal, medical, trip-cancellation, or travel insurance\nOther related travel expenses\nRetreat add-ons: 1:1 sessions, photoshoot, integration nights" },
  { key: "retreat_vip_perks", long: true, name: "Retreat VIP Perks", group: "Early bird and VIP", page: true },
  { key: "retreat_whatsapp_link", name: "Retreat WhatsApp Link", group: "Links used in emails", seed: "https://chat.whatsapp.com/KGtkbHRJZeA8jrkGIzO2Ir?s=cl&p=i&iam=2" },
  { key: "retreat_arrival_window", auto: true, name: "Retreat Arrival Window", group: "Calls, arrival and departure", seed: "August 27 • 12-2PM" },
  { key: "retreat_departure_window", auto: true, name: "Retreat Departure Window", group: "Calls, arrival and departure", seed: "August 30 • 2-6PM" },
  { key: "retreat_address", name: "Retreat Address", group: "Calls, arrival and departure" },
  { key: "zoom_link", name: "Zoom Link", group: "Links used in emails" },
  { key: "application_link", name: "Application Link", group: "Links used in emails" },
  { key: "intake_call_link", name: "Intake Call Link", group: "Links used in emails" },
  { key: "intake_form_link", name: "Intake Form Link", group: "Links used in emails" },
  { key: "private_session_link", name: "Private Session Link", group: "Links used in emails" },
  { key: "retreat_payment", name: "Retreat Payment", group: "Payment and contact" },
  { key: "retreat_payment_card", name: "Retreat Payment Card", group: "Payment and contact" },
  { key: "lodging_payment", name: "Lodging Payment", group: "Payment and contact" },
  { key: "kerry_phone", name: "Kerry Phone", group: "Payment and contact" },
  // Filled in by the system from the Dates, Times & Details view. MM-DD-YYYY hh:mm AM,
  // the shape a workflow's event start date wait step reads (Michigan time).
  { key: "retreat_event_start", name: "Retreat Event Start", group: "Filled in automatically", auto: true },
  { key: "retreat_prep_start", name: "Retreat Prep Start", group: "Filled in automatically", auto: true },
  { key: "retreat_pre_call_start", name: "Retreat Pre Call Start", group: "Filled in automatically", auto: true },
  { key: "retreat_post_call_start", name: "Retreat Post Call Start", group: "Filled in automatically", auto: true },
  { key: "retreat_early_bird_ends", name: "Retreat Early Bird Ends", group: "Filled in automatically", auto: true },
  { key: "retreat_next_call", name: "Retreat Next Call", group: "Filled in automatically", auto: true },
  { key: "retreat_checklist_link", name: "Retreat Checklist Link", group: "Filled in automatically", auto: true },
  { key: "retreat_calendar_google_link", name: "Retreat Calendar Google Link", group: "Filled in automatically", auto: true },
  { key: "retreat_calendar_outlook_link", name: "Retreat Calendar Outlook Link", group: "Filled in automatically", auto: true },
  { key: "retreat_calendar_apple_link", name: "Retreat Calendar Apple Link", group: "Filled in automatically", auto: true },
];

// ----- dates -----
const TZ = "America/Detroit";
// "2027-08-06T14:00" in Michigan -> the real instant.
export function zonedToUtc(local) {
  const guess = new Date(local + ":00Z");
  const offset = (at) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(at).map((x) => [x.type, x.value]));
    return Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`) - at.getTime();
  };
  const first = new Date(guess.getTime() - offset(guess));
  return new Date(guess.getTime() - offset(first));
}
export const addDays = (day, n) => new Date(Date.parse(day + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);
export const longDate = (day) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "long", day: "numeric", year: "numeric" }).format(new Date(day + "T12:00:00Z"));
function waitStamp(local) {
  if (!local) return "";
  const [d, t] = local.split("T");
  const [y, m, day] = d.split("-");
  const [h, min] = t.split(":").map(Number);
  return `${m}-${day}-${y} ${String(h % 12 || 12).padStart(2, "0")}:${String(min).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}
function dateRange(a, b) {
  const [x, y] = [longDate(a), longDate(b || a)];
  if (!b || a === b) return x;
  if (a.slice(0, 7) === b.slice(0, 7)) return x.replace(/,.*/, "") + "-" + Number(b.slice(8)) + ", " + a.slice(0, 4);
  return (a.slice(0, 4) === b.slice(0, 4) ? x.replace(/,.*/, "") : x) + " - " + y;
}

const DEFAULT_SETTINGS = { mode: "waitlist", closeApplication: false, startDate: "2027-08-06", endDate: "2027-08-10", closeDate: "", values: {} };

async function readJson(env, key, fallback) {
  const raw = await env.CONFIG.get(key);
  if (!raw) return fallback;
  try { return JSON.parse(raw); } catch { return fallback; }
}

export async function loadSettings(env) {
  return { ...DEFAULT_SETTINGS, ...(await readJson(env, "retreat:settings", {})) };
}

const loadPage = (env, page) => readJson(env, `retreat:page:${page}`, { overrides: {}, history: [] });

export function todayInMichigan(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Detroit", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

// Applications close after `closeDate`. With none set, they close the day the
// retreat starts. With no dates at all, it is the wait list.
export function retreatStatus(s, today = todayInMichigan()) {
  let datePassed = true;
  let reason = "No retreat date is set.";
  if (s.closeDate) {
    datePassed = today > s.closeDate;
    reason = datePassed ? "The last day to apply has passed." : "Applications are open through the last day to apply.";
  } else if (s.startDate) {
    datePassed = today >= s.startDate;
    reason = datePassed ? "The retreat date has arrived or passed." : "Open until the retreat starts.";
  }
  const manual = s.mode === "waitlist";
  return {
    waitlist: manual || datePassed,
    datePassed,
    reason: manual ? "You put it on the wait list." : reason,
    applicationClosed: datePassed || (manual && !!s.closeApplication),
  };
}

// "6 day " from the two picked dates, counting both ends. Empty until they are set,
// so "a {{retreat_length}}retreat" still reads right.
export function retreatLength(s) {
  if (!s.datesConfirmed || !s.startDate) return "";
  const days = Math.round((Date.parse(s.endDate || s.startDate) - Date.parse(s.startDate)) / 86400000) + 1;
  return `${days} day `;
}

function pageValues(values) {
  const out = {};
  for (const f of RETREAT_FIELDS) if (f.page) out[f.key] = values[f.key] ?? f.seed ?? "";
  return out;
}

// ----- cleaning what the editor sends -----
const OK_TAGS = new Set(["p", "h1", "h2", "h3", "h4", "strong", "b", "em", "i", "u", "a", "br", "hr", "ul", "ol", "li", "details", "summary", "span", "div", "sup"]);
const safeHref = (h) => /^(https?:\/\/|mailto:|tel:|\/(?!\/)|#|\{\{)/i.test(h);
const safeImg = (u) => /^(https:\/\/|\/img\/)[^\s"'()<>\\]+$/i.test(u);
const attrSafe = (v) => v.replace(/&(?![a-z#0-9]+;)/gi, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

export function cleanHtml(html) {
  const s = String(html || "").replace(/<(script|style|iframe|object|template)\b[\s\S]*?(<\/\1\s*>|$)/gi, "").replace(/<!--[\s\S]*?(-->|$)/g, "");
  return s.split(/(<\/?[a-zA-Z][^<>]*>)/).map((part, i) => {
    if (i % 2 === 0) return part.replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const m = /^<(\/?)([a-zA-Z0-9]+)([^<>]*)>$/.exec(part);
    if (!m) return "";
    const [, close, rawName, attrs] = m;
    let name = rawName.toLowerCase();
    if (!OK_TAGS.has(name)) return "";
    if (close) return `</${name}>`;
    const get = (a) => { const x = new RegExp(`(?:^|\\s)${a}\\s*=\\s*("([^"]*)"|'([^']*)')`, "i").exec(attrs); return x ? (x[2] ?? x[3]) : ""; };
    let keep = "";
    if (name === "a") {
      const href = get("href").trim();
      if (href && safeHref(href)) keep += ` href="${attrSafe(href)}"`;
      if (/^https?:/i.test(href)) keep += ' target="_blank" rel="noopener"';
    }
    const cls = get("class");
    if ((name === "p" && (cls === "sm" || cls === "sub")) || (name === "div" && cls === "ab")) keep += ` class="${cls}"`;
    return `<${name}${keep}>`;
  }).join("");
}

export function cleanChange(key, v) {
  if (/-btn$/.test(key)) {
    const t = String((v && v.t) || "").trim().slice(0, 80);
    const href = String((v && v.href) || "").trim().slice(0, 600);
    if (!t || !safeHref(href)) throw new Error("A button needs words and a link that starts with https://, mailto: or /");
    return { t, href };
  }
  if (/-(img\d*|bg)$/.test(key)) {
    const u = String(v || "").trim();
    if (!safeImg(u)) throw new Error("A photo link must start with https://");
    return u;
  }
  const html = cleanHtml(v);
  if (html.length > 60000) throw new Error("That section is too long.");
  return html;
}

// ----- routes -----

// GET /retreat/state[?preview=main|waitlist&k=<previewKey>]
export async function retreatPublicState(request, env, cors, json) {
  const u = new URL(request.url);
  const s = await loadSettings(env);
  const st = retreatStatus(s);
  let page = st.waitlist ? "waitlist" : "main";
  const want = u.searchParams.get("preview");
  const preview = PAGES.includes(want) && !!s.previewKey && u.searchParams.get("k") === s.previewKey;
  if (preview) page = want;
  const doc = await loadPage(env, page);
  return json({ page, preview, waitlist: st.waitlist, applicationClosed: st.applicationClosed, values: { ...pageValues(s.values || {}), retreat_length: retreatLength(s) }, overrides: doc.overrides }, 200, { ...cors, "Cache-Control": "no-store" });
}

async function ghlCustomValues(ctx) {
  const res = await fetch(`${ctx.BASE}/locations/${ctx.LOCATION_ID}/customValues`, { headers: ctx.headers });
  if (!res.ok) throw new Error(`Couldn't read the merge fields from the CRM (${res.status}).`);
  const out = {};
  for (const v of (await res.json()).customValues || []) {
    const key = String(v.fieldKey || "").replace(/[{}\s]/g, "").replace(/^custom_values\./, "");
    out[key] = { id: v.id, name: v.name, value: v.value ?? "" };
  }
  return out;
}

async function adminView(env, ctx) {
  const s = await loadSettings(env);
  if (!s.previewKey) {
    s.previewKey = [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, "0")).join("");
    await env.CONFIG.put("retreat:settings", JSON.stringify(s));
  }
  const cvs = await ghlCustomValues(ctx);
  const fields = RETREAT_FIELDS.map((f) => ({
    key: f.key, name: f.name, group: f.group, page: !!f.page, auto: !!f.auto, long: !!f.long, tag: `{{custom_values.${f.key}}}`,
    inCrm: !!cvs[f.key],
    value: cvs[f.key] ? cvs[f.key].value : ((s.values || {})[f.key] ?? f.seed ?? ""),
  }));
  const history = {};
  for (const p of PAGES) history[p] = ((await loadPage(env, p)).history || []).length;
  return {
    settings: { mode: s.mode, closeApplication: !!s.closeApplication, startDate: s.startDate || "", endDate: s.endDate || "", closeDate: s.closeDate || "" },
    status: retreatStatus(s), today: todayInMichigan(), previewKey: s.previewKey, fields, history,
  };
}

// GET /admin/retreat
export async function retreatAdminGet(env, cors, json, ctx) {
  try { return json(await adminView(env, ctx), 200, cors); }
  catch (e) { return json({ error: e.message }, 502, cors); }
}

// POST /admin/retreat  { settings?, values? }
export async function retreatAdminSave(request, env, cors, json, ctx) {
  let d;
  try { d = await request.json(); } catch { return json({ error: "Bad JSON" }, 400, cors); }
  const s = await loadSettings(env);
  if (d.settings) {
    const n = d.settings;
    if (n.mode !== undefined) {
      if (!["auto", "waitlist"].includes(n.mode)) return json({ error: "Unknown setting" }, 400, cors);
      s.mode = n.mode;
    }
    if (n.closeApplication !== undefined) s.closeApplication = !!n.closeApplication;
    for (const k of ["startDate", "endDate", "closeDate"]) {
      if (n[k] === undefined) continue;
      if (n[k] && !/^\d{4}-\d{2}-\d{2}$/.test(n[k])) return json({ error: "Dates must be picked from the calendar." }, 400, cors);
      // A date she actually changes is one she means: it can show on calendars.
      if (k === "startDate" && n[k] !== s[k]) s.datesConfirmed = !!n[k];
      s[k] = n[k];
    }
    if (s.startDate && s.endDate && s.endDate < s.startDate) return json({ error: "The end date is before the start date." }, 400, cors);
  }
  try {
    if (d.values) {
      const cvs = await ghlCustomValues(ctx);
      for (const f of RETREAT_FIELDS) {
        if (!(f.key in d.values) || f.auto) continue;
        const value = String(d.values[f.key] ?? "").trim().slice(0, 1000);
        // An empty value would silently blank that spot in her emails.
        if (!value) return json({ error: `"${f.name}" can't be empty.` }, 400, cors);
        const cur = cvs[f.key];
        if (!cur || cur.value !== value) {
          const res = await fetch(`${ctx.BASE}/locations/${ctx.LOCATION_ID}/customValues${cur ? "/" + cur.id : ""}`, {
            method: cur ? "PUT" : "POST", headers: ctx.headers,
            body: JSON.stringify({ name: cur ? cur.name : f.name, value }),
          });
          if (!res.ok) return json({ error: `The CRM did not save "${f.name}" (${res.status}). Nothing after it was changed.` }, 502, cors);
          if (!cur) {
            const made = (await res.json()).customValue || {};
            const madeKey = String(made.fieldKey || "").replace(/[{}\s]/g, "").replace(/^custom_values\./, "");
            if (madeKey && madeKey !== f.key) return json({ error: `The CRM named "${f.name}" ${madeKey}, expected ${f.key}.` }, 502, cors);
          }
        }
        s.values = { ...s.values, [f.key]: value };
      }
    }
    await env.CONFIG.put("retreat:settings", JSON.stringify(s));
    return json(await adminView(env, ctx), 200, cors);
  } catch (e) {
    return json({ error: e.message }, 502, cors);
  }
}

// Every current merge value, for the checklist and calendar.
export async function retreatValues(env, ctx) {
  const out = pageValues((await loadSettings(env)).values || {});
  try { for (const [k, v] of Object.entries(await ghlCustomValues(ctx))) if (v.value && v.value !== "TBD") out[k] = v.value; else if (v.value === "TBD") out[k] = ""; } catch { /* website copies will do */ }
  return out;
}

async function writeValue(ctx, cvs, key, value) {
  const f = RETREAT_FIELDS.find((x) => x.key === key);
  const cur = cvs[key];
  if (cur && cur.value === value) return;
  const res = await fetch(`${ctx.BASE}/locations/${ctx.LOCATION_ID}/customValues${cur ? "/" + cur.id : ""}`, {
    method: cur ? "PUT" : "POST", headers: ctx.headers, body: JSON.stringify({ name: cur ? cur.name : f.name, value }),
  });
  // The CRM may refuse an empty value; "TBD" never parses as a date, so no wait fires on it.
  if (!res.ok && !value) return writeValue(ctx, cvs, key, "TBD");
  if (!res.ok) throw new Error(`The CRM did not save "${f.name}" (${res.status}).`);
}

export const setRetreatValue = async (ctx, key, value) => writeValue(ctx, await ghlCustomValues(ctx), key, value);

// "All calls take place on Fridays at 10:00 AM Eastern Time." from the call pickers.
function callTimes(calls) {
  const when = calls.map((c) => {
    const [day, time] = c.split("T");
    const [h, m] = time.split(":").map(Number);
    return { day: new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long" }).format(new Date(day + "T12:00:00Z")),
      time: `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}` };
  });
  if (!when.length) return "";
  if (when.length > 1 && when.every((w) => w.day === when[0].day && w.time === when[0].time)) return `All calls take place on ${when[0].day}s at ${when[0].time} Eastern Time.`;
  return `${when.length > 1 ? "Calls take place" : "The call takes place"} ${when.map((w) => `${w.day} at ${w.time}`).join(" and ")} Eastern Time.`;
}

// Saves the retreat dates and refreshes every value that is worked out from them.
export async function saveRetreatDates(env, ctx, startDate, endDate, retreat, links) {
  const s = await loadSettings(env);
  const cvs = await ghlCustomValues(ctx);
  // Leaving the boxes empty never wipes older page dates that were not confirmed.
  if (startDate || s.datesConfirmed) {
    s.startDate = startDate;
    s.endDate = endDate;
    s.datesConfirmed = !!startDate;
  }
  const start = s.datesConfirmed ? s.startDate : "";
  const end = start ? s.endDate || start : "";
  if (retreat.closeDate !== undefined) s.closeDate = retreat.closeDate;
  const calls = [retreat.preCall, retreat.postCall].filter(Boolean);
  const monthDay = (day) => longDate(day).replace(/,.*/, "");
  const windowText = (day, time) => (day ? monthDay(day) + (time ? " \u2022 " + time : "") : "");
  // The wording she sees on the website and in emails, all taken from the pickers.
  const written = {
    retreat_dates: start ? dateRange(start, end) : "",
    retreat_registration_closes: s.closeDate ? longDate(s.closeDate) : start ? longDate(addDays(start, -1)) : "",
    retreat_call_dates: calls.map((c) => longDate(c.slice(0, 10))).join(" and "),
    retreat_call_time: callTimes(calls),
    retreat_session_deadline: start ? longDate(addDays(start, -1)) : "",
    retreat_arrival_window: windowText(start, retreat.arrivalTime),
    retreat_departure_window: windowText(end, retreat.departureTime),
  };
  s.autoDates = s.autoDates || {};
  s.values = s.values || {};
  const auto = {
    retreat_event_start: start ? waitStamp(start + "T12:00") : "",
    retreat_prep_start: start ? waitStamp(addDays(start, -14) + "T09:00") : "",
    retreat_early_bird_deadline: retreat.earlyDeadline ? longDate(retreat.earlyDeadline) : "",
    retreat_early_bird_ends: retreat.earlyDeadline ? waitStamp(retreat.earlyDeadline + "T23:59") : "",
    retreat_pre_call_start: waitStamp(retreat.preCall),
    retreat_post_call_start: waitStamp(retreat.postCall),
    retreat_checklist_link: "https://kerrykott.com/retreat-checklist",
    retreat_calendar_google_link: links.google,
    retreat_calendar_outlook_link: links.outlook,
    retreat_calendar_apple_link: links.apple,
  };
  // A date she takes away reads "Coming soon". One never set keeps its older wording.
  for (const [k, v] of Object.entries(written)) {
    if (!v && !s.autoDates[k]) continue;
    auto[k] = v || "Coming soon";
    s.values[k] = auto[k];
    if (v) s.autoDates[k] = true; else delete s.autoDates[k];
  }
  for (const [k, v] of Object.entries(auto)) await writeValue(ctx, cvs, k, v);
  // Every perk deleted is written as "TBD", which reads as blank everywhere.
  const perks = retreat.earlyPerks || "TBD";
  const keepPerks = retreat.earlyPerks !== undefined && (retreat.earlyPerks || cvs.retreat_early_bird_perks);
  if (keepPerks) await writeValue(ctx, cvs, "retreat_early_bird_perks", perks);
  s.values = { ...s.values, retreat_early_bird_deadline: auto.retreat_early_bird_deadline };
  if (keepPerks) s.values.retreat_early_bird_perks = perks;
  await env.CONFIG.put("retreat:settings", JSON.stringify(s));
}

// POST /admin/retreat/page  { page, changes: {key: value} }  or  { page, undo: true }  or  { page, reset: true }
export async function retreatPageSave(request, env, cors, json) {
  let d;
  try { d = await request.json(); } catch { return json({ error: "Bad JSON" }, 400, cors); }
  if (!PAGES.includes(d.page)) return json({ error: "Unknown page" }, 400, cors);
  const doc = await loadPage(env, d.page);
  const history = doc.history || [];
  let next;
  if (d.undo) {
    if (!history.length) return json({ error: "There is nothing to undo." }, 400, cors);
    next = history.pop();
  } else {
    if (d.reset) next = {};
    else {
      const changes = d.changes || {};
      next = { ...doc.overrides };
      try {
        for (const [k, v] of Object.entries(changes)) {
          if (!/^[a-z0-9-]{2,40}$/.test(k)) throw new Error("Unknown section");
          next[k] = cleanChange(k, v);
        }
      } catch (e) { return json({ error: e.message }, 400, cors); }
    }
    history.push(doc.overrides || {});
    while (history.length > 10) history.shift();
  }
  await env.CONFIG.put(`retreat:page:${d.page}`, JSON.stringify({ overrides: next, history }));
  return json({ ok: true, history: history.length }, 200, cors);
}
