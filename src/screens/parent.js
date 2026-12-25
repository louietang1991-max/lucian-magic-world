/* =========================================================================
 *  src/screens/parent.js — 家長專區
 *  Tab 1 設定 · Tab 2 學習報告 · Tab 3 屋企字卡 (window.FamilyDB)
 * ========================================================================= */
import * as Data from '../core/data.js';
import * as Router from '../core/router.js';
import * as Store from '../core/store.js';

const C = window.Core;

const TABS = [
  { id: 'settings', label: '設定' },
  { id: 'report', label: '學習報告' },
  { id: 'family', label: '屋企字卡' },
];

export function mount(el, params = {}) {
  const S = {
    tab: params && params.tab && TABS.some((t) => t.id === params.tab) ? params.tab : 'settings',
    dead: false,
    timers: [],
    // family form state
    photoDataUrl: '',
    audioBlob: null,
    audioMime: '',
    previewUrl: '',
    recording: false,
    recorder: null,
    recTimer: null,
    stream: null,
    chunks: [],
    recSeconds: 0,
  };

  const later = (fn, ms) => {
    const id = setTimeout(() => { if (!S.dead) fn(); }, ms);
    S.timers.push(id);
    return id;
  };
  const clearTimers = () => {
    while (S.timers.length) clearTimeout(S.timers.pop());
  };
  const clean = (s) => C.escapeHtml(C.zh(String(s == null ? '' : s)));
  const cleanRaw = (s) => C.escapeHtml(String(s == null ? '' : s));

  const settings = () => C.state.settings;
  const progress = () => C.state.progress;

  /* ------------------------------------------------------------------ topbar */
  const topbarHtml = `
    <div class="topbar">
      <div class="topbar-left">
        <button type="button" class="icon-circle-btn" data-act="back" aria-label="返回">⬅️</button>
      </div>
      <div class="topbar-center"><span class="pill-title">🔒 家長專區</span></div>
      <div class="topbar-right"></div>
    </div>
  `;

  function tabsHtml() {
    return `
      <div class="par-tabs" role="tablist" aria-label="家長專區分頁">
        ${TABS.map((t) => `
          <button type="button" class="par-tab ${S.tab === t.id ? 'on' : ''}" data-tab="${t.id}" role="tab" aria-selected="${S.tab === t.id}">${clean(t.label)}</button>
        `).join('')}
      </div>
    `;
  }

  /* ------------------------------------------------------------------ generic render */
  function render() {
    el.innerHTML = `
      ${topbarHtml}
      ${tabsHtml()}
      <div class="par-scroll" data-role="scroll"></div>
    `;
    el.querySelector('[data-act="back"]')?.addEventListener('click', () => { Data.sfx('tick'); Router.go('home'); });
    el.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        S.tab = btn.dataset.tab;
        Data.sfx('tick');
        render();
      });
    });
    const scroll = el.querySelector('[data-role="scroll"]');
    if (!scroll) return;
    if (S.tab === 'settings') renderSettings(scroll);
    else if (S.tab === 'report') renderReport(scroll);
    else renderFamily(scroll);
  }

  /* ==================================================================
   *  TAB 1 — 設定
   * ================================================================== */
  function segHtml(group, options, current) {
    return `
      <div class="seg-row">
        ${options.map((o) => `
          <button type="button" class="seg-btn ${String(current) === String(o.v) ? 'on' : ''}" data-group="${group}" data-v="${cleanRaw(o.v)}">${clean(o.l)}</button>
        `).join('')}
      </div>
    `;
  }

  function toggleRow(label, checked, group) {
    return `
      <div class="par-row">
        <span style="font-size:15px;font-weight:800">${clean(label)}</span>
        <button type="button" class="candy-btn ${checked ? 'mint' : 'soft'}" data-toggle="${group}" aria-pressed="${checked}" style="min-height:42px;padding:6px 16px;font-size:14px">
          ${checked ? '✅ 開' : '⬜ 關'}
        </button>
      </div>
    `;
  }

  function renderSettings(scroll) {
    const st = settings();
    const sleepMin = Number(st.sleepTimerMin) || 0;
    const sleepOpts = [
      { v: 0, l: '關閉' },
      { v: 10, l: '10 分鐘' },
      { v: 15, l: '15 分鐘' },
      { v: 20, l: '20 分鐘' },
    ];

    scroll.innerHTML = `
      <div class="par-card">
        <h3>語音語言</h3>
        ${segHtml('speakLang', [
          { v: 'yue', l: '粵語' },
          { v: 'man', l: '普通話' },
          { v: 'en', l: 'English' },
        ], st.speakLang || 'yue')}
        <div class="par-row">
          <span style="font-size:13px;font-weight:700;color:var(--ink-soft)">文字顯示</span>
        </div>
        ${segHtml('textLang', [
          { v: 'zh', l: '繁體' },
          { v: 'zhs', l: '簡體' },
          { v: 'en', l: 'English' },
        ], st.textLang || 'zh')}
      </div>

      <div class="par-card">
        <h3>遊戲體驗</h3>
        ${toggleRow('🎵 背景音樂', !!st.music, 'music')}
        ${toggleRow('🔔 音效', !!st.sfx, 'sfx')}
        ${toggleRow('🧸 輕鬆模式', !!st.easyMode, 'easyMode')}
        ${toggleRow('👏 拍手慶祝舞', st.celebrationDance !== false, 'celebrationDance')}
      </div>

      <div class="par-card">
        <h3>🌙 ${clean(Data.ui('動物瞓覺啦計時器', '動物睡覺啦計時器'))}</h3>
        <p style="margin:0;font-size:13px;font-weight:700;color:var(--ink-soft)">${clean(Data.ui('時間到會自動顯示晚安畫面，提醒 Lucian 休息。', '時間到會自動顯示晚安畫面，提醒 Lucian 休息。'))}</p>
        ${segHtml('sleep', sleepOpts, sleepMin)}
        <button type="button" class="candy-btn purple" data-act="try-sleep">🌙 ${clean(Data.ui('立即試睇晚安畫面', '立即預覽晚安畫面'))}</button>
      </div>

      <div class="par-card">
        <h3>🖨️ 列印字卡</h3>
        <a class="candy-btn ghost" href="字卡.html" target="_blank" rel="noopener">🖨️ 開啟列印字卡頁</a>
      </div>

      <div class="par-card">
        <h3>♻️ 重設進度</h3>
        <p style="margin:0;font-size:13px;font-weight:700;color:var(--ink-soft)">會清空所有動物收集、金幣、水果同學習紀錄，無法復原。</p>
        <button type="button" class="candy-btn danger" data-act="reset">🗑️ 重設全部進度</button>
      </div>
    `;

    // speakLang / textLang / sleep through one handler
    scroll.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const g = btn.dataset.group;
        const v = btn.dataset.v;
        Data.sfx('tick');
        if (g === 'speakLang') {
          Store.updateSettings({ speakLang: v });
          try { window.AudioKit?.preloadCommon?.(); } catch {}
        }
        else if (g === 'textLang') Store.updateSettings({ textLang: v });
        else if (g === 'sleep') Store.updateSettings({ sleepTimerMin: Number(v) || 0 });
        render();
      });
    });

    scroll.querySelectorAll('[data-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const g = btn.dataset.toggle;
        const st2 = settings();
        const patch = {};
        if (g === 'music') patch.music = !st2.music;
        else if (g === 'sfx') patch.sfx = !st2.sfx;
        else if (g === 'easyMode') patch.easyMode = !st2.easyMode;
        else if (g === 'celebrationDance') patch.celebrationDance = st2.celebrationDance === false;
        Store.updateSettings(patch);
        Data.sfx('tick');
        render();
      });
    });

    scroll.querySelector('[data-act="try-sleep"]')?.addEventListener('click', () => {
      Data.sfx('tap');
      try { window.LucianSleep?.show?.(); } catch (e) {}
    });

    scroll.querySelector('[data-act="reset"]')?.addEventListener('click', () => {
      Data.sfx('tap');
      confirmReset();
    });
  }

  function confirmReset() {
    Router.openModal((card, close) => {
      card.innerHTML = `
        <div class="gate-box">
          <div class="gate-icon">⚠️</div>
          <h3 class="gate-title">確定重設全部進度？</h3>
          <p style="margin:0;font-size:14px;font-weight:700;color:var(--ink-soft)">所有收集、金幣、水果同學習紀錄都會清空，無法復原。</p>
          <div class="gate-opts" style="grid-template-columns:repeat(2,1fr)">
            <button type="button" class="candy-btn danger" data-act="yes">確定重設</button>
            <button type="button" class="candy-btn soft" data-act="no">取消</button>
          </div>
        </div>
      `;
      card.querySelector('[data-act="no"]')?.addEventListener('click', () => close());
      card.querySelector('[data-act="yes"]')?.addEventListener('click', () => {
        Store.resetProgress();
        close();
        Router.toast('已重設所有進度');
        render();
      });
      return () => {};
    });
  }

  /* ==================================================================
   *  TAB 2 — 學習報告
   * ================================================================== */
  function renderReport(scroll) {
    const p = progress();
    const animals = Data.getAnimals();
    const collectedCount = animals.filter((a) => p.collected && p.collected[a.id]).length;
    const quizzes = Number(p.quizzes) || 0;
    const correct = Number(p.correct) || 0;
    const acc = quizzes > 0 ? Math.round((correct / quizzes) * 100) : 0;
    const feedings = Number(p.feedings) || 0;

    // tricky words (max 8) sorted by mistakes desc
    const mistakeEntries = Object.entries(p.mistakes || {})
      .filter(([, n]) => Number(n) > 0)
      .sort((a, b) => Number(b[1]) - Number(a[1]))
      .slice(0, 8);
    const labelFor = (key) => {
      if (!key) return key;
      const [tid, idx] = String(key).split('/');
      const topic = (window.VOCAB || {})[tid];
      const item = topic && topic.items ? topic.items[Number(idx)] : null;
      if (item) {
        const f = Data.formatWord({ ...item, topicId: tid, index: Number(idx) });
        return f.main || item.zh || key;
      }
      if (tid === 'family') {
        const card = (window.FamilyDB?.getCachedCards?.() || []).find((c) => c.id === idx);
        return card?.zh || '屋企字卡';
      }
      return key;
    };

    // 7-day summary
    const days = p.stats && p.stats.days ? p.stats.days : {};
    const dayKeys = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      dayKeys.push({ key: k, label: `${d.getMonth() + 1}/${d.getDate()}`, rec: days[k] || { quiz: 0, correct: 0, feed: 0 } });
    }
    const maxActivity = Math.max(1, ...dayKeys.map((d) => (Number(d.rec.quiz) || 0) + (Number(d.rec.feed) || 0)));

    scroll.innerHTML = `
      <div class="stat-grid">
        <div class="stat-box">
          <div class="sb-v">${collectedCount}/${animals.length || 161}</div>
          <div class="sb-l">已收集動物</div>
        </div>
        <div class="stat-box">
          <div class="sb-v">${feedings}</div>
          <div class="sb-l">總餵食次數</div>
        </div>
        <div class="stat-box">
          <div class="sb-v">${quizzes}</div>
          <div class="sb-l">總答題數</div>
        </div>
        <div class="stat-box">
          <div class="sb-v">${acc}%</div>
          <div class="sb-l">答對率</div>
        </div>
      </div>

      <div class="par-card">
        <h3>🧩 最常答錯嘅字詞</h3>
        ${mistakeEntries.length
          ? `<div class="fam-list">
              ${mistakeEntries.map(([key, n]) => `
                <div class="fam-item">
                  <span class="fam-meta">${clean(labelFor(key))}</span>
                  <span class="stat-pill" style="background:#ffe6ec;color:#7d1935">錯 ${Number(n)} 次</span>
                </div>
              `).join('')}
            </div>`
          : `<p style="margin:0;font-size:14px;font-weight:700;color:var(--ink-soft)">暫時仲未答錯過字詞，好叻呀！👏</p>`}
        <p style="margin:0;font-size:13px;font-weight:700;color:var(--ink-soft)">
          💡 小貼士：每天陪 Lucian 玩 10 分鐘學習小遊戲，答錯嘅字詞會自動多啲出現，多啲讚佢就學得更快！
        </p>
      </div>

      <div class="par-card">
        <h3>📅 近 7 日活動</h3>
        <div style="display:flex;align-items:flex-end;justify-content:space-between;gap:6px;height:110px">
          ${dayKeys.map((d) => {
            const total = (Number(d.rec.quiz) || 0) + (Number(d.rec.feed) || 0);
            const h = Math.round((total / maxActivity) * 86);
            return `
              <div style="flex:1 1 0;display:flex;flex-direction:column;align-items:center;gap:4px;min-width:0">
                <div style="width:100%;max-width:26px;height:${h}px;min-height:4px;border-radius:8px 8px 4px 4px;background:linear-gradient(180deg,#9b7dff,#46b1ff)"></div>
                <div style="font-size:10px;font-weight:800;color:var(--ink-soft);white-space:nowrap">${d.label}</div>
              </div>
            `;
          }).join('')}
        </div>
        <div class="par-row" style="justify-content:center;gap:14px">
          <span style="font-size:12px;font-weight:800;color:var(--ink-soft)">答題 ${dayKeys.reduce((a, d) => a + (Number(d.rec.quiz) || 0), 0)} 次</span>
          <span style="font-size:12px;font-weight:800;color:var(--ink-soft)">餵食 ${dayKeys.reduce((a, d) => a + (Number(d.rec.feed) || 0), 0)} 次</span>
        </div>
      </div>
    `;
  }

  /* ==================================================================
   *  TAB 3 — 屋企字卡
   * ================================================================== */
  function clearVoicePreview() {
    if (S.previewUrl) {
      try { URL.revokeObjectURL(S.previewUrl); } catch (e) {}
      S.previewUrl = '';
    }
  }
  function stopRecorder() {
    if (S.recTimer) { clearTimeout(S.recTimer); S.recTimer = null; }
    S.recording = false;
    if (S.recorder) {
      try { S.recorder.stop(); } catch (e) {}
      S.recorder = null;
    }
    if (S.stream) {
      try { S.stream.getTracks().forEach((t) => t.stop()); } catch (e) {}
      S.stream = null;
    }
  }

  function renderFamily(scroll) {
    const st = settings();
    const cards = window.FamilyDB?.getCachedCards ? window.FamilyDB.getCachedCards() : [];

    scroll.innerHTML = `
      <div class="par-card">
        <h3>🏠 屋企專屬主題</h3>
        ${toggleRow('啟用屋企專屬主題', st.familyTopicEnabled !== false, 'familyTopicEnabled')}
        <p style="margin:0;font-size:13px;font-weight:700;color:var(--ink-soft)">開咗之後，家庭字卡會出現喺學習小遊戲嘅「屋企專屬」主題入面。</p>
      </div>

      <div class="par-card">
        <h3>➕ 新增屋企字卡</h3>
        <input class="par-input" type="text" data-field="zh" placeholder="中文名稱（例如：婆婆）" />
        <input class="par-input" type="text" data-field="en" placeholder="English name（例如：Grandma）" />
        <div class="par-row">
          <div style="display:flex;align-items:center;gap:10px;min-width:0">
            <div data-role="photo-preview" style="width:52px;height:52px;border-radius:12px;background:#f2eefb;display:grid;place-items:center;font-size:22px;overflow:hidden;flex:0 0 auto">📷</div>
            <label class="candy-btn ghost" style="min-height:44px;padding:6px 14px;font-size:14px">
              📷 揀相片
              <input type="file" accept="image/*" data-field="photo" style="display:none" />
            </label>
          </div>
        </div>
        <div class="par-row">
          <button type="button" class="candy-btn sky" data-act="record" style="min-height:44px;padding:6px 16px;font-size:14px">🎙️ 錄音 3 秒</button>
          <audio data-role="voice-preview" controls style="display:none;max-width:180px;height:36px"></audio>
          <button type="button" class="candy-btn ghost" data-act="clear-voice" style="display:none;min-height:40px;padding:6px 12px;font-size:13px">✖ 清除錄音</button>
        </div>
        <button type="button" class="candy-btn primary" data-act="save-card">💾 儲存字卡</button>
      </div>

      <div class="par-card">
        <h3>📚 已儲存字卡</h3>
        <div class="fam-list" data-role="fam-list"></div>
      </div>
    `;

    // toggle family topic
    scroll.querySelector('[data-toggle="familyTopicEnabled"]')?.addEventListener('click', () => {
      Store.updateSettings({ familyTopicEnabled: settings().familyTopicEnabled === false });
      Data.sfx('tick');
      render();
    });

    const zhInput = scroll.querySelector('[data-field="zh"]');
    const enInput = scroll.querySelector('[data-field="en"]');
    const photoInput = scroll.querySelector('[data-field="photo"]');
    const photoPreview = scroll.querySelector('[data-role="photo-preview"]');
    const voicePreview = scroll.querySelector('[data-role="voice-preview"]');
    const clearVoiceBtn = scroll.querySelector('[data-act="clear-voice"]');
    const recBtn = scroll.querySelector('[data-act="record"]');

    photoInput?.addEventListener('change', async () => {
      const file = photoInput.files && photoInput.files[0];
      if (!file) return;
      try {
        const dataUrl = window.FamilyDB?.compressImage
          ? await window.FamilyDB.compressImage(file, 480, 0.82)
          : '';
        if (!dataUrl) return;
        S.photoDataUrl = dataUrl;
        if (photoPreview) photoPreview.innerHTML = `<img src="${dataUrl}" alt="" style="width:100%;height:100%;object-fit:cover" />`;
      } catch (e) {
        Router.toast('相片讀取失敗，試下另一張');
      }
    });

    if (S.photoDataUrl && photoPreview) {
      photoPreview.innerHTML = `<img src="${S.photoDataUrl}" alt="" style="width:100%;height:100%;object-fit:cover" />`;
    }
    if (S.previewUrl && voicePreview) {
      voicePreview.src = S.previewUrl;
      voicePreview.style.display = '';
      if (clearVoiceBtn) clearVoiceBtn.style.display = '';
    }

    clearVoiceBtn?.addEventListener('click', () => {
      stopRecorder();
      S.audioBlob = null;
      clearVoicePreview();
      if (voicePreview) { voicePreview.removeAttribute('src'); voicePreview.style.display = 'none'; }
      clearVoiceBtn.style.display = 'none';
    });

    recBtn?.addEventListener('click', () => startRecording(recBtn, voicePreview, clearVoiceBtn));

    scroll.querySelector('[data-act="save-card"]')?.addEventListener('click', async () => {
      const zh = (zhInput?.value || '').trim();
      const en = (enInput?.value || '').trim();
      if (!zh) {
        Router.toast('請先填中文名稱');
        zhInput?.focus();
        return;
      }
      if (!window.FamilyDB?.put) {
        Router.toast('屋企字卡暫時未能使用');
        return;
      }
      try {
        stopRecorder();
        await window.FamilyDB.put({
          id: 'fam-' + C.uid(),
          zh,
          en,
          py: '',
          photoDataUrl: S.photoDataUrl || '',
          audioBlob: S.audioBlob || null,
          audioMime: S.audioMime || (S.audioBlob && S.audioBlob.type) || 'audio/webm',
          createdAt: Date.now(),
        });
        try { await window.FamilyDB.syncCache(); } catch (e) {}
        S.photoDataUrl = '';
        S.audioBlob = null;
        S.audioMime = '';
        clearVoicePreview();
        Data.sfx('correct');
        Router.toast('字卡已儲存 🎉');
        render();
      } catch (e) {
        Router.toast('儲存失敗，請再試一次');
      }
    });

    renderFamilyList(scroll.querySelector('[data-role="fam-list"]'));
  }

  function renderFamilyList(listEl) {
    if (!listEl) return;
    const cards = window.FamilyDB?.getCachedCards ? window.FamilyDB.getCachedCards() : [];
    if (!cards.length) {
      listEl.innerHTML = `<p style="margin:0;font-size:14px;font-weight:700;color:var(--ink-soft)">仲未有字卡，快啲幫屋企人影張相啦 📷</p>`;
      return;
    }
    listEl.innerHTML = cards.map((c) => `
      <div class="fam-item" data-id="${cleanRaw(c.id)}">
        ${c.photoDataUrl
          ? `<img src="${c.photoDataUrl}" alt="${clean(c.zh)}" />`
          : `<span style="width:48px;height:48px;border-radius:10px;background:#e9e2fb;display:grid;place-items:center;font-size:22px;flex:0 0 auto">🏠</span>`}
        <span class="fam-meta">
          <span style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${clean(c.zh || '屋企字卡')}</span>
          <span style="display:block;font-size:12px;font-weight:700;color:var(--ink-soft);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${cleanRaw(c.en || '')}</span>
        </span>
        <button type="button" class="candy-btn ghost" data-act="play-audio" aria-label="播放" style="min-height:40px;padding:6px 12px;font-size:14px">🔊</button>
        <button type="button" class="candy-btn soft" data-act="delete" aria-label="刪除" style="min-height:40px;padding:6px 12px;font-size:14px">🗑️</button>
      </div>
    `).join('');

    listEl.querySelectorAll('.fam-item').forEach((row) => {
      const id = row.dataset.id;
      row.querySelector('[data-act="play-audio"]')?.addEventListener('click', async () => {
        Data.sfx('tap');
        const card = (window.FamilyDB?.getCachedCards?.() || []).find((c) => c.id === id);
        if (!card) return;
        try {
          if (window.AudioKit?.play) {
            await window.AudioKit.play(`fam/${id}`, {
              fallbackText: card.zh || '',
              lang: C.state.settings.speakLang === 'en' ? 'en-US' : C.state.settings.speakLang === 'man' ? 'zh-CN' : 'zh-HK',
            });
          } else if (card.zh) {
            Data.speakText(card.zh);
          }
        } catch (e) {}
      });
      row.querySelector('[data-act="delete"]')?.addEventListener('click', async () => {
        Data.sfx('tap');
        try {
          await window.FamilyDB?.remove?.(id);
          try { await window.FamilyDB?.syncCache?.(); } catch (e) {}
          Router.toast('已刪除字卡');
          render();
        } catch (e) {
          Router.toast('刪除失敗');
        }
      });
    });
  }

  function startRecording(btn, voicePreview, clearVoiceBtn) {
    if (S.recording) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof window.MediaRecorder !== 'function') {
      Router.toast('呢部機暫時唔支援錄音');
      return;
    }
    stopRecorder();
    navigator.mediaDevices.getUserMedia({ audio: true }).then((stream) => {
      if (S.dead) {
        try { stream.getTracks().forEach((t) => t.stop()); } catch (e) {}
        return;
      }
      S.stream = stream;
      S.chunks = [];
      let rec;
      try {
        rec = new MediaRecorder(stream);
      } catch (e) {
        try { stream.getTracks().forEach((t) => t.stop()); } catch (err) {}
        Router.toast('錄音啟動失敗');
        return;
      }
      S.recorder = rec;
      S.recording = true;
      if (btn) btn.textContent = '⏺️ 錄音中…';
      rec.ondataavailable = (ev) => { if (ev.data && ev.data.size) S.chunks.push(ev.data); };
      rec.onstop = () => {
        S.recording = false;
        S.recorder = null;
        if (S.stream) {
          try { S.stream.getTracks().forEach((t) => t.stop()); } catch (e) {}
          S.stream = null;
        }
        if (btn) btn.textContent = '🎙️ 錄音 3 秒';
        try {
          const blob = new Blob(S.chunks, { type: rec.mimeType || 'audio/webm' });
          if (!blob.size) { Router.toast('錄音太短，再試一次'); return; }
          S.audioBlob = blob;
          S.audioMime = blob.type || 'audio/webm';
          clearVoicePreview();
          S.previewUrl = URL.createObjectURL(blob);
          if (voicePreview) {
            voicePreview.src = S.previewUrl;
            voicePreview.style.display = '';
            try { voicePreview.play().catch(() => {}); } catch (e) {}
          }
          if (clearVoiceBtn) clearVoiceBtn.style.display = '';
        } catch (e) {}
      };
      try { rec.start(); } catch (e) {
        Router.toast('錄音啟動失敗');
        stopRecorder();
        if (btn) btn.textContent = '🎙️ 錄音 3 秒';
        return;
      }
      S.recTimer = later(() => { stopRecorder(); }, 3000);
    }).catch(() => {
      Router.toast('未能使用咪高峰');
    });
  }

  /* ------------------------------------------------------------------ boot */
  render();

  return () => {
    S.dead = true;
    clearTimers();
    stopRecorder();
    clearVoicePreview();
    try { Router.closeModal(); } catch (e) {}
  };
}
