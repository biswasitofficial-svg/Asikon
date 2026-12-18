// Local, explicitly invoked pilot. No user input or learner data is sent.
import { writeFile } from "node:fs/promises";
import { synthesizeQuestion } from "./student-app/src/server/question-speech.mjs";

try {
  const audio = await synthesizeQuestion({
    question:"আপনি আজ কী শিখেছেন?",
    language:"bn",
    region:process.env.ASIKON_AZURE_SPEECH_REGION,
    apiKey:process.env.ASIKON_AZURE_SPEECH_KEY,
  });
  await writeFile(process.argv[2] || "asikon-nabanita-preview.mp3",audio,{flag:"wx",mode:0o600});
  console.log("The fixed Bengali preview was generated. Listen before enabling any live integration.");
} catch(error) {
  console.error(error.message);
  process.exitCode=1;
}
