// Admin > Email Footer. One list of footer links; "update" rewrites only those link rows
// (and optionally the preferences line) inside each GHL block email. Signatures, names and
// body copy stay exactly as each email has them.
//
// GHL only hands back the finished email, not its blocks, so each email is rebuilt into blocks
// from that HTML. Anything the rebuild does not fully understand is skipped, never written.
// Until env.FOOTER_LIVE is "1", only templates whose name starts "ZZ TEST" can be written.

import { SKELETON } from "./footer-skeleton.js";

const KEY = "email-footer";
const USER_ID = "dGv4nak27VgXDp9VGhoC"; // GHL needs a user id on template writes
const PREFS_URL = "https://admin.kerrykott.com/preferences#c={{contact.id}}";
const ROWS = ["contact", "connect", "podcast"];

export const DEFAULT_FOOTER = {
  contact: [{ label: "KERRYKOTT.COM", url: "https://kerrykott.com/" }],
  connect: [
    { label: "WEBSITE", url: "https://kerrykott.com/" },
    { label: "INSTAGRAM", url: "http://instagram.com/natureisalwaysnude" },
    { label: "FACEBOOK", url: "http://facebook.com/natureisalwaysnude" },
    { label: "TIKTOK", url: "https://vm.tiktok.com/ZMJpN6e65/" }
  ],
  podcast: [
    { label: "SPOTIFY", url: "https://open.spotify.com/show/0zzuIzrp5ec3g28tCAC73R" },
    { label: "APPLE PODCASTS", url: "https://podcasts.apple.com/us/podcast/naked-human/id1668267696" },
    { label: "AUDIBLE", url: "https://www.audible.com/pd/B0BT6TP5BY" },
    { label: "AMAZON MUSIC", url: "https://music.amazon.com/podcasts/07acff87-eb58-4b71-b0d5-28979b9fa87e/naked-human" }
  ],
  preferences: false
};

const escHtml = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function cleanFooter(input) {
  const out = { preferences: !!(input && input.preferences) };
  for (const row of ROWS) {
    out[row] = (Array.isArray(input && input[row]) ? input[row] : []).slice(0, 12).map((l) => {
      const label = String((l && l.label) || "").trim().slice(0, 40);
      let url = String((l && l.url) || "").trim();
      if (url && !/^[a-z]+:/i.test(url)) url = "https://" + url;
      if (!label || !/^(https?:\/\/|mailto:)[^\s"<>]+$/i.test(url)) throw new Error(`Each link needs a name and a web address. Check "${label || url}".`);
      return { label, url };
    });
    if (!out[row].length) throw new Error("Each row needs at least one link.");
  }
  return out;
}

// ---------- reading the finished email ----------

const squash = (h) => h.replace(/<[^>]+>/g, "").replace(/&nbsp;| |\s/g, "").toUpperCase();
export const words = (h) => h.replace(/<!--[\s\S]*?-->/g, "").replace(/<[^>]+>/g, " ").replace(/&nbsp;| /g, " ").replace(/\s+/g, "");
const linksIn = (h) => [...h.matchAll(/<a\b[^>]*?href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => [m[1].replace(/&amp;/g, "&"), squash(m[2])]);

const pad = (style, side) => { const m = style.match(new RegExp(`padding-${side}:(\\d+)px`)); return m ? Number(m[1]) : 0; };
const css = (style, name) => { const m = style.match(new RegExp(`(?:^|;)\\s*${name}:\\s*([^;]+)`)); return m ? m[1].trim() : ""; };

export function parseEmail(html) {
  const body = html.slice(html.indexOf("<body"));
  if (/mj-column-per-(?!100)/.test(body)) throw new Error("it has side by side columns");
  const sections = body.split(/(?=class="mj-column-per-100)/).slice(1).map((part) => {
    const cells = [...part.matchAll(/<td\s+align="(\w+)"[^>]*?style="font-size:0px;(padding:[^"]*?)word-break:break-word;"\s*>/g)];
    return cells.map((m, i) => {
      const chunk = part.slice(m.index + m[0].length, i + 1 < cells.length ? cells[i + 1].index : part.length);
      const b = { align: m[1], padding: ["top", "bottom", "left", "right"].map((s) => [s, pad(m[2], s)]) };
      const text = chunk.match(/^\s*<div\s+style="(font-family:[^"]*)"\s*>([\s\S]*?)<\/div>(?:\s|<!--[\s\S]*?-->)*<\/td>/);
      if (text) return { ...b, type: "text", style: text[1], content: text[2] };
      const button = chunk.match(/<a\s+href="([^"]*)"\s+style="(display:inline-block;[^"]*)"[^>]*>([\s\S]*?)<\/a>/);
      if (button) return { ...b, type: "button", href: button[1], style: button[2], label: button[3].trim() };
      const img = chunk.match(/<img[^>]*?src="([^"]+)"[^>]*?width="(\d+)"/);
      if (img) {
        const link = chunk.match(/<a\s+href="([^"]*)"[^>]*>\s*<img/);
        const alt = chunk.match(/<img[^>]*?\salt="([^"]*)"/);
        return { ...b, type: "image", src: img[1], width: Number(img[2]), href: link ? link[1] : "", alt: alt ? alt[1] : "" };
      }
      throw new Error("it has a block type the admin cannot rebuild");
    });
  }).filter((s) => s.length);

  const blocks = sections.flat();
  const preview = body.match(/<div\s+style="display:none;font-size:1px[^"]*"\s*>([\s\S]*?)<\/div>/);
  const seen = blocks.map((b) => (b.type === "text" ? b.content : b.type === "button" ? b.label : "")).join(" ");
  const all = preview ? body.replace(preview[0], "") : body;
  // every word and picture in the email must be accounted for, or we do not touch it
  if (words(all.replace(/<\/body>[\s\S]*/, "")) !== words(seen)) throw new Error("part of it could not be read");
  const imgs = (s) => (s.match(/<img\b/g) || []).length;
  if (imgs(body.replace(/<!--[\s\S]*?-->/g, "")) !== blocks.filter((b) => b.type === "image").length + imgs(seen)) throw new Error("a picture could not be read");

  const bg = body.match(/class="email-content"\s+style="background-color:([^;"]+)/);
  return {
    sections,
    preheader: preview ? preview[1].trim() : "",
    background: bg ? bg[1].trim() : "#EAF0F6",
    imports: [...new Set(html.match(/@import url\([^)]*\);/g) || [])]
  };
}

