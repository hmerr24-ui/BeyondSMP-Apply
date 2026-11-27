import { neon } from "@neondatabase/serverless";

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });
  const { discord, case_id, reason } = req.body || {};
  const caseId = Number(case_id);
  if (!String(discord || "").trim() || String(discord).length > 80 || !Number.isSafeInteger(caseId) || caseId < 1 || !String(reason || "").trim() || String(reason).length > 4000) {
    return res.status(400).json({ error: "Please complete each field with valid information." });
  }
  if (!process.env.DATABASE_URL || !process.env.APPEALS_WEBHOOK_URL || !/^\d+$/.test(process.env.DISCORD_GUILD_ID || "")) {
    return res.status(503).json({ error: "Appeals are temporarily unavailable. Please try again later." });
  }
  try {
    const db = neon(process.env.DATABASE_URL);
    await db.query("CREATE SCHEMA IF NOT EXISTS beyond_bot");
    await db.query("CREATE SEQUENCE IF NOT EXISTS beyond_bot.website_appeal_id_seq AS BIGINT START WITH -1 INCREMENT BY -1 MINVALUE -9223372036854775807 MAXVALUE -1");
    await db.query("CREATE TABLE IF NOT EXISTS beyond_bot.staff_appeals_shared (id BIGINT PRIMARY KEY, guild_id BIGINT NOT NULL, user_id BIGINT NOT NULL, case_id BIGINT NOT NULL, reason TEXT NOT NULL, created BIGINT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', decision_reason TEXT, reviewer_id BIGINT)");
    const rows = await db.query("SELECT nextval('beyond_bot.website_appeal_id_seq') AS id");
    const id = Number(rows[0].id);
    const created = Math.floor(Date.now() / 1000);
    const fullReason = "Discord username: " + String(discord).trim() + "\n\n" + String(reason).trim();
    await db.query("INSERT INTO beyond_bot.staff_appeals_shared (id,guild_id,user_id,case_id,reason,created,status) VALUES ($1,$2,0,$3,$4,$5,'pending')", [id, process.env.DISCORD_GUILD_ID, caseId, fullReason, created]);
    const notice = await fetch(process.env.APPEALS_WEBHOOK_URL, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ embeds: [{
        title: "New website moderation appeal",
        description: "Appeal WEB-" + Math.abs(id) + " is awaiting review.",
        color: 13284940,
        fields: [
          { name: "Discord username", value: String(discord).trim().slice(0, 80) },
          { name: "Case ID", value: String(caseId), inline: true },
          { name: "Appeal reason", value: String(reason).trim().slice(0, 1000) }
        ],
        footer: { text: "Beyond SMP • Appeals" },
        timestamp: new Date().toISOString()
      }] })
    });
    if (!notice.ok) return res.status(502).json({ error: "Your appeal was saved, but the staff notification could not be sent. Please contact staff." });
    return res.status(201).json({ ok: true, reference: "WEB-" + Math.abs(id) });
  } catch (error) {
    console.error("Appeal submission failed", error);
    return res.status(500).json({ error: "We could not submit your appeal. Please try again later." });
  }
}
