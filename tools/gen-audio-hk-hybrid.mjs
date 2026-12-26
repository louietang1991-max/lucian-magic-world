/* =========================================================================
 *  tools/gen-audio-hk-hybrid.mjs — 方案 A：混合原生香港粵語配音架構
 *    - 540 條單字/動物/食物/量詞火車 (v/*, v/zoo/*, a/*, food/*, train/*)
 *      -> EdgeTTS 原生港聲 zh-HK-HiuGaaiNeural (曉佳)，100% 香港正音字典
 *    - 699 條對白/動物冷知識長句 (p/zh-HK/*, f/*)
 *      -> Google Gemini 3.1 Flash TTS (Aoede) 轉 64kbps 單聲道 MP3
 *    - 1,834 條普通話（man）同英語（en）音檔 100% 保留無損
 *
 *  用法:
 *    node tools/gen-audio-hk-hybrid.mjs [--conc-edge=4] [--conc-gemini=5] [--part=all|words|sentences] [--force]
 *
 *  安全守則：絕唔印出或寫出任何 API key
 * ========================================================================= */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EdgeTTS } from '@andresaya/edge-tts';
import * as lameMod from '@breezystack/lamejs';

const Mp3Encoder = lameMod.Mp3Encoder || lameMod.default?.Mp3Encoder;
if (!Mp3Encoder) {
  console.error('[hk-hybrid] ERROR: Could not resolve Mp3Encoder from @breezystack/lamejs');
  process.exit(1);
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const MANIFEST_PATH = path.join(ROOT, 'assets', 'audio', 'manifest.json');
const BASE = 'https://api.n1n.ai';
const GEMINI_MODEL = 'gemini-3.1-flash-tts-preview';
const GEMINI_VOICE = 'Aoede';
const EDGE_VOICE = 'zh-HK-HiuGaaiNeural';

const WORD_VOICE_TAG = `edge:${EDGE_VOICE}`;
const SENT_VOICE_TAG = `${GEMINI_MODEL}:${GEMINI_VOICE}`;
const CACHE_VER = 'h1';

const FORCE = process.argv.includes('--force');
const CONC_EDGE = Math.max(1, Math.min(8, Number((process.argv.find((a) => a.startsWith('--conc-edge=')) || '').split('=')[1] || 4)));
const CONC_GEMINI = Math.max(1, Math.min(10, Number((process.argv.find((a) => a.startsWith('--conc-gemini=')) || '').split('=')[1] || 5)));
const PART = (process.argv.find((a) => a.startsWith('--part=')) || '').split('=')[1] || 'all';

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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const redact = (txt) => String(txt || '').replace(/sk-[a-zA-Z0-9_-]+/g, '***');

function cleanRelPath(f) {
  return String(f || '').split('?')[0];
}

function filePathFromEntry(entry) {
  return path.join(ROOT, cleanRelPath(entry.f));
}

function isValidMp3(buf, minBytes = 1500) {
  return buf && buf.length >= minBytes && (
    buf[0] === 0xff ||
    (buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33)
  );
}

function flushManifestAtomic(manifest) {
  const tmp = MANIFEST_PATH + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(manifest));
  fs.renameSync(tmp, MANIFEST_PATH);
}

function isSentenceKey(k) {
  return k.startsWith('p/') || k.startsWith('f/');
}

/* ---------- PCM / WAV -> 64kbps Mono MP3 ---------- */
function pcmToMp3(rawBuf, mimeType) {
  let sampleRate = Number((String(mimeType || '').match(/rate=(\d+)/i) || [])[1] || 24000);
  let pcmBuf = rawBuf;

  // 若回傳帶 RIFF/WAVE header，解析真實 sampleRate 並剝離 header 搵 'data' chunk
  if (rawBuf.length >= 44 && rawBuf.slice(0, 4).toString('ascii') === 'RIFF') {
    sampleRate = rawBuf.readUInt32LE(24) || sampleRate;
    let off = 12;
    while (off + 8 <= rawBuf.length) {
      const id = rawBuf.slice(off, off + 4).toString('ascii');
      const sz = rawBuf.readUInt32LE(off + 4);
      if (id === 'data') {
        pcmBuf = rawBuf.subarray(off + 8, Math.min(rawBuf.length, off + 8 + sz));
        break;
      }
      off += 8 + sz + (sz % 2);
    }
  }

  // 確保 byteOffset 對齊 2 bytes，避免 Int16Array 拋 RangeError
  const aligned = (pcmBuf.byteOffset % 2 === 0 && pcmBuf.byteLength % 2 === 0)
    ? pcmBuf
    : Buffer.from(pcmBuf.subarray(0, pcmBuf.byteLength - (pcmBuf.byteLength % 2)));

  const samples = new Int16Array(aligned.buffer, aligned.byteOffset, aligned.byteLength / 2);
  const durationSec = samples.length / sampleRate;

  const encoder = new Mp3Encoder(1, sampleRate, 64);
  const chunks = [];
  const blockSize = 1152;
  for (let i = 0; i < samples.length; i += blockSize) {
    const slice = samples.subarray(i, i + blockSize);
    const enc = encoder.encodeBuffer(slice);
    if (enc && enc.length > 0) chunks.push(Buffer.from(enc));
  }
  const end = encoder.flush();
  if (end && end.length > 0) chunks.push(Buffer.from(end));

  const mp3Buf = Buffer.concat(chunks);
  if (!isValidMp3(mp3Buf, 1500)) {
    throw new Error(`Encoded MP3 invalid (${mp3Buf.length}B, dur=${durationSec.toFixed(2)}s)`);
  }
  return { mp3Buf, durationSec };
}