// ---------- the footer edit ----------

const SMALL = "font-size: x-small; font-family: verdana, geneva, sans-serif";
function rowHtml(row, links) {
  const a = (l) => {
    const label = escHtml(l.label);
    return `<a target="_blank" rel="noopener noreferrer nofollow" href="${escHtml(l.url)}">${row === "connect" ? label : `<span style="${SMALL}">${label}</span>`}</a>`;
  };
  const sep = row === "connect" ? "&nbsp;|&nbsp;" : `<span style="${SMALL}">&nbsp;|&nbsp;</span>`;
  return `<p style="line-height: 1;">${links.map(a).join(sep)}</p>`;
}
const prefsHtml = (on) => {
  const a = (url, label) => `<a target="_blank" href="${url}" style="color:#000000">${label}</a>`;
  return '<p style="line-height: 1.5;"><span style="font-size: 14px; font-family: arial, helvetica, sans-serif">' +
    (on ? a(PREFS_URL, "Update your preferences") + "&nbsp;|&nbsp;" : "") + a("{{email.unsubscribe_link}}", "Unsubscribe") + "</span></p>";
};
const HEADINGS = { contact: (t) => t === "//CONTACT", connect: (t) => t.startsWith("//CONNECTWITH"), podcast: (t) => t.includes("NAKEDHUMANPODCAST") };
const sameLinks = (p, links) => JSON.stringify(linksIn(p)) === JSON.stringify(links.map((l) => [l.url, squash(l.label)]));

// Returns the new content for one text block (unchanged string when nothing differs).
function editBlock(content, footer, found) {
  const paras = content.match(/<p\b[^>]*>[\s\S]*?<\/p>/g) || [];
  let out = content;
  paras.forEach((p, i) => {
    for (const row of ROWS) {
      if (!HEADINGS[row](squash(p))) continue;
      const next = paras.slice(i + 1).find((q) => squash(q));
      if (!next || !next.includes("<a ")) continue;
      found.add(row);
      if (!sameLinks(next, footer[row])) out = out.replace(next, () => rowHtml(row, footer[row]));
    }
  });
  if (content.includes("{{email.unsubscribe_link}}")) {
    const hasPrefs = content.includes(PREFS_URL);
    if (footer.preferences !== hasPrefs) {
      if (words(content).length > 160) throw new Error("the unsubscribe line is mixed in with other writing");
      out = prefsHtml(footer.preferences);
    }
  }
  return out;
}

