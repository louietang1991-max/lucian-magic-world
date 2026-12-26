/* =========================================================================
 *  tools/gen-voice-audition.mjs — 產生 MiniMax Speech 2.8 HD (n1n) 粵語試聽樣本
 *  並同步產生 EdgeTTS 基準樣本，供家長喺 voice-audition.html 並排對比揀聲！
 *  安全守則：絕唔印出或寫出任何 API key。
 * ========================================================================= */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EdgeTTS } from '@andresaya/edge-tts';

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
  { id: 'A', label: '開場歡迎', text: '哈囉！我係魔法學院嘅小精靈，一齊去搵奇獸朋友啦！' },
  { id: 'B', label: '讚賞慶祝', text: '嘩！好叻呀！佢好鍾意食呢個呀，一齊拍手慶祝啦！' },
  { id: 'C', label: '動物知識', text: '海龜游水好叻，但係喺沙灘行路就慢吞吞㗎！' },
  { id: 'D', label: '單字朗讀', text: '大熊貓' },
];

const MINIMAX_VOICES = [
  { key: 'gentle_lady', voiceId: 'Cantonese_GentleLady', title: '溫柔姐姐', desc: 'MiniMax Speech 2.8 HD · 溫暖柔和，最適合陪讀' },
  { key: 'cute_girl',   voiceId: 'Cantonese_CuteGirl',   title: '精靈少女', desc: 'MiniMax Speech 2.8 HD · 活潑輕快，最有童趣' },
  { key: 'kind_woman',  voiceId: 'Cantonese_KindWoman',  title: '故事姨姨', desc: 'MiniMax Speech 2.8 HD · 親切穩重，聽好耐都唔攰' },
  { key: 'playful_man', voiceId: 'Cantonese_PlayfulMan', title: '鬼馬哥哥', desc: 'MiniMax Speech 2.8 HD · 生動搞怪，似卡通主角' },
  { key: 'host_m',      voiceId: 'Cantonese_ProfessionalHost（M）', altId: 'Cantonese_ProfessionalHost (M)', title: '學院院長', desc: 'MiniMax Speech 2.8 HD · 磁聲講故事感覺' },
];

const EDGE_VOICES = [
  { key: 'edge_hiaumaan', voice: 'zh-HK-HiuMaanNeural', rate: '-8%', pitch: '+2Hz', title: '曉曼（現時使用中）', desc: '免費 EdgeTTS · 遊戲現正採用嘅女聲（對比基準）' },
  { key: 'edge_wanlung',  voice: 'zh-HK-WanLungNeural', rate: '-6%', pitch: '+0Hz', title: '雲龍（免費男聲）', desc: '免費 EdgeTTS · 講故事男聲（對比基準）' },
];

function isValidAudio(buf) {
  return buf && buf.length > 1500 && (buf[0] === 0xff || (buf[0] === 0x49 && buf[1] === 0x44));
}

async function tryEndpoint(strategy, voiceId, text) {
  const headers = {
    'Authorization': `Bearer ${API_KEY}`,
    'Content-Type': 'application/json',
  };
  let url = '';
  let body = {};
  if (strategy === 'openai-plain') {
    url = `${BASE}/v1/audio/speech`;
    body = { model: 'speech-2.8-hd', input: text, voice: voiceId, response_format: 'mp3', speed: 0.95 };
  } else if (strategy === 'openai-prefixed') {
    url = `${BASE}/v1/audio/speech`;
    body = { model: 'minimax/speech-2.8-hd', input: text, voice: voiceId, response_format: 'mp3', speed: 0.95 };
  } else if (strategy === 't2a-minimax') {
    url = `${BASE}/minimax/v1/t2a_v2`;
    body = {
      model: 'speech-2.8-hd',
      text,
      voice_setting: { voice_id: voiceId, speed: 0.95, vol: 1, pitch: 0 },
      audio_setting: { format: 'mp3', sample_rate: 32000 },
      language_boost: 'Chinese,Yue',
    };
  } else if (strategy === 't2a-minimax-noboost') {
    url = `${BASE}/minimax/v1/t2a_v2`;
    body = {
      model: 'speech-2.8-hd',
      text,
      voice_setting: { voice_id: voiceId, speed: 0.95, vol: 1, pitch: 0 },
      audio_setting: { format: 'mp3', sample_rate: 32000 },
    };
  } else if (strategy === 't2a-v1') {
    url = `${BASE}/v1/t2a_v2`;
    body = {
      model: 'speech-2.8-hd',
      text,
      voice_setting: { voice_id: voiceId, speed: 0.95, vol: 1, pitch: 0 },
      audio_setting: { format: 'mp3', sample_rate: 32000 },
      language_boost: 'cantonese',
    };
  }

  const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) });
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  if (!res.ok) {
    const errTxt = (await res.text()).slice(0, 260).replace(/sk-[a-zA-Z0-9_-]+/g, '***');
    throw new Error(`HTTP ${res.status} (${strategy}): ${errTxt}`);
  }
  if (ct.includes('json')) {
    const json = await res.json();
    const hex = json?.data?.audio;
    if (typeof hex === 'string' && hex.length > 200) {
      return Buffer.from(hex, 'hex');
    }
    const audioUrl = json?.data?.audio_url || json?.audio_url;
    if (audioUrl) {
      const r2 = await fetch(audioUrl, { signal: AbortSignal.timeout(20000) });
      if (!r2.ok) throw new Error(`audio_url HTTP ${r2.status}`);
      return Buffer.from(await r2.arrayBuffer());
    }
    throw new Error(`JSON missing audio (${strategy}): ${JSON.stringify(json).slice(0, 220)}`);
  }
  return Buffer.from(await res.arrayBuffer());
}

