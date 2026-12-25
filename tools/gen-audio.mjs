/* =========================================================================
 *  gen-audio.mjs — 用 Microsoft Edge（Azure Neural）語音合成所有語音檔
 *  - 粵語：zh-HK-HiuMaanNeural（自然女聲）
 *  - 普通話：zh-CN-XiaoxiaoNeural
 *  - 英語：en-US-JennyNeural
 *  用法: node tools/gen-audio.mjs [--force] [--only=v,p,a,f] [--conc=3]
 *  輸出: assets/audio/*.mp3 + manifest.json
 * ========================================================================= */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { EdgeTTS } from '@andresaya/edge-tts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'assets', 'audio');
const FORCE = process.argv.includes('--force');
const ONLY_ARG = (process.argv.find((a) => a.startsWith('--only=')) || '').split('=')[1];
const ONLY = ONLY_ARG ? new Set(ONLY_ARG.split(',')) : null;
const CONC_ARG = (process.argv.find((a) => a.startsWith('--conc=')) || '').split('=')[1];
const CONC = Number(CONC_ARG || 3);
const FORCE_KEYS_ARG = (process.argv.find((a) => a.startsWith('--force-keys=')) || '').split('=')[1];
const FORCE_KEYS = FORCE_KEYS_ARG ? new Set(FORCE_KEYS_ARG.split(',')) : new Set();

fs.mkdirSync(OUT, { recursive: true });

/* ---------- 載入資料檔 ---------- */
const ctx = { window: {}, console };
vm.createContext(ctx);
for (const f of [...["assets/js/data-animals.js","assets/js/animals-beach.js","assets/js/animals-sea.js","assets/js/animals-underwater.js","assets/js/animals-river.js","assets/js/animals-forest.js","assets/js/animals-grass.js","assets/js/animals-desert.js","assets/js/animals-snow.js","assets/js/animals-dino.js","assets/js/animals-farm.js","assets/js/animals-facts-man.js"], 'assets/js/data-vocab.js', 'assets/js/data-diet.js']) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
}
const ANIMALS = ctx.window.ANIMAL_DATA;
const FACTS_MAN = ctx.window.ANIMAL_FACTS_MAN || {};
const DIET = ctx.window.DietData || {};
const VOCAB = ctx.window.VOCAB;
const ANIMAL_TOPIC = ctx.window.buildAnimalTopic();
const ALL_TOPICS = { ...VOCAB, zoo: ANIMAL_TOPIC };

/* ---------- 粵語句子 ---------- */
const PHRASES = {
  'hi': '哈囉！我係魔法精靈，一齊玩啦！',
  'tap-start': '撳個掣開始啦！',
  'game-a-title': '聽聲音，揀圖案！',
  'game-b-title': '睇圖案，揀字詞！',
  'game-c-title': '睇字詞，揀圖案！',
  'game-d-title': '聽粵語，揀字詞！',
  'listen': '聽下係咩字？',
  'listen-replay': '再聽一次！',
  'choose': '揀一個啦！',
  'good': '好叻呀！',
  'great': '嘩！好犀利呀！',
  'try-again': '唔緊要，再試一次啦！',
  'wrong-gentle': '呢個唔係喎，再試一次啦。',
  'all-done': '好叻呀！你完成咗啦！',
  'you-got': '你攞到魔法生果呀！',
  'well-done': '做得好！',
  'back': '返去啦。',
  'lets-go': '我哋出發啦！',
  'fruits-earned': '你贏到魔法生果啦！',
  'play-again': '再玩一次！',
  'meet-animals': '一齊去搵動物啦！',
  'find-shadow': '你見到動物嘅影子未呀？',
  'wipe-sand': '用手指撥開啲沙，睇下係邊個？',
  'found-animal': '你搵到動物啦！',
  'feed-it': '餵佢食魔法生果啦！',
  'throw-fruit': '用手指將魔法生果掟入圈圈裡面！',
  'throw-more': '再掟多一個！',
  'nice-throw': '掟得好準呀！',
  'drum-time': '跟住個圈，一齊數拍子！',
  'ready-count': '準備，一，二，三，四！',
  'tap-now': '跟住拍子，撳個圈！',
  'good-beat': '拍得好準呀！',
  'animal-happy': '佢食得好開心呀！',
  'reveal': '係咩動物呢？',
  'now-you-know': '而家你識佢啦！',
  'new-animal': '新嘅動物朋友呀！',
  'rare-animal': '嘩！好稀有嘅動物呀！',
  'fact': '冷知識時間！',
  'done': '搞掂啦！',
  'next-place': '去下一個地方啦！',
  'visit-again': '再嚟呢度玩！',
  'no-more': '我哋下次再嚟啦！',
  'great-score': '好好分呀！',
  'close': '閂咗佢。',
  'settings-locked': '呢度係大人用嘅。',
  'peek-grass': '啲動物匿埋喺草同樹後面，等佢哋出嚟嗰陣撳佢啦！',
  'peek-water': '啲動物會喺水底浮上嚟，等佢浮上水面先撳佢啦！',
  'wait-peek': '等佢出嚟先撳啦！',
  'dig-hint': '用手指撥開啲沙，見到影子就撳佢！',
  'count-123': '準備⋯⋯一，二，三！',
  'start': '開始！',
  'listen-beat': '聽下個拍子先！',
  'ready-rhythm': '準備好未呀？想聽多一次就撳「聽節拍」，準備好就撳「開始」！',
  'hands': '跟住隻手，一齊拍！',
  'rest-beat': '呢拍休息，等下一拍啦！',
};