export const hasFooter = (html) => squash(html.replace(/<style[\s\S]*?<\/style>/g, "")).includes("NAKEDHUMANPODCAST");

// ---------- blocks back to GHL ----------

const clone = (o) => JSON.parse(JSON.stringify(o));
const set = (list, name, value) => { const a = list.find((x) => x.name === name); if (a) a.default = value; else list.push({ name, default: value }); };

export function buildTemplate(doc) {
  const attrs = {}, elements = [], previewSections = [], rows = [];
  doc.sections.forEach((blocks, s) => {
    const secId = `mj-section-yvbm${s}`, colId = `mj-column-yvbm${s}`;
    attrs[secId] = clone(SKELETON.attrTpl.section);
    attrs[colId] = clone(SKELETON.attrTpl.column);
    const els = [], kids = [];
    blocks.forEach((b, i) => {
      const id = `mj-${b.type}-yvbm${s}x${i}`;
      const at = clone(SKELETON.attrTpl[b.type]), pv = clone(SKELETON.previewTpl[b.type]);
      pv.id = id;
      const both = (name, v, unit = "") => { set(at.attributes, name, v); pv.attributes[name] = unit ? v + unit : v; };
      b.padding.forEach(([side, v]) => both("padding-" + side, v, "px"));
      const p = Object.fromEntries(b.padding);
      let inner;
      if (b.type === "text") {
        at.content = pv.content = b.content;
        both("font-family", css(b.style, "font-family"));
        both("font-size", parseInt(css(b.style, "font-size"), 10), "px");
        both("line-height", Number(css(b.style, "line-height")));
        inner = `<div style="${b.style}">${b.content}</div>`;
      } else if (b.type === "image") {
        both("src", b.src); both("width", b.width, "px"); both("align", b.align);
        set(at.attributes, "href", b.href); set(at.attributes, "alt", b.alt);
        if (b.href) pv.attributes.href = b.href; else delete pv.attributes.href;
        const img = `<img src="${b.src}" width="${b.width}" alt="${b.alt}" style="display:inline-block;border:0;max-width:100%">`;
        inner = b.href ? `<a href="${b.href}">${img}</a>` : img;
      } else {
        at.content = pv.content = b.label;
        const bg = css(b.style, "background"), radius = parseInt(css(b.style, "border-radius"), 10) || 0;
        both("href", b.href); set(at.attributes, "url", b.href); both("align", b.align);
        both("background-color", bg); both("border-color", bg); both("border-width", 0, "px");
        both("color", css(b.style, "color")); both("font-size", parseInt(css(b.style, "font-size"), 10), "px");
        for (const c of ["top-left", "top-right", "bottom-left", "bottom-right"]) both(`border-${c}-radius`, radius, "px");
        inner = `<a href="${b.href}" style="${b.style}">${b.label}</a>`;
      }
      attrs[id] = at;
      kids.push(pv);
      els.push(b.type === "text" ? { id, tagName: "mj-text" } : { id, tagName: "mj-" + b.type, children: [] });
      rows.push(`<tr><td align="${b.align}" style="padding:${p.top}px ${p.right}px ${p.bottom}px ${p.left}px">${inner}</td></tr>`);
    });
    elements.push({ id: secId, tagName: "mj-section", children: [{ id: colId, tagName: "mj-column", children: els }] });
    previewSections.push({ tagName: "mj-section", attributes: clone(SKELETON.sectionAttrsPreview), children: [{ tagName: "mj-column", attributes: clone(SKELETON.columnAttrsPreview), children: kids }] });
  });

  const templateSettings = clone(SKELETON.templateSettings);
  set(templateSettings.body, "background-color", doc.background);
  const head = clone(SKELETON.head);
  head.children[0].content = doc.imports.join(" ") + " " + head.children[0].content;
  head.children.push({ tagName: "mj-preview", content: doc.preheader, attributes: {} });
  const bodyAttrs = { ...clone(SKELETON.bodyAttrs), "background-color": doc.background };
  const editorData = { elements, attrs, templateSettings };
  const previewJson = { tagName: "mjml", attributes: clone(SKELETON.rootAttrs), id: "1", children: [head, { tagName: "mj-body", attributes: bodyAttrs, children: previewSections }] };
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>${doc.imports.join("")}</style></head><body style="margin:0;background:${doc.background}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center"><table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff">${rows.join("")}</table></td></tr></table></body></html>`;
  return { html, editorData, previewJson };
}

