/* =========================================================================
 *  tools/gen-voice-audition-r2.mjs — Round 2 純正香港廣東話配音試聽樣本
 *  使用 Google Gemini 3.8 / 3.1 Flash TTS ＋ ElevenLabs v4 / v3（經 n1n API）
 *  針對性解決 Round 1 MiniMax Speech 2.8 HD 略帶普通話口音嘅問題。
 *  安全守則：絕唔印出或寫出任何 API key。
 * ========================================================================= */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'assets', 'audio', 'audition');
fs.mkdirSync(OUT, { recursive: true });

/* ---------- 靜默讀取 N1N_API_KEY（絕不 print） ---------- */
function readN1nKey() {
  if (process.env.N1N_API_KEY) return process.env.N1N_API_KEY.trim();
  const credPath = path.join(os.homedir(), '.dsh', '.credentials.yaml');
  if (!fs.existsSync(credPath)) return '';
  const txt = fs.readFileSync(credPath, 'utf8');
  const m = txt.match(/^\s*N1N_API_KEY\s*:\s*(.+)\s*$/m)
    || txt.match(/^\s*n1n\s*:\s*[\r\n]+\s*(?:apiKey|key|token)\s*:\s*(.+)\s*$/mi);
  if (!m) return '';
  return m[1].trim().replace(/^["']|["']$/g, '');
}

const API_KEY = readN1nKey();
const BASE = 'https://api.n1n.ai';

const LINES = [
  { id: 'A', label: '開場歡迎', text: '哈囉！我係魔法學院嘅小精靈，一齊去搵奇獸朋友啦！', minSec: 1.5, maxSec: 11.0 },
  { id: 'B', label: '讚賞慶祝', text: '嘩！好叻呀！佢好鍾意食呢個呀，一齊拍手慶祝啦！', minSec: 1.5, maxSec: 11.0 },
  { id: 'C', label: '動物知識', text: '海龜游水好叻，但係喺沙灘行路就慢吞吞㗎！', minSec: 1.5, maxSec: 11.0 },
  { id: 'D', label: '單字朗讀', text: '大熊貓', minSec: 0.4, maxSec: 3.5 },
];

const GEMINI_VOICES = [
  // Gemini 3.8 Flash TTS
  {
    key: 'g38_aoede',
    model: 'gemini-3.8-flash-tts',
    voiceName: 'Aoede',
    fallbackVoice: 'Despina',
    title: '溫柔魔法姐姐',
    persona: 'warm, gentle Hong Kong kindergarten teacher telling a magical storybook to a 3.5-year-old child',
  },
  {
    key: 'g38_leda',
    model: 'gemini-3.8-flash-tts',
    voiceName: 'Leda',
    fallbackVoice: 'Vindemiatrix',
    title: '活潑小精靈',
    persona: 'bright, playful, cheerful fairy companion talking to a 3.5-year-old child',
  },
  {
    key: 'g38_kore',
    model: 'gemini-3.8-flash-tts',
    voiceName: 'Kore',
    fallbackVoice: 'Vindemiatrix',
    title: '親切故事姐姐',
    persona: 'kind, clear, soothing Cantonese storyteller with natural Hong Kong cadence',
  },
  {
    key: 'g38_puck',
    model: 'gemini-3.8-flash-tts',
    voiceName: 'Puck',
    fallbackVoice: 'Fenrir',
    title: '鬼馬冒險哥哥',
    persona: 'lively, expressive, friendly cartoon big-brother adventurer talking to a 3.5-year-old child',
  },
  // Gemini 3.1 Flash TTS
  {
    key: 'g31_aoede',
    model: 'gemini-3.1-flash-tts-preview',
    voiceName: 'Aoede',
    fallbackVoice: 'Despina',
    title: '溫柔姐姐 3.1',
    persona: 'warm, gentle Hong Kong kindergarten teacher telling a magical storybook to a 3.5-year-old child',
  },
  {
    key: 'g31_zephyr',
    model: 'gemini-3.1-flash-tts-preview',
    voiceName: 'Zephyr',
    fallbackVoice: 'Leda',
    title: '輕快精靈 3.1',
    persona: 'light, bubbly, friendly fairy narrator talking to a 3.5-year-old child',
  },
];

const ELEVEN_VOICES = [
  { key: 'el4_sarah', model: 'eleven_v4', voiceId: 'EXAVITQu4vr4xnSDxMaL', title: 'ElevenLabs v4 · Sarah' },
  { key: 'el4_lily',  model: 'eleven_v4', voiceId: 'pFZP5JQG7iQjIQuC4Bku', title: 'ElevenLabs v4 · Lily' },
  { key: 'el3_sarah', model: 'eleven_v3', voiceId: 'EXAVITQu4vr4xnSDxMaL', title: 'ElevenLabs v3 · Sarah' },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function redact(txt) {
  return String(txt || '').replace(/sk-[a-zA-Z0-9_-]+/g, '***');
}

function ensureWavBuffer(buf, mimeType) {
  if (buf.length >= 44 && buf.slice(0, 4).toString('ascii') === 'RIFF') {
    return buf;
  }
  const mRate = String(mimeType || '').match(/rate=(\d+)/i);
  const mCh = String(mimeType || '').match(/channels=(\d+)/i);
  const sampleRate = mRate ? Number(mRate[1]) : 24000;
  const channels = mCh ? Number(mCh[1]) : 1;
  const bitsPerSample = 16;
  const byteRate = sampleRate * channels * (bitsPerSample / 8);
  const blockAlign = channels * (bitsPerSample / 8);
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + buf.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(buf.length, 40);
  return Buffer.concat([header, buf]);
}

function getWavDuration(buf) {
  if (!buf || buf.length < 44 || buf.slice(0, 4).toString('ascii') !== 'RIFF') return 0;
  const channels = buf.readUInt16LE(22) || 1;
  const sampleRate = buf.readUInt32LE(24) || 24000;
  const bitsPerSample = buf.readUInt16LE(34) || 16;
  // Walk subchunks to find 'data' chunk accurately
  let off = 12;
  while (off + 8 <= buf.length) {
    const id = buf.slice(off, off + 4).toString('ascii');
    const size = buf.readUInt32LE(off + 4);
    if (id === 'data') {
      return size / (sampleRate * channels * (bitsPerSample / 8));
    }
    off += 8 + size + (size % 2);
  }
  return (buf.length - 44) / (sampleRate * channels * (bitsPerSample / 8));
}

function isValidMp3(buf) {
  return buf && buf.length > 1500 && (
    buf[0] === 0xff ||
    (buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33)
  );
}

async function callGemini(model, voiceName, persona, line) {
  const prompt =
    `Speak ONLY the exact Cantonese line after the colon, with zero extra words or commentary. ` +
    `Use 100% authentic native Hong Kong Cantonese pronunciation and intonation (純正地道香港廣東話口音，絕無普通話腔調), ${persona}:\n${line.text}`;

  const res = await fetch(`${BASE}/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } },
      },
    }),
    signal: AbortSignal.timeout(40000),
  });
  if (!res.ok) {
    const errTxt = redact((await res.text()).slice(0, 260));
    throw new Error(`HTTP ${res.status}: ${errTxt}`);
  }
  const json = await res.json();
  const part = json?.candidates?.[0]?.content?.parts?.find((p) => p?.inlineData?.data);
  if (!part) {
    throw new Error(`Missing inlineData audio: ${redact(JSON.stringify(json).slice(0, 220))}`);
  }
  const raw = Buffer.from(part.inlineData.data, 'base64');
  const wav = ensureWavBuffer(raw, part.inlineData.mimeType);
  const dur = getWavDuration(wav);
  return { wav, dur, mimeType: part.inlineData.mimeType };
}

async function callEleven(model, voiceId, text) {
  const res = await fetch(`${BASE}/v1/audio/speech`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ model, voice: voiceId, input: text }),
    signal: AbortSignal.timeout(35000),
  });
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  if (!res.ok) {
    const errTxt = redact((await res.text()).slice(0, 260));
    throw new Error(`HTTP ${res.status}: ${errTxt}`);
  }
  if (!ct.includes('audio') && !ct.includes('octet-stream')) {
    throw new Error(`Unexpected content-type: ${ct}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  if (!isValidMp3(buf)) throw new Error(`Invalid mp3 bytes=${buf.length}`);
  return buf;
}

async function generateGeminiLine(v, l) {
  const outFile = path.join(OUT, `${v.key}_${l.id}.wav`);
  let usedVoice = v.voiceName;
  let lastErr = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const { wav, dur, mimeType } = await callGemini(v.model, usedVoice, v.persona, l);
      if (dur < l.minSec || dur > l.maxSec) {
        throw new Error(`Duration out of range: ${dur.toFixed(2)}s (expected ${l.minSec}-${l.maxSec}s)`);
      }
      fs.writeFileSync(outFile, wav);
      return { ok: true, id: l.id, file: path.basename(outFile), bytes: wav.length, durationSec: Number(dur.toFixed(2)), mimeType, usedVoice };
    } catch (e) {
      lastErr = e;
      console.warn(`[gemini] retry ${attempt}/3 ${v.key}_${l.id} (${usedVoice}): ${e.message}`);
      if (v.fallbackVoice && usedVoice !== v.fallbackVoice && /voice|not found|invalid/i.test(e.message)) {
        usedVoice = v.fallbackVoice;
      }
      if (attempt < 3) await sleep(1500);
    }
  }
  return { ok: false, id: l.id, error: lastErr?.message || 'unknown' };
}

async function generateElevenLine(v, l) {
  const outFile = path.join(OUT, `${v.key}_${l.id}.mp3`);
  let lastErr = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const buf = await callEleven(v.model, v.voiceId, l.text);
      fs.writeFileSync(outFile, buf);
      return { ok: true, id: l.id, file: path.basename(outFile), bytes: buf.length };
    } catch (e) {
      lastErr = e;
      console.warn(`[eleven] retry ${attempt}/3 ${v.key}_${l.id}: ${e.message}`);
      if (attempt < 3) await sleep(1500);
    }
  }
  return { ok: false, id: l.id, error: lastErr?.message || 'unknown' };
}

