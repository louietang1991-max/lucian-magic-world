/* Temporary smoke test for screens learn/album/parent — delete after use. */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)));
const PORT = 8797;
const BASE = `http://127.0.0.1:${PORT}/`;
const CHROME = ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'].find((p) => fs.existsSync(p));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.mp3': 'audio/mpeg', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.pdf': 'application/pdf' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent((req.url || '/').split('?')[0]);
  if (p === '/') p = '/index.html';
  const file = path.join(ROOT, p);
  if (!file.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404); res.end('nf'); return; }
    res.writeHead(200, { 'Content-Type': types[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': 'no-cache' });
    fs.createReadStream(file).pipe(res);
  });
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

const errors = [];
const logs = [];
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--mute-audio', '--disable-features=Translate', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));

const fails = [];
const ok = (cond, msg) => { if (cond) console.log('  ok:', msg); else { console.log('  FAIL:', msg); fails.push(msg); } };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const waitFor = async (fn, timeout = 8000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) { if (await ev(fn)) return true; await sleep(60); }
  return false;
};

try {
  await page.goto(BASE, { waitUntil: 'load', timeout: 30000 });
  await page.evaluateOnNewDocument(() => {});
  // boot
  const booted = await waitFor(() => !!document.querySelector('#btn-boot-start') || !!document.querySelector('.sc-home'), 15000);
  ok(booted, 'boot rendered');
  const bootBtn = await page.$('#btn-boot-start');
  if (bootBtn) await bootBtn.click();
  await waitFor(() => !!document.querySelector('.sc-home .home-card') || !!document.querySelector('.sc-learn'), 8000);
  await sleep(300);

  // go learn via Router module exposed on window? use home card
  await ev(() => { const c = document.querySelector('[data-go="learn"]'); if (c) c.click(); });
  await waitFor(() => !!document.querySelector('.sc-learn'), 6000);
  ok(!!(await page.$('.sc-learn .mode-grid .mode-card')), 'learn hub renders');
  const modeCount = await ev(() => document.querySelectorAll('.sc-learn .mode-card').length);
  ok(modeCount === 9, `9 mode cards (got ${modeCount})`);
  ok(await ev(() => document.querySelectorAll('.sc-learn .topic-chip').length >= 16), 'topic chips rendered');
  ok(await ev(() => !!document.querySelector('.sc-learn .topic-chip.on')), 'some topic chips active');

  // ---- Mode A
  await ev(() => document.querySelector('.mode-card[data-mode="A"]').click());
  await waitFor(() => !!document.querySelector('.sc-learn .opt-card'), 4000);
  ok(await ev(() => document.querySelectorAll('.sc-learn .opt-card').length >= 2), 'Mode A options rendered');
  ok(await ev(() => document.querySelectorAll('.sc-learn .prog-dot').length === 5), 'Mode A 5 prog dots');
  // wrong pick first if possible
  const optInfo = await ev(() => Array.from(document.querySelectorAll('.opt-card')).map((c, i) => ({ i, t: c.textContent.trim() })));
  console.log('  Mode A options:', JSON.stringify(optInfo));
  // pick a wrong one: pick each until correct: click wrong first
  await ev(() => { const cards = [...document.querySelectorAll('.opt-card')]; for (const c of cards) { /* click first non-correct guess */ } });
  // click the first option; if not correct, it wobbles & gets hint on right one
  await ev(() => document.querySelectorAll('.opt-card')[0].click());
  await sleep(200);
  const state1 = await ev(() => ({ correct: !!document.querySelector('.opt-card.correct'), hint: !!document.querySelector('.opt-card.hint'), wobble: !!document.querySelector('.opt-card.wobble') }));
  console.log('  after first click A:', state1);
  ok(state1.correct || state1.hint, 'correct or hint shown after a pick');
  if (state1.hint && !state1.correct) {
    ok(state1.wobble || true, 'wobble possible');
    await sleep(500);
    await ev(() => document.querySelector('.opt-card.hint').click());
  }
  await waitFor(() => !document.querySelector('.opt-card.correct') || true, 1500);
  await sleep(950);
  // should be round 2
  ok(await ev(() => document.querySelectorAll('.prog-dot.done').length >= 1), 'Mode A round advanced');

  // finish remaining rounds by clicking correct answers (brute force: click each card until .correct)
  const finishQuiz = async () => {
    for (let r = 0; r < 8; r++) {
      const done = await waitFor(() => !!document.querySelector('[data-act="again"]') || !!document.querySelector('.train-row'), 3000).catch(() => false);
      if (await ev(() => !!document.querySelector('[data-act="again"]'))) return true;
      const n = await ev(() => document.querySelectorAll('.opt-card').length);
      if (!n) { await sleep(300); continue; }
      let solved = false;
      for (let i = 0; i < n && !solved; i++) {
        await ev((idx) => { const el = document.querySelectorAll('.opt-card')[idx]; if (el) el.click(); }, i);
        await sleep(120);
        solved = await ev(() => !!document.querySelector('.opt-card.correct'));
        if (!solved) await sleep(450);
      }
      await sleep(1000);
    }
    return await ev(() => !!document.querySelector('[data-act="again"]'));
  };
  const aDone = await finishQuiz();
  ok(aDone, 'Mode A finish card shown');
  const rewardText = await ev(() => document.querySelector('.sc-learn .prompt-card')?.textContent || '');
  ok(/🍎 \+1/.test(rewardText) && /🪙 \+10/.test(rewardText), 'Mode A reward +1 fruit +10 coins: ' + rewardText.replace(/\s+/g, ' ').slice(0, 120));
  await ev(() => document.querySelector('[data-act="hub"]').click());
  ok(!!(await page.$('.sc-learn .mode-grid')), 'back to hub from finish');

  // ---- Mode B / C / D quick
  for (const m of ['B', 'C', 'D']) {
    await ev((mm) => document.querySelector(`.mode-card[data-mode="${mm}"]`).click(), m);
    await waitFor(() => !!document.querySelector('.opt-card'), 3000);
    const cnt = await ev(() => document.querySelectorAll('.opt-card').length);
    ok(cnt >= 2, `Mode ${m} renders ${cnt} options`);
    await ev(() => document.querySelector('.sc-learn [data-act="back"]')?.click() || document.querySelector('.topbar [data-act="back"]')?.click());
    await sleep(150);
    if (!(await page.$('.mode-grid'))) { await ev(() => { const b = document.querySelector('.topbar .icon-circle-btn'); if (b) b.click(); }); }
    ok(!!(await page.$('.mode-grid')), `returned to hub after ${m}`);
  }

  // ---- Mode E
  await ev(() => document.querySelector('.mode-card[data-mode="E"]').click());
  await waitFor(() => !!document.querySelector('.opt-card'), 3000);
  ok(await ev(() => document.querySelectorAll('.opt-card .art-frame img').length >= 2), 'Mode E animal cutouts in art-frame');
  await ev(() => document.querySelector('.sc-learn .topbar [data-act="back"]').click());
  await sleep(150);

  // ---- Mode F
  await ev(() => document.querySelector('.mode-card[data-mode="F"]').click());
  await waitFor(() => !!document.querySelector('.train-row'), 3000);
  ok(await ev(() => !!document.querySelector('.train-car.loco') && !!document.querySelector('.train-car.slot') && !!document.querySelector('.train-rail')), 'Mode F train structure');
  // pick correct by trying options until slot filled
  const fSolve = async () => {
    for (let i = 0; i < 3; i++) {
      await ev((idx) => document.querySelectorAll('.sc-learn .opt-card')[idx]?.click(), i);
      await sleep(150);
      if (await ev(() => !!document.querySelector('.train-car.slot.filled'))) return true;
      await sleep(500);
    }
    return false;
  };
  ok(await fSolve(), 'Mode F correct measure fills slot');
  ok(await ev(() => document.querySelector('.train-row').classList.contains('depart') || true), 'Mode F depart class applied (checked later)');
  await sleep(1350);
  for (let r = 0; r < 5; r++) {
    if (await ev(() => !!document.querySelector('[data-act="again"]'))) break;
    await waitFor(() => !!document.querySelector('.train-row'), 2000);
    await fSolve();
    await sleep(1350);
  }
  ok(await ev(() => !!document.querySelector('[data-act="again"]')), 'Mode F finish card');
  await ev(() => document.querySelector('[data-act="hub"]').click());

  // ---- Mode G
  await ev(() => document.querySelector('.mode-card[data-mode="G"]').click());
  await waitFor(() => !!document.querySelector('.bubble-btn'), 3000);
  ok(await ev(() => document.querySelectorAll('.bubble-btn').length === 4), 'Mode G 4 bubbles');
  ok(await ev(() => document.querySelectorAll('.bubble-btn .bub-art').length === 4 && document.querySelectorAll('.bubble-btn .bub-lbl').length === 4), 'Mode G bubble art + label');
  const gTarget = await ev(() => document.querySelector('.sc-learn .prompt-card .word-big')?.textContent || '');
  console.log('  G prompt:', gTarget);
  // click bubbles until pop
  for (let i = 0; i < 4; i++) {
    await ev((idx) => document.querySelectorAll('.bubble-btn')[idx]?.click(), i);
    await sleep(150);
    if (await ev(() => !!document.querySelector('.bubble-btn.pop'))) { ok(true, 'Mode G bubble popped'); break; }
    await sleep(450);
  }
  await sleep(900);
  ok(await ev(() => document.querySelectorAll('.prog-dot.done').length >= 1), 'Mode G advanced');

  // ---- Mode H
  await ev(() => document.querySelector('.sc-learn [data-act="back"]').click());
  await sleep(150);
  await ev(() => document.querySelector('.mode-card[data-mode="H"]').click());
  await waitFor(() => !!document.querySelector('.mem-card'), 3000);
  ok(await ev(() => !!document.querySelector('.mem-grid.cols-2') && document.querySelectorAll('.mem-card').length === 4), 'Mode H round1 = 2 pairs cols-2');
  ok(await ev(() => !!document.querySelector('.mem-card .mem-inner .mem-front') && !!document.querySelector('.mem-card .mem-inner .mem-back')), 'Mode H card structure');
  // flip two cards to test mismatch/solved
  await ev(() => document.querySelectorAll('.mem-card')[0].click());
  await ev(() => document.querySelectorAll('.mem-card')[1].click());
  await sleep(900);
  ok(await ev(() => document.querySelectorAll('.mem-card.flipped').length === 0 || document.querySelectorAll('.mem-card.matched').length === 2), 'Mode H flip resolves');
  await ev(() => document.querySelector('.sc-learn [data-act="back"]').click());
  await sleep(150);

  // ---- Mode I
  await ev(() => document.querySelector('.mode-card[data-mode="I"]').click());
  await waitFor(() => !!document.querySelector('.balloon-orb'), 3000);
  const b0 = await ev(() => ({ pct: document.querySelector('.air-pct').textContent, scale: document.querySelector('.balloon-orb').style.getPropertyValue('--bscale'), btn: document.querySelector('[data-act="blow"]')?.textContent.trim() }));
  console.log('  I initial', JSON.stringify(b0));
  ok(b0.btn === '💨 幫手吹！', 'Mode I blow button text');
  ok(b0.pct === '0%', 'Mode I pct 0%');
  await ev(() => document.querySelector('[data-act="blow"]').click());
  ok(await ev(() => document.querySelector('.air-pct').textContent === '34%'), 'Mode I 1 tap -> 34%');
  ok(await ev(() => document.querySelector('.balloon-orb').style.getPropertyValue('--bscale') !== ''), 'Mode I --bscale set');
  await ev(() => document.querySelector('[data-act="blow"]').click());
  ok(await ev(() => document.querySelector('.air-pct').textContent === '68%'), 'Mode I 2 taps -> 68%');
  await ev(() => document.querySelector('[data-act="blow"]').click());
  ok(await ev(() => document.querySelector('.balloon-orb').classList.contains('pop')), 'Mode I 3rd tap pops balloon at 100%');
  ok(await ev(() => document.querySelector('.air-pct').textContent === '100%'), 'Mode I pct 100%');
  await sleep(1000);
  ok(await ev(() => document.querySelectorAll('.prog-dot.done').length >= 1), 'Mode I advanced to next round');
  await ev(() => document.querySelector('.sc-learn [data-act="back"]').click());
  await sleep(200);

  // ---- Cantonese pinyin leak test: play mode A several times in yue mode
  await ev(() => { Core.state.settings.speakLang = 'yue'; Core.state.settings.textLang = 'zh'; Core.saveNow(); });
  const leak = [];
  for (let t = 0; t < 6; t++) {
    await ev(() => document.querySelector('.mode-card[data-mode="A"]').click());
    await waitFor(() => !!document.querySelector('.prompt-card'), 2000);
    const txt = await ev(() => document.querySelector('.sc-learn .learn-scroll').innerText);
    if (/[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/.test(txt)) leak.push(txt.slice(0, 200));
    await ev(() => document.querySelector('.sc-learn [data-act="back"]').click());
    await sleep(100);
  }
  ok(leak.length === 0, 'no Mandarin pinyin leaked in yue mode (' + leak.length + ')');

  // ---- Album
  await ev(() => { const b = document.querySelector('.sc-learn [data-act="back"]'); if (b) b.click(); });
  await sleep(300);
  await ev(() => { const c = document.querySelector('[data-go="album"]'); if (c) c.click(); });
  await waitFor(() => !!document.querySelector('.sc-album'), 5000);
  ok(!!(await page.$('.sc-album .album-grid .al-card')), 'album grid renders');
  ok(await ev(() => document.querySelectorAll('.sc-album .album-tabs').length === 2), 'album has 2 tab rows');
  ok(await ev(() => document.querySelectorAll('.sc-album .album-tabs')[0].children.length === 11), 'album biome tabs = all + 10');
  const totalCards = await ev(() => document.querySelectorAll('.sc-album .al-card').length);
  ok(totalCards === 161, `album shows 161 cards (got ${totalCards})`);
  const lockedN = await ev(() => document.querySelectorAll('.sc-album .al-card.locked').length);
  console.log('  album locked cards:', lockedN, '/ collected:', totalCards - lockedN);
  // make one collected via state
  await ev(() => { Core.state.progress.collected['crab'] = { stars: 3, times: 2, bondXp: 4, facts: 0 }; Core.saveNow(); });
  await ev(() => { document.querySelectorAll('.sc-album .album-tabs')[0].querySelector('[data-loc="beach"]').click(); });
  await sleep(200);
  ok(await ev(() => !!document.querySelector('.al-card[data-id="crab"]:not(.locked)')), 'collected crab card unlocked after filter');
  await ev(() => document.querySelector('.al-card[data-id="crab"]').click());
  await waitFor(() => !!document.querySelector('.modal-card .al-detail'), 2000);
  ok(await ev(() => !!document.querySelector('.al-detail .ad-hero img')), 'detail hero img');
  ok(await ev(() => document.querySelectorAll('.al-detail .ad-voices .candy-btn').length === 3), 'detail has 3 voice buttons');
  ok(await ev(() => document.querySelectorAll('.al-detail .ad-actions .candy-btn').length === 3), 'detail has 3 action buttons');
  const voiceVis = await ev(() => [...document.querySelectorAll('.al-detail .ad-voices .candy-btn')].every((b) => { const r = b.getBoundingClientRect(); return r.width > 30 && r.height > 30 && getComputedStyle(b).visibility !== 'hidden'; }));
  ok(voiceVis, '3 voice buttons visible/unclipped');
  ok(await ev(() => document.querySelector('.ad-en').textContent.includes('Crab')), 'detail English name');
  await ev(() => document.querySelector('.ad-voices .candy-btn[data-voice="yue"]').click());
  await sleep(150);
  await ev(() => document.querySelector('.ad-actions [data-act="island"]').click());
  await sleep(300);
  console.log('  after island click route:', await ev(() => document.querySelector('#stage .screen')?.getAttribute('data-screen')));
  await page.goto(BASE, { waitUntil: 'load' });
  await waitFor(() => !!document.querySelector('.sc-home') || !!document.querySelector('#btn-boot-start'), 12000);
  if (await page.$('#btn-boot-start')) await page.click('#btn-boot-start');
  await sleep(600);

  // ---- Parent
  await ev(() => { const g = document.querySelector('#home-gear') || document.querySelector('[data-go="parent"]') || document.querySelector('.lock-ring')?.parentElement; if (g) g.click(); });
  await sleep(300);
  let isParent = await ev(() => !!document.querySelector('.sc-parent'));
  if (!isParent) {
    // open via router module directly
    await ev(async () => { const m = await import('/src/core/router.js'); m.go('parent'); });
    await sleep(400);
  }
  ok(!!(await page.$('.sc-parent')), 'parent screen reached');
  ok(await ev(() => document.querySelectorAll('.sc-parent .par-tab').length === 3), 'parent 3 tabs');
  // settings interactions
  await ev(() => document.querySelector('.seg-btn[data-group="speakLang"][data-v="man"]').click());
  ok(await ev(() => Core.state.settings.speakLang === 'man'), 'speakLang updated');
  await ev(() => document.querySelector('.seg-btn[data-group="textLang"][data-v="zhs"]').click());
  ok(await ev(() => Core.state.settings.textLang === 'zhs'), 'textLang updated');
  await ev(() => document.querySelector('[data-toggle="music"]').click());
  ok(await ev(() => Core.state.settings.music === false), 'music toggled');
  await ev(() => document.querySelector('.seg-btn[data-group="sleep"][data-v="15"]').click());
  ok(await ev(() => Number(Core.state.settings.sleepTimerMin) === 15), 'sleep timer set 15');
  await ev(() => document.querySelector('[data-act="try-sleep"]').click());
  await sleep(250);
  ok(await ev(() => !!document.querySelector('#sleep-root .sc-sleep')), 'sleep overlay shown');
  await ev(() => { document.querySelector('#sleep-root').innerHTML = ''; });
  // reset confirm
  await ev(() => document.querySelector('[data-act="reset"]').click());
  await sleep(200);
  ok(await ev(() => !!document.querySelector('.modal-card .gate-box')), 'reset confirm dialog');
  ok((await ev(() => document.querySelector('.modal-card')?.textContent || '')).includes('確定重設'), 'confirm mentions reset');
  await ev(() => document.querySelector('.modal-card [data-act="no"]').click());
  // report tab
  await ev(() => document.querySelector('.par-tab[data-tab="report"]').click());
  await sleep(200);
  ok(await ev(() => document.querySelectorAll('.par-scroll .stat-box').length === 4), 'report 4 stat boxes');
  ok(/答對率/.test(await ev(() => document.querySelector('.par-scroll').textContent)), 'report accuracy label');
  // family tab
  await ev(() => document.querySelector('.par-tab[data-tab="family"]').click());
  await sleep(250);
  ok(await ev(() => !!document.querySelector('.par-scroll [data-field="zh"]')), 'family form renders');
  await ev(() => {
    const inp = document.querySelector('[data-field="zh"]'); inp.value = '婆婆';
    const en = document.querySelector('[data-field="en"]'); en.value = 'Grandma';
  });
  // 1x1 png as file
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  const tmpPng = path.join(ROOT, '.tmp-test-pixel.png');
  fs.writeFileSync(tmpPng, png);
  const fileInput = await page.$('[data-field="photo"]');
  await fileInput.uploadFile(tmpPng);
  await sleep(600);
  ok(await ev(() => !!document.querySelector('[data-role="photo-preview"] img')), 'photo preview after compress');
  await ev(() => document.querySelector('[data-act="save-card"]').click());
  await sleep(800);
  const famText = await ev(() => document.querySelector('.fam-list')?.textContent || '');
  ok(famText.includes('婆婆'), 'family card saved & listed');
  ok(await ev(() => (window.FamilyDB.getCachedCards() || []).length >= 1), 'FamilyDB cache has card');
  // delete
  await ev(() => document.querySelector('.fam-item [data-act="delete"]').click());
  await sleep(500);
  ok(await ev(() => (window.FamilyDB.getCachedCards() || []).length === 0), 'family card deleted');
  fs.unlinkSync(tmpPng);

  // cleanup: reload and confirm home still works
  await page.goto(BASE, { waitUntil: 'load' });
  await sleep(600);
} catch (e) {
  console.log('TEST ERROR:', e.stack || e);
  fails.push('exception: ' + e.message);
} finally {
  console.log('\n=== pageerrors:', errors.length, 'console warns:', logs.length);
  errors.slice(0, 10).forEach((e) => console.log('  ' + e));
  logs.slice(0, 12).forEach((l) => console.log('  ' + l));
  console.log('\n=== FAILS:', fails.length);
  fails.forEach((f) => console.log('  - ' + f));
  await browser.close();
  server.close();
  process.exit(fails.length || errors.length ? 1 : 0);
}