const EN_PHRASES = {
  'good': 'Great job!',
  'great': 'Wow, amazing!',
  'try-again': "It's okay, try again!",
  'listen': 'Listen!',
  'well-done': 'Well done!',
  'hi': 'Hello! Let\'s play!',
  'tap-start': 'Tap start to begin!',
  'game-a-title': 'Listen and pick the picture!',
  'game-b-title': 'Look and pick the word!',
  'game-c-title': 'Read and pick the picture!',
  'game-d-title': 'Listen and pick the word!',
  'listen-replay': 'Tap to listen again.',
  'choose': 'Choose one!',
  'wrong-gentle': 'Almost! Try once more.',
  'all-done': 'All done, well done!',
  'you-got': 'You got it!',
  'back': 'Let\'s go back.',
  'lets-go': 'Let\'s go!',
  'fruits-earned': 'You earned magic fruit!',
  'play-again': 'Play again!',
  'meet-animals': 'Let\'s meet the animals!',
  'find-shadow': 'Find the shadow!',
  'wipe-sand': 'Wipe the sand with your finger!',
  'found-animal': 'You found an animal!',
  'feed-it': 'Feed the animal!',
  'throw-fruit': 'Throw the magic fruit into the circle!',
  'throw-more': 'Throw one more!',
  'nice-throw': 'Nice throw!',
  'drum-time': 'Drum time!',
  'ready-count': 'Ready? Here we go!',
  'tap-now': 'Tap now!',
  'good-beat': 'Nice beat!',
  'animal-happy': 'The animal is happy!',
  'reveal': 'Here it is!',
  'now-you-know': 'Now you know!',
  'new-animal': 'A new animal!',
  'rare-animal': 'Wow, a rare animal!',
  'fact': 'Fun fact!',
  'done': 'Finished!',
  'next-place': 'Let\'s go to the next place!',
  'visit-again': 'Let\'s visit again!',
  'no-more': 'You found every animal here!',
  'great-score': 'Great score!',
  'close': 'Close',
  'settings-locked': 'For grown ups only.',
  'peek-grass': 'Shadows hide in the grass. Wait for them to peek out!',
  'peek-water': 'Shadows float up from the water. Tap when they surface!',
  'wait-peek': 'Wait for it to peek out!',
  'dig-hint': 'Wipe the sand and tap the shadow!',
  'count-123': 'Ready? One, two, three!',
  'start': 'Start!',
  'listen-beat': 'Listen to the beat first.',
  'ready-rhythm': 'Tap listen to hear the beat, or start when ready.',
  'hands': 'Follow the hands and clap along!',
  'rest-beat': 'This beat is a rest. Wait for the next one!',
};

