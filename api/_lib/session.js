import crypto from "node:crypto";

function cookieMap(req) {
  return Object.fromEntries((req.headers.cookie || "").split(";").map(v => {
    const i=v.indexOf("="); return i<0?["",""]:[v.slice(0,i).trim(),decodeURIComponent(v.slice(i+1).trim())];
  }).filter(([k])=>k));
}
function signingKey() {
  return process.env.SESSION_SECRET;
}
function sign(value) {
  return crypto.createHmac("sha256", signingKey()).update(value).digest("base64url");
}
function encryptionKey() {
  return crypto.createHash("sha256").update(signingKey()).digest();
}
function encrypt(value) {
  const iv=crypto.randomBytes(12);
  const cipher=crypto.createCipheriv("aes-256-gcm",encryptionKey(),iv);
  const ciphertext=Buffer.concat([cipher.update(value,"utf8"),cipher.final()]);
  return [iv,cipher.getAuthTag(),ciphertext].map(part=>part.toString("base64url")).join(".");
}
function decrypt(value) {
  if(typeof value!=="string") return null;
  try {
    const [iv,tag,ciphertext]=value.split(".").map(part=>Buffer.from(part,"base64url"));
    if(!iv || !tag || !ciphertext || iv.length!==12 || tag.length!==16) return null;
    const decipher=crypto.createDecipheriv("aes-256-gcm",encryptionKey(),iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext),decipher.final()]).toString("utf8");
  } catch { return null; }
}
export function makeCookie(name,value,maxAge) {
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}
export function readSessionData(req) {
  const token=cookieMap(req).beyond_session;
  if(!token || !signingKey()) return null;
  const i=token.lastIndexOf(".");
  if(i<1) return null;
  const body=token.slice(0,i), mac=token.slice(i+1), expected=sign(body);
  const a=Buffer.from(mac), b=Buffer.from(expected);
  if(a.length!==b.length || !crypto.timingSafeEqual(a,b)) return null;
  try {
    const session=JSON.parse(Buffer.from(body,"base64url").toString("utf8"));
    if(session.exp<Date.now()) return null;
    return {user:session.user,accessToken:decrypt(session.encryptedAccessToken)};
  } catch { return null; }
}
export function readSession(req) {
  return readSessionData(req)?.user||null;
}
export function readSessionAccessToken(req) {
  return readSessionData(req)?.accessToken||null;
}
export function createSession(user,accessToken) {
  const body=Buffer.from(JSON.stringify({user,encryptedAccessToken:encrypt(accessToken),exp:Date.now()+7*24*60*60*1000})).toString("base64url");
  return body+"."+sign(body);
}
export function cookies(req) { return cookieMap(req); }
