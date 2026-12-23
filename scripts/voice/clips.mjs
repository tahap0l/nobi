// Has this computer's own voices say what can be said to Nobi, for the check that
// it is understood (ears/src/lib.rs `it_hears_what_was_said`, voice-model.yml).
//
//   node scripts/voice/clips.mjs DIR      → DIR/*.wav and DIR/clips.json
//
// macOS has a voice for every one of Nobi's languages (`say`), Windows for the
// ones it was installed with (System.Speech); a language without a voice is left
// out, and said so. Other sentences come along that are no command.

import { execFile, execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";

const dir = resolve(process.argv[2] ?? "clips");
mkdirSync(dir, { recursive: true });
const phrases = JSON.parse(readFileSync(new URL("../../ears/phrases.json", import.meta.url), "utf8"));

/** Sentences of an ordinary day, none of them meant for Nobi. */
const OTHER = {
  en: ["The weather is lovely today", "I had pasta for lunch", "Call me when you get home"],
  tr: ["Bugün hava çok güzel", "Öğle yemeğinde makarna yedim", "Eve gidince beni ara"],
  de: ["Das Wetter ist heute schön", "Ruf mich an, wenn du zu Hause bist"],
  es: ["Hoy hace un tiempo estupendo", "Llámame cuando llegues a casa"],
  fr: ["Il fait très beau aujourd'hui", "Appelle-moi quand tu rentres"],
  ja: ["今日はとてもいい天気ですね", "家に着いたら電話してください"],
  "zh-Hans": ["今天天气真好", "到家以后给我打电话"],
  "zh-Hant": ["今天天氣真好", "到家以後打電話給我"],
};

/** Languages as the systems write them, and the voice to take where there are several. */
const LOCALES = { en: "en_US", "pt-BR": "pt_BR", "zh-Hans": "zh_CN", "zh-Hant": "zh_TW" };
const VOICES = { en: "Samantha" };

const run = promisify(execFile);

/** One speaker for each language that has one: a function that writes a sentence to a file. */
function speakers() {
  if (process.platform === "darwin") {
    const voices = execFileSync("say", ["-v", "?"], { encoding: "utf8" })
      .split("\n")
      .map((line) => line.match(/^(.+?)\s+([a-z]{2,3}_[A-Z0-9]{2,3})\s+#/))
      .filter(Boolean)
      .map(([, name, locale]) => ({ name, locale }));
    return Object.fromEntries(
      Object.keys(phrases).flatMap((lang) => {
        const mine = voices.filter((v) => v.locale.startsWith(LOCALES[lang] ?? `${lang}_`));
        // "Eddy (Japanese (Japan))" and its like are the old robots' voices; nobody sounds like that.
        const natural = mine.filter((v) => !v.name.includes("("));
        const voice = mine.find((v) => v.name === VOICES[lang]) ?? natural[0] ?? mine[0];
        if (!voice) return [];
        console.log(`${lang}: ${voice.name}`);
        const say = (text, file) =>
          run("say", ["-v", voice.name, "-o", file, "--file-format=WAVE", "--data-format=LEI16@16000", text]);
        return [[lang, say]];
      }),
    );
  }
  if (process.platform === "win32") {
    const command = (script) => ["powershell", ["-NoProfile", "-Command", script], { encoding: "utf8" }];
    const start = "Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer;";
    const voices = execFileSync(...command(`${start} $s.GetInstalledVoices() | % { $_.VoiceInfo.Culture.Name + '|' + $_.VoiceInfo.Name }`))
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => line.split("|"));
    const quoted = (text) => `'${text.replaceAll("'", "''")}'`;
    return Object.fromEntries(
      Object.keys(phrases).flatMap((lang) => {
        const voice = voices.find(([culture]) => culture.replace("-", "_").startsWith(LOCALES[lang] ?? `${lang}_`));
        if (!voice) return [];
        console.log(`${lang}: ${voice[1]}`);
        const say = (text, file) =>
          run(...command(
            `${start} $s.SelectVoice(${quoted(voice[1])});` +
              " $f = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(16000, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono);" +
              ` $s.SetOutputToWaveFile(${quoted(file)}, $f); $s.Speak(${quoted(text)}); $s.Dispose()`,
          ));
        return [[lang, say]];
      }),
    );
  }
  throw new Error("macOS and Windows have voices of their own; this system has none to count on");
}

const clips = [];
const work = [];
const all = speakers();
console.log(`no voice for: ${Object.keys(phrases).filter((lang) => !all[lang]).join(", ") || "none"}`);
for (const [lang, say] of Object.entries(all)) {
  const said = [
    ...Object.entries(phrases[lang]).flatMap(([command, list]) => list.slice(0, 2).map((phrase) => [phrase, command])),
    ...(OTHER[lang] ?? []).map((sentence) => [sentence, ""]),
  ];
  said.forEach(([text, command], i) => {
    const file = join(dir, `${lang}-${i}.wav`);
    work.push(() => say(text, file));
    clips.push([file, lang, command]);
  });
}
// A voice takes a few seconds to clear its throat: as many at once as there are cores.
const speak = async () => {
  while (work.length) await work.shift()();
};
await Promise.all(Array.from({ length: availableParallelism() }, speak));
writeFileSync(join(dir, "clips.json"), JSON.stringify(clips));
console.log(`${clips.length} clips`);
