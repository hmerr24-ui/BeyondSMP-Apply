import { cookies, makeCookie, createSession } from "../_lib/session.js";
export default async function handler(req,res) {
  if(req.method!=="GET") return res.status(405).end();
  const {code,state}=req.query||{};
  const jar=cookies(req);
  if(!code || !state || state!==jar.beyond_oauth_state) return res.status(400).send("Discord sign-in could not be verified. Please try again.");
  const {DISCORD_CLIENT_ID,DISCORD_CLIENT_SECRET,DISCORD_REDIRECT_URI,DISCORD_GUILD_ID,SESSION_SECRET}=process.env;
  if(!DISCORD_CLIENT_ID || !DISCORD_CLIENT_SECRET || !DISCORD_REDIRECT_URI || !DISCORD_GUILD_ID || !SESSION_SECRET) return res.status(503).send("Discord sign-in is not configured.");
  try {
    const tokenResponse=await fetch("https://discord.com/api/oauth2/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({client_id:DISCORD_CLIENT_ID,client_secret:DISCORD_CLIENT_SECRET,grant_type:"authorization_code",code:String(code),redirect_uri:DISCORD_REDIRECT_URI})});
    const token=await tokenResponse.json();
    if(!tokenResponse.ok || !token.access_token) throw new Error("Discord token exchange failed");
    const headers={Authorization:"Bearer "+token.access_token};
    const [profileResponse,memberResponse]=await Promise.all([
      fetch("https://discord.com/api/users/@me",{headers}),
      fetch("https://discord.com/api/users/@me/guilds/"+DISCORD_GUILD_ID+"/member",{headers})
    ]);
    if(!profileResponse.ok) throw new Error("Could not retrieve Discord profile");
    if(!memberResponse.ok) return res.status(403).send("You must join the Beyond SMP Discord server before applying.");
    const profile=await profileResponse.json(), member=await memberResponse.json();
    const user={id:profile.id,username:profile.username,global_name:profile.global_name||profile.username,avatar:profile.avatar||null,roles:member.roles||[],nick:member.nick||null};
    res.setHeader("Set-Cookie",[
      makeCookie("beyond_session",createSession(user,token.access_token),7*24*60*60),
      makeCookie("beyond_oauth_state","",0)
    ]);
    return res.redirect(302,"/");
  } catch(error) {
    console.error("Discord OAuth callback failed",error);
    return res.status(502).send("Discord sign-in failed. Please try again.");
  }
}
