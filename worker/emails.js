// The admin's Retreat Emails list. Timing was read from the workflows in the CRM
// on 2026-12-07: if a workflow's trigger or waits change, change the line here.
// Previews and edit links come from the live templates, matched by name. `flow`
// is used for the edit link only when there is no template (or it is not synced).

const LIST = [
  { template: "Retreat Wait List", when: "Half a minute after a woman joins the wait list. A short text goes out right after it.", flow: "f38ccbac-57b2-4b5b-b009-9f4e6c8a65c1" },
  { template: "Automation: Abandoned Application", when: "1 hour after someone starts the application and does not finish it." },
  { template: "Automation: Application Received", when: "Right after the application is submitted.", flow: "a7d97a07-3b66-477d-a573-6a8eecbe2079" },
  { template: "Intake Call Request", when: "When you choose Invite to Book a Call on the next steps form.", flow: "df5e9503-c276-4827-8cd9-9ec7065a57f3" },
  { template: "Not a Fit: Application Follow-Up", when: "When you choose Disqualify on the next steps form." },
  { template: "Not a Fit: After-Call Follow-Up", when: "When you mark the consultation call Not a Fit." },
  { template: "Retreat Invite", when: "When you choose Invite or Invite VIP in Registrants." },
  { template: "It's Official, Babe", when: "As soon as she is registered: payment received, moved to Registered or registered by you." },
  { template: "Automation: Intake Form Received", when: "When her intake is complete, from the intake form or her checklist." },
  { template: "Nurture: Retreat Call Reminder", when: "The day before each group call, once the call dates are set." },
  { template: "Nurture: Before Retreat", when: "Two weeks before the retreat, the day preparation begins." },
  { template: "Nurture: After Retreat", when: "The day after the retreat ends." },
];

import { findContact } from "./portal.js";

// The CRM lists one folder at a time, so look inside every folder too.
async function allTemplates(ctx, parent = "", depth = 0) {
  const res = await fetch(`${ctx.BASE}/emails/builder?locationId=${ctx.LOCATION_ID}&limit=100${parent ? "&parentId=" + parent : ""}`, { headers: ctx.headers });
  if (!res.ok) throw new Error(String(res.status));
  const out = [];
  for (const t of (await res.json()).builders || []) {
    if (t.templateType !== "folder") out.push(t);
    else if (depth < 3) out.push(...(await allTemplates(ctx, t.id, depth + 1)));
  }
  return out;
}

export async function retreatEmails(cors, json, ctx) {
  try {
    const all = await allTemplates(ctx);
    const app = `https://app.yourvbm.com/v2/location/${ctx.LOCATION_ID}`;
    const emails = LIST.map((m) => {
      const t = all.find((x) => x.name === m.template);
      return {
        name: m.template, when: m.when, note: m.note || (t ? "" : "This one is written inside its workflow, so Edit opens the workflow and there is no preview here."),
        preview: t ? t.previewUrl || "" : "", test: !!(t && t.previewUrl),
        edit: m.flow && !t ? `https://app.yourvbm.com/location/${ctx.LOCATION_ID}/workflow/${m.flow}` : t ? `${app}/marketing/emails/templates/${t.id}/editor` : "",
      };
    });
    return json({ emails }, 200, cors);
  } catch (e) {
    return json({ error: "Couldn't load the emails from your CRM. Please try again." }, 502, cors);
  }
}

// POST /admin/retreat/emails {name, to} — one email, sent to one contact, with the
// retreat details and that contact's own values filled in.
const LINK_FIELD = "vLw3lukNHeuJ7lppnTDt";
const clean = (v) => String(v ?? "").replace(/[&<>"]/g, (x) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[x]).replace(/\n/g, "<br>");

export async function retreatEmailTest(request, cors, json, ctx) {
  const d = await request.json().catch(() => ({}));
  const to = String(d.to || "").trim().toLowerCase();
  if (!LIST.some((m) => m.template === d.name)) return json({ error: "Unknown email." }, 400, cors);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) return json({ error: "Type the email address to send the test to." }, 400, cors);
  try {
    const c = await findContact(ctx, "email", to);
    if (!c) return json({ error: "No one in your CRM has that email. Use an address that is a contact." }, 404, cors);
    const t = (await allTemplates(ctx)).find((x) => x.name === d.name);
    if (!t || !t.previewUrl) return json({ error: "This email has no template to send." }, 400, cors);
    const page = await fetch(t.previewUrl);
    if (!page.ok) throw new Error(String(page.status));
    const values = await ctx.values();
    const mine = {
      first_name: c.firstName, last_name: c.lastName, name: [c.firstName, c.lastName].filter(Boolean).join(" "), email: c.email, phone: c.phone,
      retreat_checklist_signin_link: (c.customFields || []).find((f) => f.id === LINK_FIELD)?.value || values.retreat_checklist_link,
    };
    // Any tag not known here is left for the CRM to fill.
    const html = (await page.text())
      .replace(/\{\{\s*custom_values\.([a-z0-9_]+)\s*\}\}/gi, (all, k) => (k in values ? clean(values[k]) : all))
      .replace(/\{\{\s*contact\.([a-z0-9_]+)\s*\}\}/gi, (all, k) => (k in mine ? clean(mine[k]) : all));
    const sent = await fetch(`${ctx.BASE}/conversations/messages`, { method: "POST", headers: ctx.headers,
      body: JSON.stringify({ type: "Email", contactId: c.id, subject: `Test: ${d.name}`, html }) });
    if (!sent.ok) throw new Error(String(sent.status));
    return json({ ok: true }, 200, cors);
  } catch (e) {
    console.log("test email failed", e.message);
    return json({ error: "The test did not send. Please try again." }, 502, cors);
  }
}
