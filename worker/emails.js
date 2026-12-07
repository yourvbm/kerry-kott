// The admin's Retreat Emails list. Timing was read from the workflows in the CRM
// on 2026-12-07: if a workflow's trigger or waits change, change the line here.
// Previews and edit links come from the live templates, matched by name. `flow`
// is used for the edit link only when there is no template (or it is not synced).

const LIST = [
  { template: "Retreat Wait List", when: "Half a minute after a woman joins the wait list. A short text goes out right after it.", note: "This workflow step is not synced to the template, so edit the email inside the Retreat Waitlist workflow.", flow: "f38ccbac-57b2-4b5b-b009-9f4e6c8a65c1" },
  { template: "Automation: Abandoned Application", when: "1 hour after someone starts the application and does not finish it." },
  { template: "Automation: Application Received", when: "Right after the application is submitted.", flow: "a7d97a07-3b66-477d-a573-6a8eecbe2079" },
  { template: "Intake Call Request", when: "When you choose Invite to Book a Call on the next steps form.", flow: "df5e9503-c276-4827-8cd9-9ec7065a57f3" },
  { template: "Not a Fit: Application Follow-Up", when: "When you choose Disqualify on the next steps form." },
  { template: "Not a Fit: After-Call Follow-Up", when: "When you mark the consultation call Not a Fit." },
  { template: "It's Official, Babe", when: "As soon as she is registered: payment received or moved to Registered." },
  { template: "Automation: Intake Form Received", when: "When her intake is complete, from the intake form or her checklist." },
  { template: "Nurture: Retreat Call Reminder", when: "The day before each group call, once the call dates are set." },
  { template: "Nurture: Before Retreat", when: "Two weeks before the retreat, the day preparation begins.", note: "Waiting for your approval. It will not send until it is switched on." },
  { template: "Nurture: After Retreat", when: "The day after the retreat ends.", note: "Waiting for your approval. It will not send until it is switched on." },
];

export async function retreatEmails(cors, json, ctx) {
  try {
    const res = await fetch(`${ctx.BASE}/emails/builder?locationId=${ctx.LOCATION_ID}&limit=100`, { headers: ctx.headers });
    if (!res.ok) throw new Error(String(res.status));
    const all = (await res.json()).builders || [];
    const app = `https://app.yourvbm.com/v2/location/${ctx.LOCATION_ID}`;
    const emails = LIST.map((m) => {
      const t = all.find((x) => x.name === m.template);
      return {
        name: m.template, when: m.when, note: m.note || (t ? "" : "This one is written inside its workflow, so Edit opens the workflow and there is no preview here."),
        preview: t ? t.previewUrl || "" : "",
        edit: m.flow && (!t || m.template === "Retreat Wait List") ? `https://app.yourvbm.com/location/${ctx.LOCATION_ID}/workflow/${m.flow}` : t ? `${app}/marketing/emails/templates/${t.id}/editor` : "",
      };
    });
    return json({ emails }, 200, cors);
  } catch (e) {
    return json({ error: "Couldn't load the emails from your CRM. Please try again." }, 502, cors);
  }
}
