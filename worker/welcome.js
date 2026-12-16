// The confirmation email people get from kerrykott.com/subscribe. The admin edits the words;
// the footer under them stays as the template has it. The subject lives on the workflow step.
import { parseEmail, buildTemplate } from "./footer.js";

const TEMPLATE_ID = "6b17f3f8bd04d622873a2cfc"; // "Subscribe - Welcome"
const WORKFLOW_ID = "5f526b1c-57ec-4e01-a572-d5b56c602b12"; // "Subscribe Confirmation"
const USER_ID = "dGv4nak27VgXDp9VGhoC";
const KEY = "welcome-email";
const DEFAULT_BODY = [
  "Hi {{contact.first_name}},",
  "Thank you for subscribing. I’m so glad you’re here.",
  "You’ll hear from me about the things you picked. You can change your choices or take a break any time with the preferences link at the bottom of this email.",
  "With love,\nKerry"
].join("\n\n");

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export function bodyHtml(text) {
  return text.split(/\n\s*\n/).map((p) => `<p><span style="font-size: 16px">${esc(p.trim()).replace(/\n/g, "<br>")}</span></p>`).join("<p>&nbsp;</p>");
}

async function template(ctx) {
  const res = await fetch(`${ctx.BASE}/emails/builder?locationId=${ctx.LOCATION_ID}&limit=100`, { headers: ctx.headers });
  if (!res.ok) throw new Error(`The CRM did not return the email list (${res.status}).`);
  const t = ((await res.json()).builders || []).find((x) => x.id === TEMPLATE_ID);
  if (!t) throw new Error("The welcome email template is missing in the CRM.");
  return t;
}

export async function welcomeGet(env, ctx) {
  const saved = await env.CONFIG.get(KEY, "json");
  return { body: saved ? saved.body : DEFAULT_BODY, locationId: ctx.LOCATION_ID, workflowId: WORKFLOW_ID };
}

export async function welcomeSave(env, ctx, input) {
  const body = String((input || {}).body || "").replace(/\r/g, "").trim();
  if (!body) throw new Error("The email needs some words.");
  if (body.length > 5000) throw new Error("That is too long for this email.");
  const t = await template(ctx);
  const html = await (await fetch(t.previewUrl)).text();
  const doc = parseEmail(html);
  const first = doc.sections[0] && doc.sections[0][0];
  if (!first || first.type !== "text" || doc.sections[0].length !== 1) {
    throw new Error("This email was redesigned in the CRM. Please edit it there.");
  }
  await env.CONFIG.put(`footer-backup:${TEMPLATE_ID}`, JSON.stringify({ name: t.name, at: new Date().toISOString(), html }), { expirationTtl: 90 * 86400 });
  first.content = bodyHtml(body);
  const built = buildTemplate(doc);
  const res = await fetch(`${ctx.BASE}/emails/builder/data`, {
    method: "POST", headers: ctx.headers,
    body: JSON.stringify({
      locationId: ctx.LOCATION_ID, templateId: TEMPLATE_ID, updatedBy: USER_ID, type: "builder", editorType: "builder",
      name: t.name, builderVersion: "2", parentId: "", isPlainText: false,
      html: built.html, dnd: built.editorData, editorData: built.editorData, previewJson: built.previewJson
    })
  });
  if (!res.ok) throw new Error(`The CRM refused the save (${res.status}).`);
  await env.CONFIG.put(KEY, JSON.stringify({ body }));
  return { body };
}
