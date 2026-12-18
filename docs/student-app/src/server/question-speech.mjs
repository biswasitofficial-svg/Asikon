// Server-side only. This module is not called by production yet.
const VOICES = Object.freeze({
  bn: {locale:"bn-BD", name:"bn-BD-NabanitaNeural"},
  en: {locale:"en-US", name:"en-US-JennyNeural"},
});
const MAX_QUESTION = 500;
const MAX_AUDIO_BYTES = 320_000;
const escapeXml = (text) => text.replace(/[<>&"']/g, c =>
  ({"<":"&lt;",">":"&gt;","&":"&amp;",'"':"&quot;","'":"&apos;"})[c]);

export async function synthesizeQuestion({question, language, region, apiKey, fetchImpl=fetch}) {
  if (typeof region !== "string" || !/^[a-z][a-z0-9]{1,29}$/.test(region) ||
      typeof apiKey !== "string" || !apiKey.trim() || /[\r\n]/.test(apiKey)) {
    throw new Error("Speech configuration is not available.");
  }
  if (typeof question !== "string" || !question.trim() || [...question.trim()].length > MAX_QUESTION ||
      /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/u.test(question) ||
      !Object.hasOwn(VOICES, language)) throw new Error("Invalid speech question.");
  const {locale, name} = VOICES[language];
  const body = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${locale}"><voice name="${name}">${escapeXml(question.trim())}</voice></speak>`;
  const signal = AbortSignal.timeout(8000);
  try {
    const res = await fetchImpl(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method:"POST", redirect:"error", signal,
      headers:{
        "Ocp-Apim-Subscription-Key":apiKey, "Content-Type":"application/ssml+xml",
        "X-Microsoft-OutputFormat":"audio-24khz-48kbitrate-mono-mp3",
        "User-Agent":"Asikon",
      }, body,
    });
    if (!res.ok) {
      await res.body?.cancel();
      throw new Error(res.status === 429 ? "Speech quota reached." : "Speech service refused the request.");
    }
    const type = res.headers.get("Content-Type")?.split(";")[0].toLowerCase();
    const length = Number(res.headers.get("Content-Length"));
    if (type !== "audio/mpeg" || !res.body || length > MAX_AUDIO_BYTES) {
      await res.body?.cancel();
      throw new Error("Speech service did not return valid MP3 audio.");
    }
    const reader = res.body.getReader();
    let total = 0;
    const chunks = [];
    try {
      for (;;) {
        const {value, done} = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > MAX_AUDIO_BYTES) {
          await reader.cancel();
          throw new Error("Speech audio exceeds the test size limit.");
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
    const audio = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) { audio.set(chunk,offset); offset+=chunk.byteLength; }
    const id3 = audio[0]===73 && audio[1]===68 && audio[2]===51;
    const mpeg = audio[0]===255 && (audio[1]&224)===224;
    if (total<12 || (!id3&&!mpeg)) throw new Error("Speech service did not return valid MP3 audio.");
    return audio;
  } catch(error) {
    if (signal.aborted) throw new Error("Speech service timed out.");
    if (error instanceof Error && /^(Speech service|Speech quota|Speech audio)/.test(error.message)) throw error;
    throw new Error("Speech service could not produce audio.");
  }
}
