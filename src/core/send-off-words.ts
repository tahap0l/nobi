// How somebody tells the mascot, in the seventeen languages, to put an agent to work, for send-off.ts: "ask codex to fix the
// login test in shop-web". The agents are called by their own names in all of them.
//
// Each is a pattern over the whole line, whatever its letters' size: "@" is the agent, "@>" the agent with the ending its name
// takes there, "…" what it is to do, and "(?:a|b)", "?", ".*" and "(?=…)" mean what they mean in any regular expression.

import type { Lang } from "../i18n/core";

export interface SendWords {
  /** The ending an agent's name takes as the one who is told. */
  to?: string;
  /** What may stand before it all. */
  please: string;
  /** This can mean nothing else. */
  tells: readonly string[];
  /** This may: it is one way to take the line. */
  maybe?: readonly string[];
  /** Before a project's name: "in the … project". */
  before?: string;
  /** What that kind of thing is called, behind or before its name. */
  noun?: string;
  /** Behind a project's name, where a language has it there. */
  after?: string;
}

const NOUN = "project|repo|repository|folder";

export const SEND_WORDS: Record<Lang, SendWords> = {
  en: {
    please: "please |can you |could you |would you ",
    tells: [
      "(?:ask|tell|get|send) @ (?:off )?to …", "(?:have|let|make) @ …", "(?:give|hand) @ (?:the (?:job|task) (?:of|to)|this(?: task| job)?:?) …",
      "@ (?:should|must|please) …", "@ (?:can|could|would) you …",
    ],
    maybe: ["…,? (?:with|using) @"],
    before: "(?:in|on|inside|for|at)(?: the| my)?", noun: NOUN,
  },
  tr: {
    to: "['’]?y?[ea]", please: "lütfen ",
    tells: [
      "@> (?:söyle|de ki|ilet)[:,]? …", "@> … (?:söyle|ilet|yolla|gönder)", "@> (?=.*(?:[dt][iıuü]r|[aeıioöuü][lr]?t)(?:[iıuü]r m[iıuü]s[iıuü]n)?$)…", "@ (?=.*s[iıuü]n$)…",
    ],
    maybe: ["@> (?!sor )(?!.* sor$)…"],
    after: "(?:['’]?[dt][ea](?:ki)?| için| (?:projesi|klasörü|reposu)n[dt]e(?:ki)?| (?:projesi|klasörü|reposu)nda(?:ki)?)",
  },
  de: {
    please: "bitte |kannst du |könntest du ",
    tells: [
      "(?:sag|sage|schreib|schreibe) @,? (?:(?:er|sie|es) (?:soll|möge) |dass (?:er|sie|es) )…", "(?:lass|lasse) @ …", "(?:bitte|beauftrage) @,? (?:damit,? )?…",
      "(?:gib|schick|schicke) @ (?:den auftrag|die aufgabe)[:,]? …", "@ (?:soll|sollte|muss|bitte) …",
    ],
    maybe: ["(?:sag|sage) @,? …", "… mit @"],
    before: "(?:in|im|für|bei|an)(?: der| dem| das| die)?", noun: "projekt|repo|repository|ordner",
  },
  es: {
    please: "por favor,? |puedes |podrías ",
    tells: [
      "(?:dile|pídele|pide|di|manda|mándale|encárgale|encarga|ordena) a @ (?:que |a )…", "(?:haz|deja) que @ …", "que @ …", "@ (?:debe|debería|tiene que|por favor,?) …",
    ],
    maybe: ["(?:dile|di|encarga|encárgale) a @:? …", "… con @"],
    before: "(?:en|para|dentro de)(?: el| la| mi)?", noun: "proyecto|repo|repositorio|carpeta",
  },
  fr: {
    please: "s['’]il te plaît,? |s['’]il vous plaît,? |peux-tu |pouvez-vous |tu peux ",
    tells: [
      "(?:demande|demandez|dis|dites|ordonne) à @ (?:de |d['’]|qu['’]il |que )…", "(?:fais|faites) … (?:par|à) @", "(?:laisse|laissez|que|il faut que) @ …",
      "@ (?:doit|devrait|s['’]il te plaît,?) …", "(?:confie|donne) à @ (?:la tâche de |la tâche d['’]|:)…",
    ],
    maybe: ["… avec @"],
    before: "(?:dans|sur|pour)(?: le| la| mon)?", noun: "projet|dépôt|repo|dossier",
  },
  it: {
    please: "per favore,? |puoi |potresti ",
    tells: [
      "(?:di|di['’]|dì|chiedi|ordina|dici) a @ (?:di |che |d['’])…", "(?:fai|fa['’]|lascia) che @ …", "(?:fai|fa['’]) … (?:a|da) @", "@ (?:deve|dovrebbe|per favore,?) …",
      "(?:affida|assegna|dai) a @ (?:il compito di |:)…",
    ],
    maybe: ["(?:fai|lascia) @ …", "… con @"],
    before: "(?:in|nel|nella|nell['’]|su|per|sul)(?: il| la| mio)?", noun: "progetto|repo|cartella",
  },
  nl: {
    please: "alsjeblieft,? |kun je |kan je |wil je ",
    tells: [
      "(?:vraag|zeg|vertel) (?:aan |tegen )?@,? (?:om |dat (?:hij|het|ze) )…", "laat @ …", "(?:geef|stuur) @ (?:de taak|de opdracht)[:,]? (?:om )?…", "@ (?:moet|graag) …",
    ],
    maybe: ["(?:zeg|vertel) (?:aan |tegen )?@,? …", "… met @"],
    before: "(?:in|op|voor)(?: het| de| mijn)?", noun: "project|repo|map",
  },
  pl: {
    to: "(?:['’]?\\p{L}{1,4})?", please: "proszę,? |możesz |czy możesz ",
    tells: [
      "(?:powiedz|każ|poproś|zleć|przekaż|napisz) (?:do )?@>,? (?:żeby |aby |by )…", "(?:każ|zleć) @> …", "niech @> …", "@> (?:ma|musi|powinien|powinna) …",
    ],
    maybe: ["(?:powiedz|poproś|napisz) (?:do )?@>,? (?:o )?…", "… z @>"],
    before: "(?:w|we|dla|na)", noun: "projekcie|projekt|projektu|repo|repozytorium|folderze",
  },
  "pt-BR": {
    please: "por favor,? |você pode |pode ",
    tells: [
      "(?:peça|peca|pede|diga|fala|fale|diz) (?:para o |pra o |pro |ao |à |para a |para |pra |a )@ (?:para |pra |que )?…", "(?:manda|mande|faz|faça|deixa|deixe) (?:o |a )?@ …", "(?:o |a )?@ (?:deve|precisa|tem que) …",
    ],
    maybe: ["… com (?:o |a )?@"],
    before: "(?:no|na|em|para|pro|pra|dentro de|dentro do)(?: o| a)?", noun: "projeto|repo|repositório|pasta",
  },
  ru: {
    to: "(?:['’]?\\p{L}{1,3})?", please: "пожалуйста,? |можешь ",
    tells: [
      "(?:попроси|скажи|вели|поручи|передай|напиши) @>,? чтобы (?:он |она )?…", "(?:попроси|поручи|вели) @> …", "пусть @> …", "дай @> (?:задание|задачу)[:,]? …", "@> (?:должен|должна) …",
    ],
    maybe: ["(?:скажи|передай|напиши) @>[:,]? …", "… с помощью @>"],
    before: "(?:в|во|на|для)", noun: "проекте|проекта|проект|репозитории|репо|папке",
  },
  uk: {
    to: "(?:['’]?\\p{L}{1,4})?", please: "будь ласка,? |можеш ",
    tells: [
      "(?:попроси|скажи|накажи|доручи|передай|напиши) @>,? щоб (?:він |вона )?…", "(?:попроси|доручи|накажи) @> …", "(?:нехай|хай) @> …", "дай @> (?:завдання|задачу)[:,]? …", "@> (?:має|повинен|повинна) …",
    ],
    maybe: ["(?:скажи|передай|напиши) @>[:,]? …", "… за допомогою @>"],
    before: "(?:в|у|на|для)", noun: "проєкті|проекті|проєкту|репозиторії|репо|теці",
  },
  id: {
    please: "tolong |bisakah kamu |bisa ",
    tells: [
      "(?:minta|suruh|perintahkan) @ (?:untuk |agar |supaya )?…", "(?:bilang|katakan|beri tahu) (?:ke |kepada |pada )?@ (?:untuk |agar |supaya )…", "(?:biar|biarkan) @ …", "@ (?:harus|tolong) …",
    ],
    maybe: ["(?:bilang|katakan) (?:ke |kepada |pada )?@:? …", "… (?:dengan|pakai) @"],
    before: "(?:di|pada|untuk|dalam)", noun: "proyek|repo|folder",
  },
  vi: {
    please: "làm ơn |hãy |bạn ",
    tells: ["(?:bảo|nhờ|yêu cầu|kêu|sai|giao cho) @ (?:hãy )?…", "(?:để|cho) @ …", "@ (?:hãy|phải) …", "nói với @ (?:hãy |rằng )…"],
    maybe: ["… bằng @"],
    before: "(?:trong|ở|tại|cho)", noun: "dự án|repo|thư mục",
  },
  ja: {
    to: "(?:さん)?", please: "",
    tells: ["@>に、?(?=.*(?:させて|やらせて|頼んで|頼む|お願い|もらって|ように|任せ))…", "@>に(?:頼んで|お願いして)、?…"],
    maybe: ["@>[にで]、?…"],
    after: "(?:の?(?:プロジェクト|リポジトリ|フォルダ))?(?:の中)?[でにの]、?",
  },
  ko: {
    please: "",
    tells: ["@(?:에게|한테|더러|보고) ?(?=.*(?:라고|하게|시켜|맡겨|달라고|부탁))…"],
    maybe: ["@(?:에게|한테|더러|보고|로) ?…"],
    after: "(?: ?(?:프로젝트|저장소|폴더))?(?:에서|에 있는|에|의)",
  },
  "zh-Hans": {
    please: "麻烦|帮我",
    tells: ["(?:让|叫|请|派|安排|告诉) ?@ ?(?:去|来|帮我)?…", "把…交给 ?@"],
    maybe: ["用 ?@ ?…"],
    before: "在", after: "(?: ?(?:项目|仓库|文件夹))?(?:里面|里的|中的|里|中|上)?",
  },
  "zh-Hant": {
    please: "麻煩|幫我",
    tells: ["(?:讓|叫|請|派|安排|告訴) ?@ ?(?:去|來|幫我)?…", "把…交給 ?@"],
    maybe: ["用 ?@ ?…"],
    before: "在", after: "(?: ?(?:專案|儲存庫|資料夾))?(?:裡面|裡的|中的|裡|中|上)?",
  },
};