const MAN_PHRASES = {
  'hi': '哈囉！我是魔法精靈，一起玩吧！',
  'tap-start': '點一下按鈕開始吧！',
  'game-a-title': '聽聲音，選圖片！',
  'game-b-title': '看圖片，選字詞！',
  'game-c-title': '看字詞，選圖片！',
  'game-d-title': '聽普通話，選字詞！',
  'listen': '聽聽是什麼字？',
  'listen-replay': '再聽一次！',
  'choose': '選一個吧！',
  'good': '好棒呀！',
  'great': '哇！太厲害了！',
  'try-again': '沒關係，再試一次吧！',
  'wrong-gentle': '這個不是喔，再試一次吧。',
  'all-done': '好棒呀！你完成啦！',
  'you-got': '你拿到魔法水果啦！',
  'well-done': '做得好！',
  'back': '回去啦。',
  'lets-go': '我們出發吧！',
  'fruits-earned': '你贏得魔法水果啦！',
  'play-again': '再玩一次！',
  'meet-animals': '一起去找小動物吧！',
  'find-shadow': '你看到小動物的影子了嗎？',
  'wipe-sand': '用手指撥開沙子，看看是誰？',
  'found-animal': '你找到小動物啦！',
  'feed-it': '餵牠吃魔法水果吧！',
  'throw-fruit': '用手指把魔法水果丟進圈圈裡面！',
  'throw-more': '再丟一個！',
  'nice-throw': '丟得好準呀！',
  'drum-time': '跟著圈圈，一起數拍子！',
  'ready-count': '準備，一、二、三、四！',
  'tap-now': '跟著拍子，點圈圈！',
  'good-beat': '拍得好準呀！',
  'animal-happy': '牠吃得好開心呀！',
  'reveal': '是什麼動物呢？',
  'now-you-know': '現在你認識牠啦！',
  'new-animal': '新的動物朋友呀！',
  'rare-animal': '哇！好稀有的動物呀！',
  'fact': '小知識時間！',
  'done': '完成啦！',
  'next-place': '去下一個地方吧！',
  'visit-again': '再來這裡玩！',
  'no-more': '我們下次再來吧！',
  'great-score': '好高分呀！',
  'close': '關閉。',
  'settings-locked': '這裡是大人用的。',
  'peek-grass': '小動物躲在草叢和樹後面，搖一搖看誰跳出來吧！',
  'peek-water': '拖動小手電筒照照海底，找出海洋朋友吧！',
  'wait-peek': '等牠出來再點吧！',
  'dig-hint': '用手指撥開沙子，看到小動物就點牠！',
  'count-123': '準備……一、二、三！',
  'start': '開始！',
  'listen-beat': '先聽聽節拍吧！',
  'ready-rhythm': '準備好了嗎？一起拍手慶祝吧！',
  'hands': '跟著節拍，一起拍手！',
  'rest-beat': '這一拍休息，等下一拍吧！',
};

/* ---------- 聲音設定 ---------- */
const VOICE = {
  yue: { voice: 'zh-HK-HiuMaanNeural', rate: '-8%', pitch: '+2Hz' },
  man: { voice: 'zh-CN-XiaoxiaoNeural', rate: '-10%', pitch: '+2Hz' },
  en: { voice: 'en-US-JennyNeural', rate: '-8%', pitch: '+2Hz' },
};

/* ---------- 建立工作清單 ---------- */
const jobs = [];
const add = (key, text, lang) => { if (text) jobs.push({ key, text: String(text), lang }); };

for (const [tid, topic] of Object.entries(ALL_TOPICS)) {
  topic.items.forEach((it, i) => {
    add(`v/${tid}/${i}/yue`, it.yue || it.zh, 'yue');
    add(`v/${tid}/${i}/man`, it.zh, 'man');
    add(`v/${tid}/${i}/en`, it.en, 'en');
  });
}
for (const a of ANIMALS) {
  add(`a/${a.id}/yue`, a.yue || a.zh, 'yue');
  add(`a/${a.id}/man`, a.zh, 'man');
  add(`a/${a.id}/en`, a.en, 'en');
}
for (const a of ANIMALS) {
  a.facts.forEach((f, i) => add(`f/${a.id}/${i}`, f, 'yue'));
  const mf = FACTS_MAN[a.id] || [];
  mf.forEach((f, i) => add(`f/${a.id}/${i}/man`, f, 'man'));
}
for (const [k, t] of Object.entries(PHRASES)) add(`p/zh-HK/${k}`, t, 'yue');
for (const [k, t] of Object.entries(MAN_PHRASES)) add(`p/zh-CN/${k}`, t, 'man');
for (const [k, t] of Object.entries(EN_PHRASES)) add(`p/en/${k}`, t, 'en');

