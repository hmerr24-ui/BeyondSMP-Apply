import { readSession, readSessionAccessToken, makeCookie } from "../_lib/session.js";

export default async function handler(req,res) {
  res.setHeader("Cache-Control","private, no-store");
  if(req.method==="POST") {
    res.setHeader("Set-Cookie",makeCookie("beyond_session","",0));
    return res.status(200).json({ok:true});
  }
  if(req.method!=="GET") return res.status(405).end();
  const user=readSession(req);
  if(!user) return res.status(200).json({authenticated:false});
  const accessToken=readSessionAccessToken(req);
  if(!accessToken || !process.env.DISCORD_GUILD_ID) return res.status(200).json({authenticated:false});
  try {
    const memberResponse=await fetch("https://discord.com/api/v10/users/@me/guilds/"+process.env.DISCORD_GUILD_ID+"/member",{
      headers:{Authorization:"Bearer "+accessToken}
    });
    if(memberResponse.status===404) return res.status(200).json({authenticated:true,user:{...user,roles:[],guild_member:false}});
    if(memberResponse.status===401) return res.status(401).json({authenticated:false,error:"Your Discord session expired. Please sign in again."});
    if(!memberResponse.ok) throw new Error("Discord membership check failed: "+memberResponse.status);
    const member=await memberResponse.json();
    return res.status(200).json({authenticated:true,user:{...user,roles:member.roles||[],nick:member.nick||null,guild_member:true}});
  } catch(error) {
    console.error("Discord role check failed",error);
    return res.status(503).json({authenticated:false,error:"Discord roles could not be checked right now."});
  }
}
