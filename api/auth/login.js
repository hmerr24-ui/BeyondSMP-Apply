import crypto from "node:crypto";
import { makeCookie } from "../_lib/session.js";
export default async function handler(req,res) {
  if(req.method!=="GET") return res.status(405).end();
  const {DISCORD_CLIENT_ID,DISCORD_REDIRECT_URI,SESSION_SECRET}=process.env;
  if(!DISCORD_CLIENT_ID || !DISCORD_REDIRECT_URI || !SESSION_SECRET) return res.status(503).send("Discord sign-in is not configured.");
  const state=crypto.randomBytes(24).toString("hex");
  const url=new URL("https://discord.com/oauth2/authorize");
  url.searchParams.set("client_id",DISCORD_CLIENT_ID);
  url.searchParams.set("redirect_uri",DISCORD_REDIRECT_URI);
  url.searchParams.set("response_type","code");
  url.searchParams.set("scope","identify guilds.members.read");
  url.searchParams.set("state",state);
  res.setHeader("Set-Cookie",makeCookie("beyond_oauth_state",state,600));
  return res.redirect(302,url.toString());
}
