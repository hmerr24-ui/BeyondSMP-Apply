import crypto from "node:crypto";

function cookieMap(req) {
  return Object.fromEntries((req.headers.cookie || "").split(";").map(v => {
    const i=v.indexOf("="); return i<0?["",""]:[v.slice(0,i).trim(),decodeURIComponent(v.slice(i+1).trim())];
  }).filter(([k])=>k));
}
function sign(value) {
  return crypto.createHmac("sha256", process.env.SESSION_SECRET).update(value).digest("base64url");
}
export function makeCookie(name,value,maxAge) {
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}
export function readSession(req) {
  const token=cookieMap(req).beyond_session;
  if(!token || !process.env.SESSION_SECRET) return null;
  const i=token.lastIndexOf(".");
  if(i<1) return null;
  const body=token.slice(0,i), mac=token.slice(i+1), expected=sign(body);
  const a=Buffer.from(mac), b=Buffer.from(expected);
  if(a.length!==b.length || !crypto.timingSafeEqual(a,b)) return null;
  try {
    const session=JSON.parse(Buffer.from(body,"base64url").toString("utf8"));
    if(session.exp<Date.now()) return null;
    return session.user;
  } catch { return null; }
}
export function createSession(user) {
  const body=Buffer.from(JSON.stringify({user,exp:Date.now()+7*24*60*60*1000})).toString("base64url");
  return body+"."+sign(body);
}
export function cookies(req) { return cookieMap(req); }
