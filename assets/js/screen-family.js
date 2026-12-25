/* =========================================================================
 *  screen-family.js — 家長專區「家庭字卡工坊」
 *
 *  喺 #family-body 入面：
 *    - 私隱保證 banner（100% 本機儲存）
 *    - 「屋企專屬主題」開關（settings.familyTopicEnabled）
 *    - 新增字卡：相片（自動壓縮成 <= 320px JPEG）＋ 中文名（必填）＋英文＋拼音
 *                ＋ 3 秒咪高峰錄音（自動停／可以早停）＋ 試聽／刪除錄音
 *    - 已儲存字卡列表：縮圖、名稱、🔊 試聽（錄音優先，冇就用語音）、🗑️ 刪除
 *  錄音失敗（拒絕權限／唔支援）會俾溫柔提示，仍然可以儲存字卡。
 * ========================================================================= */
(function () {
  'use strict';
  const C = window.Core;
  const { $, $$, escapeHtml } = C;
  const A = () => window.AudioKit || {};
  const DB = () => window.FamilyDB;

  const REC_MS = 3000;

  /* ------------------------------------------------------------------ 狀態 */
  const S = {
    photo: '',            // 壓縮後嘅 dataURL
    audioBlob: null,      // 錄好嘅 Blob
    audioMime: '',
    audioPreviewUrl: '',  // 表單試聽用 objectURL
    audioPreviewEl: null, // 現正播放中嘅 Audio
    recording: false,
    recTimer: null,
    recRaf: null,
    recStart: 0,
    recorder: null,
    recStream: null,
    recChunks: [],
    recDiscard: false,
    saving: false,
  };

  /* -------------------------------------------------------------- 細工具 */
  function setNote(text, kind) {
    const n = $('#fam-mic-note');
    if (!n) return;
    if (!text) { n.hidden = true; n.textContent = ''; n.className = 'fam-mic-note'; return; }
    n.hidden = false;
    n.textContent = text;
    n.className = 'fam-mic-note' + (kind ? ' ' + kind : '');
  }

  function revokeFormPreview() {
    if (S.audioPreviewEl) { try { S.audioPreviewEl.pause(); } catch (e) {} S.audioPreviewEl = null; }
    if (S.audioPreviewUrl) { try { URL.revokeObjectURL(S.audioPreviewUrl); } catch (e) {} S.audioPreviewUrl = ''; }
  }

  function clearAudioDraft() {
    revokeFormPreview();
    S.audioBlob = null;
    S.audioMime = '';
    const row = $('#fam-rec-preview');
    if (row) row.hidden = true;
  }

  function setAudioDraft(blob, mime) {
    revokeFormPreview();
    S.audioBlob = blob || null;
    S.audioMime = mime || (blob && blob.type) || 'audio/webm';
    if (!blob) { const row = $('#fam-rec-preview'); if (row) row.hidden = true; return; }
    try { S.audioPreviewUrl = URL.createObjectURL(blob); } catch (e) { S.audioPreviewUrl = ''; }
    const row = $('#fam-rec-preview');
    if (row) row.hidden = false;
    const dur = $('#fam-rec-dur');
    if (dur) dur.textContent = '已錄好（約 ' + (REC_MS / 1000) + ' 秒）';
  }

  function pickMime() {
    const MR = window.MediaRecorder;
    if (!MR || !MR.isTypeSupported) return '';
    const list = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
    for (const m of list) { try { if (MR.isTypeSupported(m)) return m; } catch (e) {} }
    return '';
  }

  /* ------------------------------------------------------------- 錄音 UI */
  function recUi(state) {
    // state: 'idle' | 'recording' | 'processing'
    const btn = $('#fam-rec-btn');
    const stop = $('#fam-rec-stop');
    const bar = $('#fam-rec-bar');
    const fill = $('#fam-rec-fill');
    const count = $('#fam-rec-count');
    if (btn) {
      btn.disabled = state !== 'idle';
      btn.classList.toggle('recording', state === 'recording');
    }
    if (stop) stop.hidden = state !== 'recording';
    if (bar) {
      if (state === 'recording') {
        bar.classList.add('on');
        if (fill) fill.style.transform = 'scaleX(0)';
        if (count) count.textContent = '3';
      } else {
        bar.classList.remove('on');
        if (fill) {
          fill.style.transition = 'none';
          fill.style.transform = 'scaleX(0)';
          // 出返嚟先重設 transition
          void fill.offsetWidth;
          fill.style.transition = '';
        }
        if (count) count.textContent = '';
      }
    }
  }

  function stopStream() {
    if (S.recStream) {
      try { S.recStream.getTracks().forEach((tr) => tr.stop()); } catch (e) {}
      S.recStream = null;
    }
  }

  function clearRecTimers() {
    if (S.recTimer) { clearTimeout(S.recTimer); S.recTimer = null; }
    if (S.recRaf) { try { cancelAnimationFrame(S.recRaf); } catch (e) {} S.recRaf = null; }
  }

  function stopRecording() {
    clearRecTimers();
    const rec = S.recorder;
    if (rec) {
      try { if (rec.state !== 'inactive') rec.stop(); } catch (e) {}
    }
    stopStream();
    S.recording = false;
    recUi('idle');
  }

  function startRecording() {
    if (S.recording) return;
    if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) || !window.MediaRecorder) {
      setNote('呢部裝置暫時未能錄音，可先儲存相片同文字，遊戲會用語音讀出！', 'warn');
      return;
    }
    setNote('');
    recUi('recording');
    S.recording = true;
    S.recDiscard = false;
    S.recChunks = [];
    S.recStart = performance.now();

    navigator.mediaDevices.getUserMedia({ audio: true }).then((stream) => {
      if (!S.recording) { try { stream.getTracks().forEach((tr) => tr.stop()); } catch (e) {} return; }
      S.recStream = stream;
      let rec;
      try {
        const mime = pickMime();
        rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      } catch (e) {
        S.recording = false; recUi('idle'); stopStream();
        setNote('呢部裝置暫時未能錄音，可先儲存相片同文字，遊戲會用語音讀出！', 'warn');
        return;
      }
      S.recorder = rec;
      rec.ondataavailable = (ev) => { if (ev.data && ev.data.size > 0) S.recChunks.push(ev.data); };
      rec.onstop = () => {
        const wasDiscard = S.recDiscard;
        const mimeType = rec.mimeType || S.audioMime || 'audio/webm';
        const chunks = S.recChunks;
        S.recChunks = [];
        S.recorder = null;
        stopStream();
        S.recording = false;
        clearRecTimers();
        recUi('idle');
        if (wasDiscard) return;
        const blob = new Blob(chunks, { type: mimeType });
        if (!blob.size) {
          setNote('錄唔到聲音呀，可以再試一次，或者先儲存相片同文字！', 'warn');
          return;
        }
        setAudioDraft(blob, mimeType);
        setNote('錄音已準備好！可以撳「▶️ 試聽」聽下，或者直接儲存字卡。', 'ok');
        try { A().pop(); } catch (e) {}
      };
      rec.onerror = () => {
        S.recording = false; clearRecTimers(); recUi('idle'); stopStream();
        setNote('呢部裝置暫時未能錄音，可先儲存相片同文字，遊戲會用語音讀出！', 'warn');
      };
      try { rec.start(); } catch (e) {
        S.recording = false; clearRecTimers(); recUi('idle'); stopStream();
        setNote('呢部裝置暫時未能錄音，可先儲存相片同文字，遊戲會用語音讀出！', 'warn');
        return;
      }
      // 3 → 2 → 1 倒數＋發光進度條
      const fill = $('#fam-rec-fill');
      const count = $('#fam-rec-count');
      const tick = () => {
        if (!S.recording) return;
        const elapsed = performance.now() - S.recStart;
        const p = Math.max(0, Math.min(1, elapsed / REC_MS));
        if (fill) fill.style.transform = 'scaleX(' + p.toFixed(4) + ')';
        if (count) count.textContent = String(Math.max(1, Math.ceil((REC_MS - elapsed) / 1000)));
        if (elapsed < REC_MS) S.recRaf = requestAnimationFrame(tick);
      };
      S.recRaf = requestAnimationFrame(tick);
      // 硬性 3 秒自動停（就算 rAF 被 throttle 都可靠）
      S.recTimer = setTimeout(() => {
        if (S.recording) {
          if (count) count.textContent = '0';
          stopRecording();
        }
      }, REC_MS + 60);
    }).catch(() => {
      S.recording = false; clearRecTimers(); recUi('idle'); stopStream();
      setNote('呢部裝置暫時未能錄音，可先儲存相片同文字，遊戲會用語音讀出！', 'warn');
    });
  }

  /* ------------------------------------------------------ 試聽（表單／列表） */
  function speakCard(card) {
    const txt = C.state.settings.textLang === 'en' && card.en ? card.en : (card.zh || card.en || '');
    try { A().stop(); } catch (e) {}
    try { A().say(txt, { rate: 0.9 }); } catch (e) {}
  }

  function previewDraftAudio() {
    if (!S.audioBlob) return;
    revokeFormPreview();
    let url = '';
    try { url = URL.createObjectURL(S.audioBlob); } catch (e) { return; }
    S.audioPreviewUrl = url;
    const a = new Audio(url);
    S.audioPreviewEl = a;
    const p = a.play();
    if (p && p.catch) p.catch(() => { setNote('試聽唔成功，可以再錄一次！', 'warn'); });
  }

  async function previewCardAudio(id) {
    const card = DB() && DB().getCachedCards ? DB().getCachedCards().find((c) => c.id === id) : null;
    try { A().stop(); } catch (e) {}
    if (S.audioPreviewEl) { try { S.audioPreviewEl.pause(); } catch (e) {} S.audioPreviewEl = null; }
    let url = null;
    try { url = DB() && DB().getAudioUrl ? await DB().getAudioUrl(id) : null; } catch (e) {}
    if (url) {
      try {
        const a = new Audio(url);
        S.audioPreviewEl = a;
        const p = a.play();
        if (p && p.catch) p.catch(() => {});
        return;
      } catch (e) {}
    }
    speakCard(card || { zh: '', en: '' });
  }

  /* ------------------------------------------------------------- 相片揀選 */
  async function onPhotoPicked(ev) {
    const file = ev.target && ev.target.files && ev.target.files[0];
    ev.target.value = ''; // 允許揀同一張相再揀
    if (!file) return;
    const prev = $('#fam-photo-prev');
    if (prev) prev.classList.add('loading');
    try {
      const dataUrl = await DB().compressImage(file, 320, 0.78);
      S.photo = dataUrl;
      renderPhotoPreview();
      try { A().pop(); } catch (e) {}
    } catch (e) {
      console.warn('[family] photo compress failed', e);
      C.toast('呢張相片讀唔到，請再試另一張 🙏');
    } finally {
      if (prev) prev.classList.remove('loading');
    }
  }

  function renderPhotoPreview() {
    const prev = $('#fam-photo-prev');
    if (!prev) return;
    if (S.photo) {
      prev.innerHTML = `<img id="fam-photo-img" src="${escapeHtml(S.photo)}" alt="相片預覽" draggable="false">`;
      prev.classList.add('has-img');
    } else {
      prev.innerHTML = '<span class="fam-photo-ph" aria-hidden="true">📷</span>';
      prev.classList.remove('has-img');
    }
    const rm = $('#fam-photo-rm');
    if (rm) rm.hidden = !S.photo;
  }

  /* ------------------------------------------------------------- 儲存字卡 */
  async function saveCard() {
    if (S.saving) return;
    const zhEl = $('#fam-zh');
    const enEl = $('#fam-en');
    const pyEl = $('#fam-py');
    const zh = (zhEl && zhEl.value || '').trim();
    if (!zh) {
      C.toast('請先寫低中文名稱 ✍️');
      if (zhEl) zhEl.focus();
      return;
    }
    const card = {
      id: 'fam-' + (C.uid ? C.uid() : Date.now().toString(36)),
      zh,
      en: (enEl && enEl.value || '').trim(),
      py: (pyEl && pyEl.value || '').trim(),
      photoDataUrl: S.photo || '',
      audioBlob: S.audioBlob || null,
      audioMime: S.audioMime || (S.audioBlob && S.audioBlob.type) || 'audio/webm',
      createdAt: Date.now(),
    };
    S.saving = true;
    const btn = $('#fam-save');
    if (btn) btn.disabled = true;
    try {
      await DB().put(card);
      // 清空表單
      S.photo = '';
      renderPhotoPreview();
      clearAudioDraft();
      if (zhEl) zhEl.value = '';
      if (enEl) enEl.value = '';
      if (pyEl) pyEl.value = '';
      setNote('');
      try { A().correct(); } catch (e) {}
      C.toast('已儲存到屋企專屬主題！');
      renderCards();
    } catch (e) {
      console.warn('[family] save failed', e);
      C.toast('儲存唔成功，請再試一次 🙏');
    } finally {
      S.saving = false;
      if (btn) btn.disabled = false;
    }
  }

  /* ------------------------------------------------------------- 字卡列表 */
  function renderCards() {
    const grid = $('#fam-cards');
    if (!grid) return;
    const cards = DB() && DB().getCachedCards ? DB().getCachedCards() : [];
    const count = $('#fam-count');
    if (count) count.textContent = cards.length ? ('共 ' + cards.length + ' 張') : '';
    if (!cards.length) {
      grid.innerHTML = `<div class="fam-empty">
          <div class="fam-empty-ico" aria-hidden="true">🏠💛</div>
          <p>仲未有字卡住～<br>影張相、錄句爸爸媽媽把聲，<br>就可以加入「屋企專屬」學習遊戲啦！</p>
        </div>`;
      return;
    }
    grid.innerHTML = cards.map((c) => {
      const img = c.photoDataUrl
        ? `<img src="${escapeHtml(c.photoDataUrl)}" alt="${escapeHtml(c.zh)}" draggable="false" loading="lazy">`
        : `<span class="fc-thumb-ph" aria-hidden="true">🏠</span>`;
      const hasRec = !!c.audioBlob;
      return `<div class="fam-card" data-id="${escapeHtml(c.id)}">
          <div class="fc-thumb${c.photoDataUrl ? ' has-img' : ''}">${img}${hasRec ? '<span class="fc-mic" title="有錄音">🎙️</span>' : ''}</div>
          <div class="fc-info">
            <div class="fc-zh">${escapeHtml(c.zh)}</div>
            ${c.en ? `<div class="fc-en">${escapeHtml(c.en)}</div>` : ''}
            ${c.py ? `<div class="fc-py">${escapeHtml(c.py)}</div>` : ''}
          </div>
          <div class="fc-actions">
            <button type="button" class="fc-btn fc-listen" data-act="listen" data-id="${escapeHtml(c.id)}">🔊 試聽</button>
            <button type="button" class="fc-btn fc-del" data-act="del" data-id="${escapeHtml(c.id)}">🗑️ 刪除</button>
          </div>
        </div>`;
    }).join('');
  }

  function onCardGridClick(ev) {
    const btn = ev.target && ev.target.closest ? ev.target.closest('[data-act]') : null;
    if (!btn) return;
    const id = btn.getAttribute('data-id');
    const act = btn.getAttribute('data-act');
    if (!id) return;
    try { C.haptic(); } catch (e) {}
    if (act === 'listen') {
      previewCardAudio(id);
      return;
    }
    if (act === 'del') {
      const card = DB().getCachedCards().find((c) => c.id === id);
      const name = card ? card.zh : '';
      const p = C.popup(`<div class="popup-card fam-confirm">
          <div class="fam-confirm-ico" aria-hidden="true">🗑️</div>
          <p class="popup-text">刪除「${escapeHtml(name)}」呢張字卡？<br><small>刪除咗就搵唔返喇～</small></p>
          <div class="popup-actions">
            <button class="btn ghost" data-cancel>保留</button>
            <button class="btn danger" data-yes>確定刪除</button>
          </div>
        </div>`, { cls: 'center', dismissible: true });
      const cancel = p.el.querySelector('[data-cancel]');
      const yes = p.el.querySelector('[data-yes]');
      if (cancel) cancel.addEventListener('click', () => p.close());
      if (yes) yes.addEventListener('click', async () => {
        p.close();
        try { await DB().remove(id); } catch (e) { console.warn(e); }
        try { A().pop(); } catch (e) {}
        C.toast('已刪除字卡');
      });
    }
  }

  /* ------------------------------------------------------------- 主題開關 */
  function syncTopicSwitch() {
    const sw = $('#fam-topic-on');
    if (sw) sw.checked = C.state.settings.familyTopicEnabled !== false;
  }

  /* -------------------------------------------------------------- 整個畫面 */
  function renderAll() {
    const body = $('#family-body');
    if (!body) return;
    const enabled = C.state.settings.familyTopicEnabled !== false;
    body.innerHTML = `
      <div class="fam-privacy" role="note">
        <span class="fp-ico" aria-hidden="true">🔒</span>
        <span>所有相片與錄音 100% 儲存在本機裝置，零上傳、完全私隱！</span>
      </div>

      <div class="fam-panel fam-toggle-panel">
        <label class="switch-row fam-switch-row">
          <span>在學習遊戲顯示「屋企專屬主題」</span>
          <input type="checkbox" id="fam-topic-on" ${enabled ? 'checked' : ''} />
        </label>
        <p class="fam-mini-note">開咗之後，屋企字卡就會出現喺「學習小遊戲」嘅題目庫入面。</p>
      </div>

      <div class="fam-panel fam-form">
        <h3 class="fam-panel-title">✨ 新增一張家庭字卡</h3>

        <div class="fam-photo-row">
          <label class="fam-photo-pick" for="fam-photo-input">
            <span class="fam-photo-prev" id="fam-photo-prev"><span class="fam-photo-ph" aria-hidden="true">📷</span></span>
            <span class="fam-photo-label">📷 揀相片</span>
          </label>
          <input type="file" accept="image/*" id="fam-photo-input" class="fam-file-input" />
          <div class="fam-photo-hint">
            <b>影低屋企有愛嘅嘢</b>
            <small>例如：媽媽、爸爸、BB車、飲水杯⋯<br>相片會自動縮細壓縮，只留喺呢部機。</small>
            <button type="button" class="fam-link-btn" id="fam-photo-rm" hidden>✕ 移除相片</button>
          </div>
        </div>

        <div class="fam-fields">
          <label class="fam-field">
            <span>中文名稱 <em>*</em></span>
            <input type="text" id="fam-zh" placeholder="例如：媽媽" maxlength="12" autocomplete="off" />
          </label>
          <label class="fam-field">
            <span>英文名稱</span>
            <input type="text" id="fam-en" placeholder="例如：Mama" maxlength="24" autocomplete="off" />
          </label>
          <label class="fam-field">
            <span>拼音／提示</span>
            <input type="text" id="fam-py" placeholder="例如：mā ma" maxlength="24" autocomplete="off" />
          </label>
        </div>

        <div class="fam-rec">
          <div class="fam-rec-top">
            <button type="button" class="fam-rec-btn" id="fam-rec-btn">🎙️ 錄 3 秒發音</button>
            <button type="button" class="fam-rec-stop" id="fam-rec-stop" hidden>⏹️ 停</button>
          </div>
          <div class="fam-rec-bar" id="fam-rec-bar" aria-hidden="true">
            <i id="fam-rec-fill"></i>
            <span class="fam-rec-count" id="fam-rec-count"></span>
          </div>
          <div class="fam-rec-preview" id="fam-rec-preview" hidden>
            <span class="fam-rec-dur" id="fam-rec-dur">已錄好（約 3 秒）</span>
            <button type="button" class="fam-mini-btn" id="fam-rec-play">▶️ 試聽</button>
            <button type="button" class="fam-mini-btn fam-mini-del" id="fam-rec-del">🗑️ 刪除錄音</button>
          </div>
          <p class="fam-mic-note" id="fam-mic-note" hidden></p>
          <p class="fam-mini-note">錄一句爸爸媽媽嘅聲，小朋友玩遊戲就會聽到你最親切嘅發音 💛</p>
        </div>

        <button type="button" class="btn primary big fam-save" id="fam-save">💾 儲存字卡</button>
      </div>

      <div class="fam-panel fam-list-panel">
        <h3 class="fam-panel-title">🏠 屋企專屬字卡 <span class="fam-count" id="fam-count"></span></h3>
        <div class="fam-cards" id="fam-cards"></div>
      </div>
    `;
    bindBody();
    renderPhotoPreview();
    renderCards();
    recUi('idle');
    clearAudioDraft();
  }

  function bindBody() {
    const sw = $('#fam-topic-on');
    if (sw) sw.addEventListener('change', () => {
      C.state.settings.familyTopicEnabled = !!sw.checked;
      C.save();
      try { A().tap(); } catch (e) {}
      C.toast(sw.checked ? '已開啟屋企專屬主題 🏠' : '已暫停屋企專屬主題');
    });

    const photoIn = $('#fam-photo-input');
    if (photoIn) photoIn.addEventListener('change', onPhotoPicked);
    const photoRm = $('#fam-photo-rm');
    if (photoRm) photoRm.addEventListener('click', () => {
      S.photo = '';
      renderPhotoPreview();
    });

    const recBtn = $('#fam-rec-btn');
    if (recBtn) recBtn.addEventListener('click', () => { try { A().tap(); } catch (e) {} startRecording(); });
    const stopBtn = $('#fam-rec-stop');
    if (stopBtn) stopBtn.addEventListener('click', () => { try { A().tap(); } catch (e) {} stopRecording(); });
    const play = $('#fam-rec-play');
    if (play) play.addEventListener('click', previewDraftAudio);
    const del = $('#fam-rec-del');
    if (del) del.addEventListener('click', () => {
      clearAudioDraft();
      setNote('');
    });

    const save = $('#fam-save');
    if (save) save.addEventListener('click', saveCard);

    const grid = $('#fam-cards');
    if (grid) {
      grid.addEventListener('click', onCardGridClick);
      const onImgErr = (ev) => {
        const t = ev.target;
        if (t && t.tagName === 'IMG' && t.classList.contains('fam-art-photo')) t.style.display = 'none';
      };
      grid.addEventListener('error', onImgErr, true);
    }
    // Enter 鍵喺輸入格直接儲存
    $$('#family-body input[type="text"]').forEach((inp) => {
      inp.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') { ev.preventDefault(); saveCard(); }
      });
    });
  }

  function refresh() {
    if (!$('#family-body')) return;
    syncTopicSwitch();
    renderCards();
    if (!S.recording) recUi('idle');
  }

  /* ---------------------------------------------------------- 畫面註冊 */
  if (C && typeof C.registerScreen === 'function') {
    C.registerScreen('family', {
      enter() {
        if (!$('#family-body .fam-form')) renderAll();
        else { syncTopicSwitch(); renderCards(); }
        const body = $('#family-body');
        if (body) body.scrollTop = 0;
      },
      leave() { stopRecording(); revokeFormPreview(); },
    });
  }

  // 字卡有變（包括其他分頁／FamilyDB.syncCache）→ 即時更新列表
  if (C && C.bus && typeof C.bus.on === 'function') {
    C.bus.on('family:changed', () => { if ($('#fam-cards')) renderCards(); });
  }
  // 返回前台時，如果字卡頁 active，同步一次
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && C.screen === 'family' && DB() && DB().syncCache) DB().syncCache().catch(() => {});
  });

  window.FamilyUI = { refresh };
})();