// Pure: finished email in, what to write out. status: no-footer | same | changed
export function planFooter(html, footer) {
  if (!hasFooter(html)) return { status: "no-footer" };
  const doc = parseEmail(html);
  const found = new Set();
  let changed = false;
  for (const b of doc.sections.flat()) {
    if (b.type !== "text") continue;
    const next = editBlock(b.content, footer, found);
    if (next !== b.content) { b.content = next; changed = true; }
  }
  if (!found.has("connect") || !found.has("podcast")) throw new Error("its footer is laid out differently");
  return changed ? { status: "changed", doc } : { status: "same" };
}

// ---------- CRM ----------

async function listTemplates(env, ctx) {
  const base = `${ctx.BASE}/emails/builder?locationId=${ctx.LOCATION_ID}&limit=100`;
  const get = async (q) => {
    const res = await fetch(base + q, { headers: ctx.headers });
    if (!res.ok) throw new Error(`The CRM did not return the email list (${res.status}).`);
    return (await res.json()).builders || [];
  };
  const top = await get("");
  const all = top.map((t) => ({ ...t, parentId: "" }));
  for (const f of top.filter((t) => t.templateType === "folder")) {
    for (const t of await get("&parentId=" + encodeURIComponent(f.id))) all.push({ ...t, parentId: f.id });
  }
  const seen = new Set();
  const live = env.FOOTER_LIVE === "1";
  return all.filter((t) => {
    if (t.templateType !== "builder" || seen.has(t.id)) return false;
    seen.add(t.id);
    return live || t.name.startsWith("ZZ TEST");
  });
}

export async function footerGet(env, ctx) {
  const saved = await env.CONFIG.get(KEY, "json");
  const templates = await listTemplates(env, ctx);
  return { footer: saved || DEFAULT_FOOTER, live: env.FOOTER_LIVE === "1", templates: templates.map((t) => ({ id: t.id, name: t.name })) };
}

export async function footerSave(env, input) {
  const footer = cleanFooter(input);
  await env.CONFIG.put(KEY, JSON.stringify(footer));
  return { footer };
}

// One email per request, which keeps each call well inside the Worker's request limits.
export async function footerApply(env, ctx, id) {
  const footer = (await env.CONFIG.get(KEY, "json")) || DEFAULT_FOOTER;
  const t = (await listTemplates(env, ctx)).find((x) => x.id === id);
  if (!t) return { status: "skipped", reason: "it is not one the admin may change" };
  const html = await (await fetch(t.previewUrl)).text();
  let plan;
  try { plan = planFooter(html, footer); } catch (err) { return { status: "skipped", reason: err.message }; }
  if (plan.status !== "changed") return { status: plan.status };

  await env.CONFIG.put(`footer-backup:${id}`, JSON.stringify({ name: t.name, at: new Date().toISOString(), html }), { expirationTtl: 90 * 86400 });
  const built = buildTemplate(plan.doc);
  const res = await fetch(`${ctx.BASE}/emails/builder/data`, {
    method: "POST", headers: ctx.headers,
    body: JSON.stringify({
      locationId: ctx.LOCATION_ID, templateId: id, updatedBy: USER_ID, type: "builder", editorType: "builder",
      name: t.name, builderVersion: "2", parentId: t.parentId, isPlainText: false,
      html: built.html, dnd: built.editorData, editorData: built.editorData, previewJson: built.previewJson
    })
  });
  if (!res.ok) return { status: "skipped", reason: `the CRM refused the save (${res.status})` };
  const out = await res.json();
  const served = out.previewUrl ? await (await fetch(out.previewUrl)).text() : "";
  const bodyOf = (h) => words(h.slice(h.indexOf("<body")).replace(/<div\s+style="display:none[\s\S]*?<\/div>/, "").replace(/<\/body>[\s\S]*/, ""));
  if (served && bodyOf(served) !== bodyOf(built.html)) return { status: "check", reason: "saved, but it reads differently from what was sent. Open it and check it." };
  return { status: "updated" };
}