// 28 foods (yue / man / en)
for (const food of Object.values(DIET.FOODS || {})) {
  add(`food/${food.id}/yue`, food.yue || food.zh, 'yue');
  add(`food/${food.id}/man`, food.zh || food.yue, 'man');
  add(`food/${food.id}/en`, food.en, 'en');
}
// 23 Mode F Measure Train full phrases (yue / man / en)
(DIET.MEASURE_TRAIN_PAIRS || []).forEach((pair, idx) => {
  const num = pair.num || '一';
  add(`train/${idx}/yue`, `${num}${pair.yueMw || pair.mw}${pair.noun}`, 'yue');
  add(`train/${idx}/man`, `${num}${pair.mw}${pair.manNoun || pair.noun}`, 'man');
  add(`train/${idx}/en`, pair.en, 'en');
});

if (ONLY) {
  const keep = jobs.filter((j) => ONLY.has(j.key.split('/')[0]));
  jobs.length = 0;
  jobs.push(...keep);
}

const fileOf = (key) => path.join(OUT, key.replace(/\//g, '_') + '.mp3');
const pending = jobs.filter((j) => {
  if (FORCE || FORCE_KEYS.has(j.key)) return true;
  const p = fileOf(j.key);
  if (fs.existsSync(p) && fs.statSync(p).size > 2000) return false;
  return true;
});

console.log(`[edge-tts] total=${jobs.length} pending=${pending.length} conc=${CONC}`);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tts = new EdgeTTS();

async function synthOne(job) {
  const cfg = VOICE[job.lang] || VOICE.yue;
  const res = await tts.generate(job.text, cfg.voice, {
    rate: cfg.rate,
    pitch: cfg.pitch,
    outputFormat: 'audio-24khz-48kbitrate-mono-mp3',
    timeout: 25000,
  });
  const buf = Buffer.isBuffer(res.audio) ? res.audio : Buffer.from(res.audio);
  if (buf.length < 800) throw new Error('too small ' + buf.length);
  if (!(buf[0] === 0xff || (buf[0] === 0x49 && buf[1] === 0x44))) throw new Error('not mp3');
  return buf;
}

let ok = 0, fail = 0, i = 0;
const failures = [];
async function worker() {
  while (i < pending.length) {
    const job = pending[i++];
    for (let attempt = 1; attempt <= 4; attempt++) {
      try {
        const buf = await synthOne(job);
        fs.writeFileSync(fileOf(job.key), buf);
        ok++;
        if (ok % 20 === 0) console.log(`[edge-tts] ${ok}/${pending.length} … ${job.key}`);
        break;
      } catch (e) {
        if (attempt === 4) { fail++; failures.push(job.key + ': ' + e.message); console.warn(`[fail] ${job.key}: ${e.message}`); }
        else await sleep(500 * attempt);
      }
    }
    await sleep(60);
  }
}
const t0 = Date.now();
await Promise.all(Array.from({ length: CONC }, worker));

/* ---------- manifest ---------- */
const manifest = {};
let totalBytes = 0;
// MERGE_MANIFEST：只係重做部分語音時，保留舊有嘅項目
const manifestPath = path.join(OUT, 'manifest.json');
if (ONLY && fs.existsSync(manifestPath)) {
  try {
    const old = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    for (const k of Object.keys(old)) manifest[k] = old[k];
  } catch (e) {}
}
for (const j of jobs) {
  const p = fileOf(j.key);
  if (!fs.existsSync(p)) continue;
  const size = fs.statSync(p).size;
  totalBytes += size;
  manifest[j.key] = { f: 'assets/audio/' + path.basename(p), t: j.text, lang: j.lang, s: size };
}
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest));
console.log(`[edge-tts] done ok=${ok} fail=${fail} manifest=${Object.keys(manifest).length} size=${(totalBytes / 1048576).toFixed(2)}MB in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
if (failures.length) { console.log('--- failures ---'); failures.slice(0, 20).forEach((f) => console.log(f)); }
