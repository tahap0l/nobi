// What people say of the one thing that today is for (one.ts), in the shape of `wish-words.ts`: "…" marks where it goes.
// `ask`: the whole line asks what that was. `done`: the whole line says that it is. A shape without a colon stands here
// only where nothing but a thing to do can follow it: "bugünün işi çok" says that there is a lot to do.

import type { Lang } from "../i18n/core";

export interface OneWords {
  give: string;
  ask: string;
  done: string;
}

export const ONE_WORDS: Record<Lang, OneWords> = {
  en: {
    give: "today: …|today's one thing: …|today's one thing is …|today's thing: …|today's thing is …|today's job: …|today's job is …|the one thing today: …|the one thing today is …|the one thing for today: …|the one thing for today is …|my one thing today: …|my one thing today is …|my one thing for today is …|one thing today: …|today's goal: …|today's goal is …|my goal today is …|my goal for today is …|today's focus: …|today's focus is …|the main thing today: …|the main thing today is …",
    ask: "what was i going to do today|what was i gonna do today|what was i supposed to do today|what was i meant to do today|what did i want to do today|what's my one thing|what's my one thing today|what is my one thing today|what was my one thing|what was my one thing today|what's the one thing today|what was the one thing today|what's today's thing|what was today's thing|what's today's one thing|what was today's one thing|what's today's goal|what was today's goal|what's my goal today|what was my goal today|what's today's focus|what was today's focus",
    done: "today's thing is done|today's one thing is done|my one thing is done|my one thing today is done|the one thing today is done|i did my one thing|i've done my one thing|i finished my one thing|i finished today's thing",
  },
  tr: {
    give: "bugün: …|bugünün işi: …|bugünün işi … olsun|bugünün işi …mek|bugünün işi …mak|bugünkü işim: …|bugünkü işim …mek|bugünkü işim …mak|bugünün tek işi …|bugünün en önemli işi …|bugünkü tek işim …|bugünkü en önemli işim …|bugün tek işim …|bugün en önemli işim …|bugün tek iş: …|bugünün hedefi: …|bugünün hedefi …mek|bugünün hedefi …mak|bugünkü hedefim: …|bugünkü hedefim …mek|bugünkü hedefim …mak",
    ask: "bugün ne yapacaktım|ne yapacaktım bugün|ben bugün ne yapacaktım|bugün ne yapacaktım ben|bugün ben ne yapacaktım|bugün ne yapmam gerekiyordu|bugün ne yapmam lazımdı|bugünün işi neydi|bugünün işi ne|bugünkü işim neydi|bugünkü işim ne|bugünün tek işi neydi|bugünün tek işi ne|bugünün en önemli işi neydi|bugünün en önemli işi ne|bugün tek işim neydi|bugün en önemli işim neydi|bugünün hedefi neydi|bugünün hedefi ne|bugünkü hedefim neydi|bugünkü hedefim ne",
    done: "bugünün işi bitti|bugünün işi tamam|bugünün işi tamamdır|bugünün işini bitirdim|bugünün işini hallettim|bugünün işini yaptım|bugünün tek işi bitti|bugünün en önemli işi bitti|bugünkü işim bitti|bugünkü işimi bitirdim|bugün tek işim bitti",
  },
  de: {
    give: "heute: …|das eine für heute: …|das eine für heute ist …|das wichtigste heute: …|das wichtigste heute ist …|das wichtigste für heute: …|das wichtigste für heute ist …|mein ziel heute: …|mein ziel heute ist …|mein ziel für heute ist …|ziel für heute: …|tagesziel: …|aufgabe des tages: …|meine aufgabe heute ist …|heute zählt nur …",
    ask: "was wollte ich heute machen|was wollte ich heute tun|was wollte ich heute noch machen|was wollte ich heute eigentlich machen|was hatte ich heute vor|was sollte ich heute machen|was war heute das wichtigste|was ist heute das wichtigste|was war das wichtigste für heute|was ist das wichtigste für heute|was ist mein ziel heute|was war mein ziel heute|was ist mein ziel für heute|was war mein ziel für heute|was war die aufgabe des tages|was ist die aufgabe des tages",
    done: "das wichtigste für heute ist erledigt|das wichtigste heute ist erledigt|das wichtigste für heute ist geschafft|die aufgabe des tages ist erledigt|tagesziel erreicht|tagesziel geschafft",
  },
  es: {
    give: "hoy: …|lo único de hoy: …|lo único de hoy es …|lo más importante de hoy: …|lo más importante de hoy es …|lo más importante hoy es …|mi objetivo de hoy: …|mi objetivo de hoy es …|mi objetivo hoy es …|objetivo de hoy: …|la tarea del día: …|la tarea del día es …|la tarea de hoy es …|mi tarea de hoy es …",
    ask: "qué iba a hacer hoy|qué quería hacer hoy|qué tenía que hacer hoy|qué es lo que iba a hacer hoy|cuál era mi objetivo de hoy|cuál es mi objetivo de hoy|qué era lo más importante de hoy|qué es lo más importante de hoy|cuál era la tarea de hoy|cuál era la tarea del día|cuál es la tarea del día",
    done: "lo más importante de hoy está hecho|ya hice lo más importante de hoy|la tarea del día está hecha|la tarea de hoy está hecha|objetivo de hoy cumplido",
  },
  fr: {
    give: "aujourd'hui: …|la seule chose aujourd'hui: …|la priorité du jour: …|la priorité du jour est …|la priorité du jour, c'est …|la priorité du jour c'est …|ma priorité aujourd'hui: …|ma priorité aujourd'hui, c'est …|ma priorité aujourd'hui c'est …|ma priorité aujourd'hui est …|l'essentiel aujourd'hui: …|l'essentiel aujourd'hui, c'est …|l'essentiel aujourd'hui c'est …|mon objectif du jour: …|mon objectif du jour est …|mon objectif du jour, c'est …|objectif du jour: …|la tâche du jour: …|la tâche du jour est …",
    ask: "qu'est-ce que je devais faire aujourd'hui|que devais-je faire aujourd'hui|je devais faire quoi aujourd'hui|qu'est-ce que je voulais faire aujourd'hui|je voulais faire quoi aujourd'hui|c'était quoi ma priorité aujourd'hui|c'est quoi ma priorité aujourd'hui|quelle était ma priorité aujourd'hui|quelle est ma priorité aujourd'hui|quelle était la priorité du jour|quelle est la priorité du jour|quel était mon objectif du jour|quel est mon objectif du jour|c'était quoi la tâche du jour",
    done: "la priorité du jour est faite|la tâche du jour est faite|j'ai fini la tâche du jour|objectif du jour atteint|mon objectif du jour est atteint",
  },
  it: {
    give: "oggi: …|la cosa di oggi: …|la cosa di oggi è …|la cosa più importante di oggi: …|la cosa più importante di oggi è …|la cosa più importante oggi è …|la priorità di oggi: …|la priorità di oggi è …|il mio obiettivo di oggi: …|il mio obiettivo di oggi è …|obiettivo di oggi: …|il compito di oggi: …|il compito di oggi è …",
    ask: "cosa dovevo fare oggi|che cosa dovevo fare oggi|che dovevo fare oggi|cosa volevo fare oggi|che cosa volevo fare oggi|qual era la priorità di oggi|qual è la priorità di oggi|qual era il mio obiettivo di oggi|qual è il mio obiettivo di oggi|qual era la cosa più importante di oggi|qual è la cosa più importante di oggi|qual era il compito di oggi",
    done: "la cosa di oggi è fatta|la priorità di oggi è fatta|il compito di oggi è fatto|ho finito il compito di oggi|obiettivo di oggi raggiunto",
  },
  "pt-BR": {
    give: "hoje: …|a única coisa de hoje: …|a única coisa de hoje é …|a prioridade de hoje: …|a prioridade de hoje é …|minha prioridade hoje é …|minha prioridade de hoje é …|o mais importante hoje é …|o mais importante de hoje é …|minha meta de hoje: …|minha meta de hoje é …|meta de hoje: …|a tarefa do dia: …|a tarefa do dia é …|minha tarefa de hoje é …",
    ask: "o que eu ia fazer hoje|o que é que eu ia fazer hoje|o que eu tinha que fazer hoje|o que eu queria fazer hoje|qual era a prioridade de hoje|qual é a prioridade de hoje|qual era minha meta de hoje|qual é minha meta de hoje|qual era a meta de hoje|qual era a tarefa do dia|qual é a tarefa do dia|o que era o mais importante de hoje",
    done: "a prioridade de hoje está feita|a tarefa do dia está feita|terminei a tarefa do dia|meta de hoje cumprida|meta de hoje batida",
  },
  nl: {
    give: "vandaag: …|het ene van vandaag: …|het belangrijkste vandaag: …|het belangrijkste vandaag is …|het belangrijkste van vandaag: …|het belangrijkste van vandaag is …|mijn doel vandaag: …|mijn doel vandaag is …|mijn doel voor vandaag is …|doel van vandaag: …|de taak van vandaag: …|de taak van vandaag is …",
    ask: "wat zou ik vandaag doen|wat ging ik vandaag doen|wat wilde ik vandaag doen|wat wou ik vandaag doen|wat moest ik vandaag doen|wat was het belangrijkste vandaag|wat is het belangrijkste vandaag|wat was het belangrijkste van vandaag|wat was mijn doel vandaag|wat is mijn doel vandaag|wat was mijn doel voor vandaag|wat was de taak van vandaag",
    done: "het belangrijkste van vandaag is klaar|het belangrijkste vandaag is klaar|het belangrijkste van vandaag is gedaan|de taak van vandaag is klaar|doel van vandaag gehaald",
  },
  pl: {
    give: "dziś: …|dzisiaj: …|zadanie na dziś: …|zadanie na dziś to …|zadanie na dzisiaj to …|zadanie dnia: …|zadanie dnia to …|najważniejsze na dziś: …|najważniejsze na dziś to …|najważniejsze dziś to …|mój cel na dziś: …|mój cel na dziś to …|cel na dziś: …|cel na dziś to …",
    ask: "co miałem dziś zrobić|co miałam dziś zrobić|co miałem dzisiaj zrobić|co miałam dzisiaj zrobić|co miałem zrobić dzisiaj|co miałam zrobić dzisiaj|co chciałem dziś zrobić|co chciałam dziś zrobić|jakie było zadanie na dziś|jakie jest zadanie na dziś|jaki był mój cel na dziś|jaki jest mój cel na dziś|co było najważniejsze na dziś|co jest dziś najważniejsze",
    done: "zadanie na dziś zrobione|zadanie dnia zrobione|najważniejsze na dziś zrobione|cel na dziś osiągnięty",
  },
  ru: {
    give: "сегодня: …|дело дня: …|главное на сегодня: …|главное сегодня: …|главное дело на сегодня: …|моя цель на сегодня: …|цель на сегодня: …|задача на сегодня: …|задача дня: …",
    ask: "что я собирался сегодня сделать|что я собиралась сегодня сделать|что я собирался делать сегодня|что я собиралась делать сегодня|что я хотел сегодня сделать|что я хотела сегодня сделать|что я должен был сегодня сделать|что я должна была сегодня сделать|что мне надо было сегодня сделать|что сегодня главное|что главное на сегодня|что было главным на сегодня|какая была задача на сегодня|какая задача на сегодня|какая была цель на сегодня|какая цель на сегодня",
    done: "главное на сегодня сделано|главное на сегодня готово|дело дня сделано|задача на сегодня сделана|задача дня сделана|цель на сегодня достигнута",
  },
  uk: {
    give: "сьогодні: …|справа дня: …|головне на сьогодні: …|головне сьогодні: …|головна справа на сьогодні: …|моя ціль на сьогодні: …|ціль на сьогодні: …|завдання на сьогодні: …|завдання дня: …",
    ask: "що я збирався сьогодні зробити|що я збиралася сьогодні зробити|що я збирався робити сьогодні|що я збиралася робити сьогодні|що я хотів сьогодні зробити|що я хотіла сьогодні зробити|що я мав сьогодні зробити|що я мала сьогодні зробити|що мені треба було сьогодні зробити|що сьогодні головне|що головне на сьогодні|що було головним на сьогодні|яке було завдання на сьогодні|яке завдання на сьогодні|яка була ціль на сьогодні|яка ціль на сьогодні",
    done: "головне на сьогодні зроблено|головне на сьогодні готове|справу дня зроблено|завдання на сьогодні виконано|завдання дня виконано|ціль на сьогодні досягнуто",
  },
  vi: {
    give: "hôm nay: …|việc chính hôm nay: …|việc chính hôm nay là …|việc quan trọng nhất hôm nay: …|việc quan trọng nhất hôm nay là …|việc của hôm nay: …|việc của hôm nay là …|mục tiêu hôm nay: …|mục tiêu hôm nay là …",
    ask: "hôm nay mình định làm gì|hôm nay mình định làm gì nhỉ|hôm nay tôi định làm gì|hôm nay tôi định làm gì nhỉ|hôm nay em định làm gì nhỉ|việc chính hôm nay là gì|việc quan trọng nhất hôm nay là gì|việc của hôm nay là gì|mục tiêu hôm nay là gì",
    done: "việc chính hôm nay xong rồi|xong việc chính hôm nay rồi|việc quan trọng nhất hôm nay xong rồi|việc của hôm nay xong rồi|mục tiêu hôm nay xong rồi",
  },
  id: {
    give: "hari ini: …|tugas utama hari ini: …|tugas utama hari ini adalah …|fokus hari ini: …|fokus hari ini adalah …|yang terpenting hari ini: …|yang terpenting hari ini adalah …|yang paling penting hari ini: …|yang paling penting hari ini adalah …|target hari ini: …|target hari ini adalah …|targetku hari ini: …|targetku hari ini adalah …",
    ask: "tadi aku mau ngapain hari ini|aku mau ngapain hari ini|aku mau ngapain ya hari ini|hari ini aku mau ngapain|hari ini aku mau ngapain ya|apa yang mau kulakukan hari ini|apa yang mau aku lakukan hari ini|apa tugas utama hari ini|apa fokus hari ini|apa target hari ini|apa targetku hari ini|apa yang terpenting hari ini|apa yang paling penting hari ini",
    done: "tugas utama hari ini selesai|tugas utama hari ini sudah selesai|yang terpenting hari ini sudah selesai|yang paling penting hari ini sudah selesai|target hari ini tercapai",
  },
  ja: {
    give: "今日:…|今日は:…|今日やること:…|今日一番大事なこと:…|今日いちばん大事なこと:…|今日一番大事なのは…|今日いちばん大事なのは…|今日の目標:…|今日の目標は…|今日の仕事:…|今日の仕事は…|今日のメイン:…|今日のメインは…",
    ask: "今日何するんだっけ|今日何をするんだっけ|今日は何をするんだっけ|今日何しようとしてたっけ|今日何する予定だったっけ|今日は何をする予定だったっけ|今日やることなんだっけ|今日やること何だっけ|今日の目標なんだっけ|今日の目標は何だっけ|今日の目標は何|今日の仕事は何だっけ|今日のメインは何だっけ|今日一番大事なことは何|今日一番大事なことは何だっけ|今日いちばん大事なことは何だっけ",
    done: "今日の目標達成|今日の目標は達成|今日の目標は達成した|今日の仕事終わった|今日の仕事は終わった|今日やること終わった|今日のメイン終わった|今日のメインは終わった",
  },
  ko: {
    give: "오늘: …|오늘의 할 일: …|오늘의 할 일은 …|오늘 할 일: …|오늘 할 일은 …|오늘 가장 중요한 일: …|오늘 가장 중요한 일은 …|오늘 제일 중요한 일: …|오늘 제일 중요한 일은 …|오늘의 목표: …|오늘의 목표는 …|오늘 목표: …|오늘 목표는 …",
    ask: "오늘 뭐 하려고 했지|오늘 뭐하려고 했지|오늘 뭐 하려고 했더라|오늘 뭐 하기로 했지|오늘 뭐하기로 했지|오늘 뭐 해야 했지|오늘 할 일이 뭐였지|오늘의 할 일이 뭐였지|오늘의 목표가 뭐였지|오늘 목표가 뭐였지|오늘 목표 뭐였지|오늘 가장 중요한 일이 뭐였지|오늘 제일 중요한 일이 뭐였지|오늘의 목표는 뭐야|오늘 목표는 뭐야",
    done: "오늘의 목표 달성|오늘 목표 달성|오늘 목표 달성했어|오늘의 할 일 끝났어|오늘 할 일 끝냈어|오늘 가장 중요한 일 끝냈어|오늘 제일 중요한 일 끝냈어",
  },
  "zh-Hans": {
    give: "今天:…|今天最重要的事:…|今天最重要的事是…|今天最重要的是…|今天的目标:…|今天的目标是…|今日目标:…|今天的任务:…|今天的任务是…|今天就一件事:…|今天只做一件事:…",
    ask: "今天要做什么来着|今天我要做什么来着|我今天要做什么来着|我今天要干什么来着|今天要干什么来着|我今天要干嘛来着|今天要干嘛来着|我今天本来要做什么|今天最重要的事是什么|今天最重要的是什么|今天的目标是什么|今天的任务是什么",
    done: "今天的目标完成了|今天的任务完成了|今天最重要的事做完了|今天最重要的事完成了",
  },
  "zh-Hant": {
    give: "今天:…|今天最重要的事:…|今天最重要的事是…|今天最重要的是…|今天的目標:…|今天的目標是…|今日目標:…|今天的任務:…|今天的任務是…|今天就一件事:…|今天只做一件事:…",
    ask: "今天要做什麼來著|今天我要做什麼來著|我今天要做什麼來著|我今天要幹嘛來著|今天要幹嘛來著|我今天本來要做什麼|今天本來要做什麼|今天最重要的事是什麼|今天最重要的是什麼|今天的目標是什麼|今天的任務是什麼",
    done: "今天的目標完成了|今天的任務完成了|今天最重要的事做完了|今天最重要的事完成了",
  },
};