/* ---------- Part 1: EdgeTTS 原生港聲 曉佳 ---------- */
const tts = new EdgeTTS();
async function synthEdgeWord(text) {
  let lastErr = null;
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const res = await tts.generate(text, EDGE_VOICE, {
        rate: '-8%',
        pitch: '+2Hz',
        outputFormat: 'audio-24khz-48kbitrate-mono-mp3',
        timeout: 25000,
      });
      const buf = Buffer.isBuffer(res.audio) ? res.audio : Buffer.from(res.audio);
      if (!isValidMp3(buf, 1500)) throw new Error(`Invalid Edge MP3 bytes=${buf.length}`);
      return buf;
    } catch (e) {
      lastErr = e;
      if (attempt < 4) await sleep(600 * attempt);
    }
  }
  throw lastErr || new Error('edge tts failed');
}

/* ---------- Part 2: Gemini 3.1 Flash TTS (Aoede) ---------- */
async function synthGeminiSentence(text) {
  const minDur = 0.5;
  const maxDur = Math.max(8.5, text.length * 0.55 + 3.5);
  const backoffs = [1000, 2000, 4000, 8000];
  let lastErr = null;

  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      const res = await fetch(`${BASE}/v1beta/models/${GEMINI_MODEL}:generateContent`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: `Say warmly in authentic Hong Kong Cantonese: ${text}` }] }],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: GEMINI_VOICE } } },
          },
        }),
        signal: AbortSignal.timeout(35000),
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
      const { mp3Buf, durationSec } = pcmToMp3(raw, part.inlineData.mimeType);
      if (durationSec < minDur || durationSec > maxDur) {
        throw new Error(`Duration guard triggered: ${durationSec.toFixed(2)}s (expected ${minDur}-${maxDur.toFixed(1)}s)`);
      }
      return { mp3Buf, durationSec };
    } catch (e) {
      lastErr = e;
      if (attempt < 5) {
        if (/HTTP (401|402|403):/.test(e.message) && !/rate|limit/i.test(e.message)) {
          throw e;
        }
        await sleep(backoffs[attempt - 1]);
      }
    }
  }
  throw lastErr || new Error('gemini tts failed');
}

function buildGroups(manifest, entries, targetTag) {
  const doneFileByText = new Map();
  const pendingByText = new Map();
  let alreadyDone = 0;

  for (const [key, entry] of entries) {
    const abs = filePathFromEntry(entry);
    const text = String(entry.t || '').trim();
    if (!text) continue;
    const isDone = !FORCE
      && entry.voice === targetTag
      && fs.existsSync(abs)
      && fs.statSync(abs).size >= 1500;
    if (isDone) {
      alreadyDone++;
      if (!doneFileByText.has(text)) doneFileByText.set(text, abs);
      continue;
    }
    if (!pendingByText.has(text)) pendingByText.set(text, []);
    pendingByText.get(text).push(key);
  }

  let copied = 0;
  const apiGroups = [];
  for (const [text, keys] of pendingByText.entries()) {
    const existingAbs = doneFileByText.get(text);
    if (existingAbs && fs.existsSync(existingAbs)) {
      const buf = fs.readFileSync(existingAbs);
      if (isValidMp3(buf, 1500)) {
        for (const k of keys) {
          const entry = manifest[k];
          fs.writeFileSync(filePathFromEntry(entry), buf);
          entry.f = `${cleanRelPath(entry.f)}?v=${CACHE_VER}`;
          entry.s = buf.length;
          entry.voice = targetTag;
          copied++;
        }
        continue;
      }
    }
    apiGroups.push({ text, keys });
  }
  return { alreadyDone, copied, apiGroups };
}