async function main() {
  const results = { minimax: [], edge: [] };

  // 1. Probe working n1n endpoint first
  let workingStrategy = null;
  if (!API_KEY) {
    console.error('[audition] ERROR: N1N_API_KEY not found in env or ~/.dsh/.credentials.yaml');
  } else {
    console.log('[audition] N1N_API_KEY loaded (hidden). Probing speech-2.8-hd endpoint...');
    const strategies = ['t2a-minimax', 't2a-minimax-noboost'];
    for (const s of strategies) {
      try {
        const buf = await tryEndpoint(s, 'Cantonese_GentleLady', LINES[3].text);
        if (isValidAudio(buf)) {
          workingStrategy = s;
          console.log(`[audition] Working strategy detected: ${s} (${buf.length} bytes)`);
          fs.writeFileSync(path.join(OUT, 'gentle_lady_D.mp3'), buf);
          break;
        }
        console.warn(`[audition] Strategy ${s} returned invalid audio (${buf?.length || 0} bytes)`);
      } catch (e) {
        console.warn(`[audition] Strategy ${s} failed: ${e.message}`);
      }
    }
  }

  // 2. Generate MiniMax Cantonese samples
  if (workingStrategy) {
    for (const v of MINIMAX_VOICES) {
      let activeId = v.voiceId;
      let okCount = 0;
      for (const l of LINES) {
        const outFile = path.join(OUT, `${v.key}_${l.id}.mp3`);
        if (fs.existsSync(outFile) && fs.statSync(outFile).size > 1500) {
          okCount++;
          continue;
        }
        try {
          let buf;
          try {
            buf = await tryEndpoint(workingStrategy, activeId, l.text);
          } catch (e) {
            if (v.altId && activeId !== v.altId) {
              activeId = v.altId;
              buf = await tryEndpoint(workingStrategy, activeId, l.text);
            } else {
              throw e;
            }
          }
          if (!isValidAudio(buf)) throw new Error('invalid mp3 bytes ' + buf?.length);
          fs.writeFileSync(outFile, buf);
          console.log(`[minimax] ${v.key}_${l.id}.mp3 OK (${buf.length}B, voice=${activeId})`);
          okCount++;
        } catch (e) {
          console.warn(`[minimax] FAIL ${v.key}_${l.id}: ${e.message}`);
        }
      }
      if (okCount === LINES.length) {
        results.minimax.push({ ...v, usedVoiceId: activeId });
      }
    }
  } else {
    console.error('[audition] NO working n1n MiniMax strategy found!');
  }

  // 3. Generate EdgeTTS baseline samples for apples-to-apples comparison
  const tts = new EdgeTTS();
  for (const v of EDGE_VOICES) {
    for (const l of LINES) {
      const outFile = path.join(OUT, `${v.key}_${l.id}.mp3`);
      if (fs.existsSync(outFile) && fs.statSync(outFile).size > 1500) continue;
      try {
        const res = await tts.generate(l.text, v.voice, {
          rate: v.rate,
          pitch: v.pitch,
          outputFormat: 'audio-24khz-48kbitrate-mono-mp3',
          timeout: 25000,
        });
        const buf = Buffer.isBuffer(res.audio) ? res.audio : Buffer.from(res.audio);
        fs.writeFileSync(outFile, buf);
        console.log(`[edge] ${v.key}_${l.id}.mp3 OK (${buf.length}B)`);
      } catch (e) {
        console.warn(`[edge] FAIL ${v.key}_${l.id}: ${e.message}`);
      }
    }
    results.edge.push(v);
  }

  fs.writeFileSync(path.join(OUT, 'audition-manifest.json'), JSON.stringify({ strategy: workingStrategy, lines: LINES, minimax: results.minimax, edge: results.edge }, null, 2));
  console.log(`[audition] DONE. minimax=${results.minimax.length}/${MINIMAX_VOICES.length}, edge=${results.edge.length}/${EDGE_VOICES.length}`);
  if (!workingStrategy) process.exit(2);
}

main();
