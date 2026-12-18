// Only controls the visibility of public prerecorded samples. It is not authorization
// for a live voice provider or private data.
const TEST_ACCOUNT_SHA256="baf913be356647ed2fdb5cd2d46ac3e0c359aa560691c2f9801c339c277dfbf4";
const TEST_EMAIL_SHA256="377df9d7f77495cc1964dc049d5857439e1701f6335d5b963cad85122e0f0f80";

export async function mayShowVoicePreview(user, {getRemote, cryptoApi=globalThis.crypto, accountHash=TEST_ACCOUNT_SHA256, emailHash=TEST_EMAIL_SHA256}={}) {
  if(!user?.id)return {enabled:false};
  if(cryptoApi?.subtle) {
    const fingerprint=async value=>Array.from(new Uint8Array(await cryptoApi.subtle.digest(
      "SHA-256",new TextEncoder().encode(String(value||"").trim().toLowerCase())
    )),byte=>byte.toString(16).padStart(2,"0")).join("");
    try {
      if(await fingerprint(user.id)===accountHash)return {enabled:true};
      if(user.email_confirmed_at && user.email && await fingerprint(user.email)===emailHash)return {enabled:true};
    }catch{/* A temporarily unavailable Web Crypto API can use the authenticated check. */}
  }
  if(typeof getRemote!=="function")return {enabled:false};
  try{return {enabled:(await getRemote())?.enabled===true};}
  catch{return {enabled:false};}
}