async function main() {
  if (!API_KEY) {
    console.error('[audition-r2] ERROR: N1N_API_KEY not found in env or ~/.dsh/.credentials.yaml');
    process.exit(1);
  }
  console.log('[audition-r2] N1N_API_KEY loaded (hidden). Generating Round 2 samples...');

  const manifest = {
    generatedAt: new Date().toISOString(),
    lines: LINES.map(({ id, label, text }) => ({ id, label, text })),
    gemini: [],
    eleven: [],
  };

  let failures = 0;

  for (const v of GEMINI_VOICES) {
    const entry = { key: v.key, model: v.model, requestedVoice: v.voiceName, title: v.title, ext: 'wav', samples: [] };
    for (const l of LINES) {
      const r = await generateGeminiLine(v, l);
      entry.samples.push(r);
      if (r.ok) {
        console.log(`[gemini] ${r.file} OK (${r.bytes}B, ${r.durationSec}s, voice=${r.usedVoice})`);
      } else {
        failures++;
        console.error(`[gemini] FAIL ${v.key}_${l.id}: ${r.error}`);
      }
    }
    entry.ok = entry.samples.every((s) => s.ok);
    manifest.gemini.push(entry);
  }

  for (const v of ELEVEN_VOICES) {
    const entry = { key: v.key, model: v.model, voiceId: v.voiceId, title: v.title, ext: 'mp3', samples: [] };
    for (const l of LINES) {
      const r = await generateElevenLine(v, l);
      entry.samples.push(r);
      if (r.ok) {
        console.log(`[eleven] ${r.file} OK (${r.bytes}B)`);
      } else {
        failures++;
        console.error(`[eleven] FAIL ${v.key}_${l.id}: ${r.error}`);
      }
    }
    entry.ok = entry.samples.every((s) => s.ok);
    manifest.eleven.push(entry);
  }

  fs.writeFileSync(path.join(OUT, 'audition-r2-manifest.json'), JSON.stringify(manifest, null, 2));
  const totalExpected = (GEMINI_VOICES.length + ELEVEN_VOICES.length) * LINES.length;
  console.log(`[audition-r2] DONE. ok=${totalExpected - failures}/${totalExpected}, failures=${failures}`);
  if (failures > 0) process.exit(2);
}

main();