async function runPool({ label, manifest, groups, targetTag, conc, synthFn, flushEvery = 35 }) {
  if (groups.length === 0) {
    console.log(`[${label}] Nothing pending.`);
    return { done: 0, files: 0, bytes: 0, fail: 0, failures: [] };
  }
  const t0 = Date.now();
  let idx = 0;
  let done = 0;
  let files = 0;
  let bytes = 0;
  let fail = 0;
  let sinceFlush = 0;
  let abortReason = null;
  const failures = [];

  async function worker() {
    while (idx < groups.length && !abortReason) {
      const { text, keys } = groups[idx++];
      try {
        const res = await synthFn(text);
        const buf = Buffer.isBuffer(res) ? res : res.mp3Buf;
        for (const k of keys) {
          const entry = manifest[k];
          fs.writeFileSync(filePathFromEntry(entry), buf);
          entry.f = `${cleanRelPath(entry.f)}?v=${CACHE_VER}`;
          entry.s = buf.length;
          entry.voice = targetTag;
          files++;
          bytes += buf.length;
        }
        done++;
        sinceFlush++;
        if (sinceFlush >= flushEvery) {
          sinceFlush = 0;
          flushManifestAtomic(manifest);
        }
        if (done % 25 === 0 || done === groups.length) {
          const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
          console.log(`[${label}] done=${done}/${groups.length} files=${files} fail=${fail} elapsed=${elapsed}s`);
        }
      } catch (e) {
        fail++;
        const msg = `${keys[0]} ("${text.slice(0, 18)}"): ${e.message}`;
        failures.push(msg);
        console.warn(`[${label} FAIL] ${msg}`);
        if (/HTTP (401|402|403):/.test(e.message) && !/rate|limit/i.test(e.message)) {
          abortReason = e.message;
        }
      }
    }
  }

  await Promise.all(Array.from({ length: conc }, worker));
  flushManifestAtomic(manifest);
  const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(`[${label}] FINISHED ok=${done}/${groups.length} files=${files} mb=${(bytes / 1048576).toFixed(2)} fail=${fail} elapsed=${elapsed}s`);
  return { done, files, bytes, fail, failures };
}

async function main() {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  const yueEntries = Object.entries(manifest).filter(([, v]) => v && v.lang === 'yue');
  const wordEntries = yueEntries.filter(([k]) => !isSentenceKey(k));
  const sentEntries = yueEntries.filter(([k]) => isSentenceKey(k));

  console.log(`[hk-hybrid] total_yue=${yueEntries.length} words=${wordEntries.length} sentences=${sentEntries.length} part=${PART}`);

  let totalFail = 0;
  const allFailures = [];

  if (PART === 'all' || PART === 'words') {
    const wg = buildGroups(manifest, wordEntries, WORD_VOICE_TAG);
    if (wg.copied > 0) flushManifestAtomic(manifest);
    console.log(`[words] already=${wg.alreadyDone} copied=${wg.copied} pending_unique=${wg.apiGroups.length} conc=${CONC_EDGE}`);
    const r = await runPool({
      label: 'words',
      manifest,
      groups: wg.apiGroups,
      targetTag: WORD_VOICE_TAG,
      conc: CONC_EDGE,
      synthFn: synthEdgeWord,
      flushEvery: 40,
    });
    totalFail += r.fail;
    allFailures.push(...r.failures);
  }

  if (PART === 'all' || PART === 'sentences') {
    if (!API_KEY) {
      console.error('[hk-hybrid] ERROR: N1N_API_KEY not found in env or ~/.dsh/.credentials.yaml');
      process.exit(1);
    }
    console.log('[sentences] N1N_API_KEY loaded (hidden).');
    const sg = buildGroups(manifest, sentEntries, SENT_VOICE_TAG);
    if (sg.copied > 0) flushManifestAtomic(manifest);
    console.log(`[sentences] already=${sg.alreadyDone} copied=${sg.copied} pending_unique=${sg.apiGroups.length} conc=${CONC_GEMINI}`);
    const r = await runPool({
      label: 'sentences',
      manifest,
      groups: sg.apiGroups,
      targetTag: SENT_VOICE_TAG,
      conc: CONC_GEMINI,
      synthFn: synthGeminiSentence,
      flushEvery: 35,
    });
    totalFail += r.fail;
    allFailures.push(...r.failures);
  }

  if (totalFail > 0) {
    console.log('--- failures (first 20) ---');
    allFailures.slice(0, 20).forEach((f) => console.log(f));
    process.exit(2);
  }
  console.log('[hk-hybrid] ALL DONE with 0 failures!');
}

main();
