import { neon } from "@neondatabase/serverless";

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });
  const { role, answers } = req.body || {};
  if (!role || typeof role !== "string" || !answers || typeof answers !== "object" || Array.isArray(answers)) {
    return res.status(400).json({ error: "Please complete the application form." });
  }
  const required = ["minecraft", "discord", "age", "timezone", "availability", "why", "choose"];
  if (required.some((key) => !String(answers[key] || "").trim())) {
    return res.status(400).json({ error: "Please complete all required fields." });
  }
  if (!process.env.DATABASE_URL || !process.env.APPLICATION_WEBHOOK_URL || !/^\d+$/.test(process.env.DISCORD_GUILD_ID || "")) {
    return res.status(503).json({ error: "Applications are temporarily unavailable. Please try again later." });
  }
  try {
    const db = neon(process.env.DATABASE_URL);
    await db.query("CREATE SCHEMA IF NOT EXISTS beyond_bot");
    await db.query("CREATE SEQUENCE IF NOT EXISTS beyond_bot.website_application_id_seq AS BIGINT START WITH -1 INCREMENT BY -1 MINVALUE -9223372036854775807 MAXVALUE -1");
    await db.query("CREATE TABLE IF NOT EXISTS beyond_bot.staff_applications_shared (id BIGINT PRIMARY KEY, guild_id BIGINT NOT NULL, user_id BIGINT NOT NULL, answers JSONB NOT NULL DEFAULT '{}'::jsonb, created BIGINT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', reviewer_id BIGINT, decision_reason TEXT, form_name TEXT NOT NULL DEFAULT 'Staff application')");
    const rows = await db.query("SELECT nextval('beyond_bot.website_application_id_seq') AS id");
    const id = Number(rows[0].id);
    const created = Math.floor(Date.now() / 1000);
    const payload = { ...answers, role, source: "website" };
    const formName = ("Website — " + role).slice(0, 100);
    await db.query("INSERT INTO beyond_bot.staff_applications_shared (id,guild_id,user_id,answers,created,status,form_name) VALUES ($1,$2,0,$3::jsonb,$4,'pending',$5)", [id, process.env.DISCORD_GUILD_ID, JSON.stringify(payload), created, formName]);
    const fields = Object.entries(payload).map(([name, value]) => ({
      name: String(name).slice(0, 256),
      value: String(value || "—").slice(0, 1000) || "—",
      inline: false
    })).slice(0, 20);
    // A forum webhook needs thread_name to create a separate forum post.
    const applicant = String(answers.minecraft || "Applicant").trim().slice(0, 70);
    const threadName = ("Staff Application — " + applicant).slice(0, 100);
    const webhookUrl = new URL(process.env.APPLICATION_WEBHOOK_URL);
    webhookUrl.searchParams.set("wait", "true");
    webhookUrl.searchParams.set("thread_name", threadName);

    const notice = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ embeds: [{
        title: "New website staff application",
        description: "Application WEB-" + Math.abs(id) + " is awaiting review.",
        color: 13284940,
        fields,
        footer: { text: "Beyond SMP • Website Applications" },
        timestamp: new Date().toISOString()
      }] })
    });
    if (!notice.ok) {
      const discordError = await notice.text();
      console.error("Discord application forum webhook failed", {
        status: notice.status,
        response: discordError.slice(0, 2000)
      });
      return res.status(502).json({ error: "Your application was saved, but the staff notification could not be sent. Please contact staff." });
    }
    return res.status(201).json({ ok: true, reference: "WEB-" + Math.abs(id) });
  } catch (error) {
    console.error("Application submission failed", error);
    return res.status(500).json({ error: "We could not submit your application. Please try again later." });
  }
}
