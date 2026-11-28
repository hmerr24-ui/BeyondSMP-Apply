import { readSession, makeCookie } from "../_lib/session.js";
export default function handler(req,res) {
  if(req.method==="POST") {
    res.setHeader("Set-Cookie",makeCookie("beyond_session","",0));
    return res.status(200).json({ok:true});
  }
  if(req.method!=="GET") return res.status(405).end();
  const user=readSession(req);
  if(!user) return res.status(200).json({authenticated:false});
  return res.status(200).json({authenticated:true,user});
}
