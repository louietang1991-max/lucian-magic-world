/* =========================================================================
 *  tools/gen-audio-eleven-yue.mjs — 批量升級全部 1,239 條粵語語音至
 *  E1 · ElevenLabs v4 · Sarah (model: eleven_v4, voice: EXAVITQu4vr4xnSDxMaL)
 *  保留全部普通話（man）同英語（en）音檔完全無損。
 *
 *  用法:
 *    node tools/gen-audio-eleven-yue.mjs [--conc=5] [--force]
 *
 *  特性:
 *    - 自動去重相同粵語文字（1,239 條 -> 1,063 段唯一文字）
 *    - 可斷點續跑（每 40 組原子寫入 manifest.json）
 *    - 安全守則：絕唔印出或寫出任何 API key
 * ========================================================================= */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const MANIFEST_PATH = path.join(ROOT, 'assets', 'audio', 'manifest.json');
const BASE = 'https://api.n1n.ai';
const MODEL = 'eleven_v4';
const VOICE_ID = 'EXAVITQu4vr4xnSDxMaL';
const VOICE_TAG = `${MODEL}:${VOICE_ID}:cantonese-tag-v2`;
const CACHE_VER = 'e2';

const FORCE = process.argv.includes('--force');
const CONC_ARG = (process.argv.find((a) => a.startsWith('--conc=')) || '').split('=')[1];
const CONC = Math.max(1, Math.min(12, Number(CONC_ARG || 5)));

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
if (!API_KEY) {
  console.error('[eleven-yue] ERROR: N1N_API_KEY not found in env or ~/.dsh/.credentials.yaml');
  process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const redact = (txt) => String(txt || '').replace(/sk-[a-zA-Z0-9_-]+/g, '***');

function cleanRelPath(f) {
  return String(f || '').split('?')[0];
}

function filePathFromEntry(entry) {
  return path.join(ROOT, cleanRelPath(entry.f));
}

function isValidMp3(buf) {
  return buf && buf.length >= 2000 && (
    buf[0] === 0xff ||
    (buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33)
  );
}

function flushManifestAtomic(manifest) {
  const tmp = MANIFEST_PATH + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(manifest));
  fs.renameSync(tmp, MANIFEST_PATH);
}

function formatCantoneseInput(text) {
  const t = String(text || '').trim();
  if (t.length <= 4) return `[Cantonese] 「${t}」`;
  return `[Cantonese] ${t}`;
}

async function synthEleven(text) {
  const backoffs = [1000, 2000, 4000, 8000];
  let lastErr = null;
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      const res = await fetch(`${BASE}/v1/audio/speech`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: MODEL,
          voice: VOICE_ID,
          input: formatCantoneseInput(text),
        }),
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
      if (!isValidMp3(buf)) {
        throw new Error(`Invalid MP3 bytes=${buf.length}`);
      }
      return buf;
    } catch (e) {
      lastErr = e;
      if (attempt < 5) {
        // Hard auth / billing errors: fail fast instead of burning retries
        if (/HTTP (401|402|403):/.test(e.message) && !/rate|limit/i.test(e.message)) {
          throw e;
        }
        await sleep(backoffs[attempt - 1]);
      }
    }
  }
  throw lastErr || new Error('unknown error');
}

async function synthCantoneseClean(text) {
  const t = String(text || '').trim();
  if (t.length > 4) {
    const buf = await synthEleven(t);
    return { buf, doubledFallback: false };
  }
  const maxSingleBytes = t.length <= 2 ? 25500 : t.length === 3 ? 27500 : 29500;
  let bestBuf = null;
  for (let i = 1; i <= 4; i++) {
    const buf = await synthEleven(t);
    if (!bestBuf || buf.length < bestBuf.length) bestBuf = buf;
    if (buf.length <= maxSingleBytes) {
      return { buf, doubledFallback: false };
    }
  }
  return { buf: bestBuf, doubledFallback: true };
}

