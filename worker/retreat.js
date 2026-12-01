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
  { key: "retreat_dates", name: "Retreat Dates", group: "The retreat", page: true, seed: "August 6-10, 2027" },
  { key: "retreat_location", name: "Retreat Location", group: "The retreat", page: true, seed: "Stalwart, Michigan" },
  { key: "retreat_price", name: "Retreat Price", group: "The retreat", page: true, seed: "$3,600" },
  { key: "retreat_payment_plan", name: "Retreat Payment Plan", group: "The retreat", page: true, seed: "2 payments of $1500 is available." },
  { key: "retreat_registration_closes", name: "Retreat Registration Closes", group: "The retreat", page: true, seed: "August 13, 2026" },
  { key: "retreat_call_time", name: "Retreat Call Time", group: "Calls, arrival and departure", page: true, seed: "All calls take place on Fridays at 10:00 AM Eastern Time." },
  { key: "retreat_call_dates", name: "Retreat Call Dates", group: "Calls, arrival and departure", page: true, seed: "August 14, August 21, September 4, September 11" },
  { key: "retreat_session_deadline", name: "Retreat Session Deadline", group: "Calls, arrival and departure", seed: "August 1" },
  { key: "retreat_arrival_window", name: "Retreat Arrival Window", group: "Calls, arrival and departure", seed: "August 27 • 12-2PM" },
  { key: "retreat_departure_window", name: "Retreat Departure Window", group: "Calls, arrival and departure", seed: "August 30 • 2-6PM" },
  { key: "retreat_address", name: "Retreat Address", group: "Calls, arrival and departure" },
  { key: "zoom_link", name: "Zoom Link", group: "Links used in emails" },
  { key: "telegram_group_link", name: "Telegram Group Link", group: "Links used in emails" },
  { key: "application_link", name: "Application Link", group: "Links used in emails" },
  { key: "intake_call_link", name: "Intake Call Link", group: "Links used in emails" },
  { key: "intake_form_link", name: "Intake Form Link", group: "Links used in emails" },
  { key: "private_session_link", name: "Private Session Link", group: "Links used in emails" },
  { key: "retreat_payment", name: "Retreat Payment", group: "Payment and contact" },
  { key: "retreat_payment_card", name: "Retreat Payment Card", group: "Payment and contact" },
  { key: "lodging_payment", name: "Lodging Payment", group: "Payment and contact" },
  { key: "kerry_phone", name: "Kerry Phone", group: "Payment and contact" },
];

const DEFAULT_SETTINGS = { mode: "waitlist", closeApplication: false, startDate: "2027-08-06", endDate: "2027-08-10", closeDate: "", values: {} };

async function readJson(env, key, fallback) {
  const raw = await env.CONFIG.get(key);
  if (!raw) return fallback;
  try { return JSON.parse(raw); } catch { return fallback; }
}

async function loadSettings(env) {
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
  return json({ page, preview, waitlist: st.waitlist, applicationClosed: st.applicationClosed, values: pageValues(s.values || {}), overrides: doc.overrides }, 200, { ...cors, "Cache-Control": "no-store" });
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
    key: f.key, name: f.name, group: f.group, page: !!f.page, tag: `{{custom_values.${f.key}}}`,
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
      s[k] = n[k];
    }
    if (s.startDate && s.endDate && s.endDate < s.startDate) return json({ error: "The end date is before the start date." }, 400, cors);
  }
  try {
    if (d.values) {
      const cvs = await ghlCustomValues(ctx);
      for (const f of RETREAT_FIELDS) {
        if (!(f.key in d.values)) continue;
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
