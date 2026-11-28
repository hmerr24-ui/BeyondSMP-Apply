import { neon } from "@neondatabase/serverless";
import { readSession, readSessionAccessToken } from "./_lib/session.js";

const questions = {
  minecraft:"What is your Minecraft username?",
  age:"What is your age range?",
  timezone:"What is your time zone?",
  availability:"What is your availability and expected activity?",
  experience:"What experience do you have?",
  fabric:"What experience do you have with Fabric?",
  troubleshoot:"How would you approach a mod conflict or broken update?",
  scenario:"How would you handle a disagreement between two players?",
  community:"What makes a good SMP community?",
  project:"Tell us about a project you're proud of.",
  debug:"How do you normally approach debugging a problem?",
  style:"What building styles are you most comfortable with?",
  portfolio:"Do you have builds or screenshots you could show the team?",
  why:"Why do you want to join the Beyond SMP team?",
  choose:"Why should we choose you?",
  anything:"Anything else you'd like us to know?"
};
const roleNames={modpack:"Modpack Maintainer",moderator:"Moderator",developer:"Developer",builder:"Builder"};
const blockingDiscordRoles={
  modpack:["1566588544875634768"],
  moderator:["1497642831983153184","1569148466305966170"],
  developer:["1576232240604651691"],
  builder:["1576232445307523092"]
};

export default async function handler(req,res) {
  if(req.method!=="POST") return res.status(405).json({error:"Method not allowed."});
  const user=readSession(req);
  const accessToken=readSessionAccessToken(req);
  if(!user || !accessToken) return res.status(401).json({error:"Please sign in with Discord again before applying."});
  const {role,answers}=req.body||{};
  if(!roleNames[role] || !answers || typeof answers!=="object" || Array.isArray(answers)) return res.status(400).json({error:"Please complete the application form."});
  const required=["minecraft","age","timezone","availability","why","choose"];
  if(required.some(key=>!String(answers[key]||"").trim())) return res.status(400).json({error:"Please complete all required fields."});
  if(!process.env.DATABASE_URL || !process.env.APPLICATION_WEBHOOK_URL || !/^\d+$/.test(process.env.DISCORD_GUILD_ID||"")) return res.status(503).json({error:"Applications are temporarily unavailable. Please try again later."});
  try {
    // Verify current membership with the signed-in applicant's OAuth grant.
    const memberResponse=await fetch("https://discord.com/api/v10/users/@me/guilds/"+process.env.DISCORD_GUILD_ID+"/member",{
      headers:{Authorization:"Bearer "+accessToken}
    });
    if(memberResponse.status===404) return res.status(403).json({error:"You must be a member of the Beyond SMP Discord server to apply."});
    if(memberResponse.status===401) return res.status(401).json({error:"Your Discord session expired. Please sign in again."});
    if(!memberResponse.ok) throw new Error("Discord membership verification failed: "+memberResponse.status);
    const currentMember=await memberResponse.json();
    const memberRoleIds=new Set((currentMember.roles||[]).map(String));
    if((blockingDiscordRoles[role]||[]).some(roleId=>memberRoleIds.has(roleId))) {
      return res.status(403).json({error:"You already have this role. Please choose another application."});
    }
    const db=neon(process.env.DATABASE_URL);
    await db.query("CREATE SCHEMA IF NOT EXISTS beyond_bot");
    await db.query("CREATE SEQUENCE IF NOT EXISTS beyond_bot.website_application_id_seq AS BIGINT START WITH -1 INCREMENT BY -1 MINVALUE -9223372036854775807 MAXVALUE -1");
    await db.query("CREATE TABLE IF NOT EXISTS beyond_bot.staff_applications_shared (id BIGINT PRIMARY KEY, guild_id BIGINT NOT NULL, user_id BIGINT NOT NULL, answers JSONB NOT NULL DEFAULT '{}'::jsonb, created BIGINT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', reviewer_id BIGINT, decision_reason TEXT, form_name TEXT NOT NULL DEFAULT 'Staff application')");
    const rows=await db.query("SELECT nextval('beyond_bot.website_application_id_seq') AS id");
    const id=Number(rows[0].id), created=Math.floor(Date.now()/1000);
    const applicantName=user.global_name||user.username;
    const payload={...answers,role,source:"website",applicant_discord_id:user.id,applicant_discord_username:user.username,applicant_username:applicantName,applicant_roles:currentMember.roles||[],applicant_nick:currentMember.nick||null};
    const formName=("Website — "+roleNames[role]).slice(0,100);
    await db.query("INSERT INTO beyond_bot.staff_applications_shared (id,guild_id,user_id,answers,created,status,form_name) VALUES ($1,$2,$3,$4::jsonb,$5,'pending',$6)",[id,process.env.DISCORD_GUILD_ID,user.id,JSON.stringify(payload),created,formName]);
    const labels=Object.entries(answers).map(([key,value])=>({
      name:(questions[key]||key).slice(0,256),
      value:String(value||"—").slice(0,1000)||"—",
      inline:false
    })).slice(0,25);
    const threadName=("Staff Application — "+String(answers.minecraft||applicantName)).slice(0,100);
    const webhookUrl=new URL(process.env.APPLICATION_WEBHOOK_URL);
    webhookUrl.searchParams.set("wait","true");
    const notice=await fetch(webhookUrl,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
      thread_name:threadName,
      content:"<@"+user.id+"> has submitted a **"+roleNames[role]+"** application.",
      embeds:[{
        title:roleNames[role]+" application",
        description:"Applicant: <@"+user.id+"> (\u0060"+applicantName+"\u0060)\nApplication WEB-"+Math.abs(id)+" is awaiting review.\n\n**To accept or deny this application, please visit [https://beyond-smp.com](https://beyond-smp.com).**",
        color:13284940,fields:labels,footer:{text:"Beyond SMP • Website Applications"},timestamp:new Date().toISOString()
      }]
    })});
    if(!notice.ok) {
      const errorText=await notice.text();
      console.error("Discord application forum webhook failed",{status:notice.status,response:errorText.slice(0,2000)});
      return res.status(502).json({error:"Your application was saved, but the staff notification could not be sent. Please contact staff."});
    }
    const message=await notice.json();
    const threadId=message.channel_id;
    if(!threadId) {
      console.error("Discord webhook succeeded but did not return a forum thread channel ID",{application:id});
      return res.status(502).json({error:"Your application was saved, but its staff forum thread could not be confirmed. Please contact staff."});
    }
    payload._discord_thread_id=threadId;
    await db.query("UPDATE beyond_bot.staff_applications_shared SET answers=$1::jsonb WHERE id=$2",[JSON.stringify(payload),id]);
    return res.status(201).json({ok:true,reference:"WEB-"+Math.abs(id)});
  } catch(error) {
    console.error("Application submission failed",error);
    return res.status(500).json({error:"We could not submit your application. Please try again later."});
  }
}