async function main() {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  const allEntries = Object.entries(manifest);
  const yueEntries = allEntries.filter(([, v]) => v && v.lang === 'yue');

  // Index any texts that already have a valid upgraded file (for zero-API-call copy on resume)
  const doneFileByText = new Map();
  let alreadyDone = 0;
  const pendingByText = new Map();

  for (const [key, entry] of yueEntries) {
    const abs = filePathFromEntry(entry);
    const text = String(entry.t || '').trim();
    if (!text) continue;
    const isUpgraded = !FORCE
      && entry.voice === VOICE_TAG
      && fs.existsSync(abs)
      && fs.statSync(abs).size >= 2000;
    if (isUpgraded) {
      alreadyDone++;
      if (!doneFileByText.has(text)) doneFileByText.set(text, abs);
      continue;
    }
    if (!pendingByText.has(text)) pendingByText.set(text, []);
    pendingByText.get(text).push(key);
  }

  // First pass: resolve any pending keys whose exact text is already upgraded elsewhere
  let copiedCount = 0;
  const apiGroups = [];
  for (const [text, keys] of pendingByText.entries()) {
    const existingAbs = doneFileByText.get(text);
    if (existingAbs && fs.existsSync(existingAbs)) {
      const buf = fs.readFileSync(existingAbs);
      if (isValidMp3(buf)) {
        for (const k of keys) {
          const entry = manifest[k];
          const dest = filePathFromEntry(entry);
          fs.writeFileSync(dest, buf);
          entry.f = `${cleanRelPath(entry.f)}?v=${CACHE_VER}`;
          entry.s = buf.length;
          entry.voice = VOICE_TAG;
          copiedCount++;
        }
        continue;
      }
    }
    apiGroups.push({ text, keys });
  }

  if (copiedCount > 0) flushManifestAtomic(manifest);

  console.log(
    `[eleven-yue] N1N_API_KEY loaded (hidden). total_yue=${yueEntries.length} ` +
    `already_done=${alreadyDone} copied=${copiedCount} pending_unique=${apiGroups.length} conc=${CONC}`
  );

  if (apiGroups.length === 0) {
    console.log('[eleven-yue] Nothing to synthesize — all Cantonese entries already upgraded!');
    return;
  }

  const t0 = Date.now();
  let idx = 0;
  let doneGroups = 0;
  let filesWritten = 0;
  let totalBytes = 0;
  let failGroups = 0;
  let doubledFallbackCount = 0;
  let sinceFlush = 0;
  const failures = [];
  let abortReason = null;

  async function worker() {
    while (idx < apiGroups.length && !abortReason) {
      const myIdx = idx++;
      const { text, keys } = apiGroups[myIdx];
      try {
        const { buf, doubledFallback } = await synthCantoneseClean(text);
        if (doubledFallback) doubledFallbackCount++;
        for (const k of keys) {
          const entry = manifest[k];
          const dest = filePathFromEntry(entry);
          fs.writeFileSync(dest, buf);
          entry.f = `${cleanRelPath(entry.f)}?v=${CACHE_VER}`;
          entry.s = buf.length;
          entry.voice = VOICE_TAG;
          filesWritten++;
          totalBytes += buf.length;
        }
        doneGroups++;
        sinceFlush++;
        if (sinceFlush >= 40) {
          sinceFlush = 0;
          flushManifestAtomic(manifest);
        }
        if (doneGroups % 25 === 0 || doneGroups === apiGroups.length) {
          const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
          console.log(
            `[eleven-yue] done=${doneGroups}/${apiGroups.length} files=${filesWritten} ` +
            `fail=${failGroups} elapsed=${elapsed}s`
          );
        }
      } catch (e) {
        failGroups++;
        const msg = `${keys[0]} ("${text.slice(0, 18)}"): ${e.message}`;
        failures.push(msg);
        console.warn(`[fail] ${msg}`);
        if (/HTTP (401|402|403):/.test(e.message) && !/rate|limit/i.test(e.message)) {
          abortReason = e.message;
        }
      }
    }
  }

  await Promise.all(Array.from({ length: CONC }, worker));
  flushManifestAtomic(manifest);

  const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(
    `[eleven-yue] FINISHED ok_groups=${doneGroups}/${apiGroups.length} files_written=${filesWritten} ` +
    `bytes_mb=${(totalBytes / 1048576).toFixed(2)} fail_groups=${failGroups} ` +
    `doubled_fallback=${doubledFallbackCount} elapsed=${elapsed}s`
  );

  if (failures.length > 0) {
    console.log('--- failures (first 20) ---');
    failures.slice(0, 20).forEach((f) => console.log(f));
    process.exit(2);
  }
}

main();
