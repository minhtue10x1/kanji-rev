/**
 * BJT CBT Mock Test Engine — 模擬試験 (第1部 聴解 · 第2部 聴読解 · 第3部 読解)
 * Authentic Pearson VUE / Kanken CBT simulation with 0-800 BJT scoring (J5 -> J1+),
 * 1-play listening lock, section intermissions, Part 3 question navigator & flagging,
 * countdown timers, localStorage history, and full post-exam review with audio + script + VI explanations.
 */
(function (global) {
  'use strict';

  const HISTORY_KEY = 'bjt_mock_history_v1';

  const BJT_LEVELS = [
    { level: 'J1+', min: 600, max: 800, color: '#0F766E', desc: 'Giao tiếp kinh doanh thành thạo ở mọi tình huống phức tạp.' },
    { level: 'J1',  min: 530, max: 599, color: '#0D9488', desc: 'Xử lý tốt phần lớn tình huống đàm phán, họp và văn bản công sở.' },
    { level: 'J2',  min: 420, max: 529, color: '#2563EB', desc: 'Đủ năng lực làm việc tại doanh nghiệp Nhật ở mức khá vững.' },
    { level: 'J3',  min: 320, max: 419, color: '#D97706', desc: 'Giao tiếp cơ bản trong môi trường công sở với tình huống quen thuộc.' },
    { level: 'J4',  min: 200, max: 319, color: '#EA580C', desc: 'Hiểu hạn chế các hội thoại và văn bản công việc đơn giản.' },
    { level: 'J5',  min: 0,   max: 199, color: '#DC2626', desc: 'Cần củng cố nền tảng kính ngữ, từ vựng thương mại và nghe hiểu.' }
  ];

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function cleanOptText(str) {
    const s = String(str == null ? '' : str).trim();
    const stripped = s.replace(/^[1-4][.．、)\s]+/, '').trim();
    return stripped || s;
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function pickN(arr, n) {
    return shuffle(arr).slice(0, Math.min(n, arr.length));
  }

  function fmtTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  function getBjtLevel(score) {
    return BJT_LEVELS.find(l => score >= l.min) || BJT_LEVELS[BJT_LEVELS.length - 1];
  }

  function injectStyles() {
    if (document.getElementById('bjt-mock-style')) return;
    const style = document.createElement('style');
    style.id = 'bjt-mock-style';
    style.textContent = `
      .bm-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 0.9rem; margin-bottom: 1.25rem; }
      .bm-card {
        background: var(--surface, #fff); border: 2px solid var(--manga-ink, #16161A); border-radius: 12px;
        padding: 1.05rem 1.1rem; box-shadow: 4px 4px 0 var(--manga-ink, #16161A);
        display: flex; flex-direction: column; justify-content: space-between; gap: 0.7rem;
        transition: transform 0.14s ease, box-shadow 0.14s ease;
      }
      .bm-card:hover { transform: translate(-2px, -2px); box-shadow: 6px 6px 0 #0F766E; border-color: #0F766E; }
      html[data-theme="dark"] .bm-card { border-color: rgba(245,242,235,0.28); box-shadow: 4px 4px 0 #000; }
      .bm-badge {
        display: inline-flex; align-items: center; gap: 0.3rem; font-size: 0.7rem; font-weight: 800;
        padding: 0.16rem 0.55rem; border-radius: 999px; background: rgba(15,118,110,0.12);
        color: #0F766E; border: 1px solid rgba(15,118,110,0.35);
      }
      html[data-theme="dark"] .bm-badge { background: rgba(45,212,191,0.15); color: #5EEAD4; border-color: rgba(94,234,212,0.35); }
      .bm-topbar {
        display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; flex-wrap: wrap;
        background: var(--surface, #fff); border: 2px solid var(--manga-ink, #16161A); border-radius: 12px;
        padding: 0.75rem 1rem; box-shadow: 4px 4px 0 var(--manga-ink, #16161A); margin-bottom: 0.9rem;
      }
      html[data-theme="dark"] .bm-topbar { border-color: rgba(245,242,235,0.28); box-shadow: 4px 4px 0 #000; }
      .bm-timer {
        font-family: var(--font-mono, monospace); font-size: 1rem; font-weight: 800;
        padding: 0.25rem 0.65rem; border-radius: 8px; border: 1.5px solid #0F766E;
        background: rgba(15,118,110,0.1); color: #0F766E;
      }
      .bm-timer.warn { border-color: #DC2626; background: rgba(220,38,38,0.12); color: #DC2626; }
      html[data-theme="dark"] .bm-timer { color: #5EEAD4; }
      .bm-box {
        background: var(--surface, #fff); border: 2px solid var(--manga-ink, #16161A); border-radius: 12px;
        padding: 1.25rem 1.35rem; box-shadow: 5px 5px 0 var(--manga-ink, #16161A); margin-bottom: 0.9rem;
      }
      html[data-theme="dark"] .bm-box { border-color: rgba(245,242,235,0.28); box-shadow: 5px 5px 0 #000; }
      .bm-passage {
        font-family: var(--font-jp, 'Noto Sans JP', sans-serif); font-size: 0.96rem; line-height: 1.85;
        white-space: pre-wrap; padding: 0.95rem 1.05rem; border-radius: 10px;
        background: var(--bg-soft, rgba(0,0,0,0.03)); border: 1.5px solid var(--border);
        margin-bottom: 0.9rem; max-height: 360px; overflow-y: auto;
      }
      .bm-img {
        display: block; max-width: 100%; max-height: 380px; margin: 0.65rem auto;
        border-radius: 8px; border: 1.5px solid var(--border); cursor: zoom-in; background: #fff;
      }
      .bm-yt-wrap {
        position: relative; width: 100%; max-width: 640px; aspect-ratio: 16 / 9;
        margin: 0.65rem auto 0.9rem; border-radius: 10px; overflow: hidden;
        border: 2px solid var(--manga-ink, #16161A); background: #000;
      }
      .bm-yt-wrap iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; }
      .bm-audio-bar {
        display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap;
        padding: 0.7rem 0.9rem; border-radius: 10px; border: 1.5px solid rgba(15,118,110,0.4);
        background: rgba(15,118,110,0.06); margin-bottom: 0.85rem;
      }
      .bm-opt {
        display: flex; align-items: center; gap: 0.75rem; width: 100%; padding: 0.82rem 1rem;
        border: 2px solid var(--manga-ink, #16161A); border-radius: 10px;
        background: var(--surface, #fff); color: var(--text);
        font-family: var(--font-jp, 'Noto Sans JP', sans-serif); font-size: 0.96rem; font-weight: 600;
        text-align: left; cursor: pointer; box-shadow: 3px 3px 0 rgba(22,22,26,0.14);
        transition: transform 0.12s ease, border-color 0.12s ease, background 0.12s ease;
      }
      .bm-opt:hover { transform: translate(-2px, -2px); border-color: #0F766E; }
      .bm-opt.selected { border-color: #0F766E; background: rgba(15,118,110,0.14); box-shadow: 4px 4px 0 #0F766E; }
      html[data-theme="dark"] .bm-opt { border-color: rgba(245,242,235,0.28); }
      html[data-theme="dark"] .bm-opt.selected { border-color: #2DD4BF; background: rgba(45,212,191,0.18); }
      .bm-key {
        width: 26px; height: 26px; border-radius: 6px; border: 1.5px solid currentColor;
        display: inline-flex; align-items: center; justify-content: center;
        font-family: var(--font-mono, monospace); font-size: 0.78rem; font-weight: 800; flex-shrink: 0;
      }
      .bm-nav-grid {
        display: grid; grid-template-columns: repeat(auto-fill, minmax(38px, 1fr)); gap: 0.35rem;
        margin-top: 0.75rem; padding-top: 0.75rem; border-top: 1px dashed var(--border);
      }
      .bm-nav-cell {
        position: relative; height: 34px; border-radius: 7px; border: 1.5px solid var(--border);
        background: var(--surface, #fff); color: var(--text); font-family: var(--font-mono, monospace);
        font-size: 0.78rem; font-weight: 700; cursor: pointer;
      }
      .bm-nav-cell.answered { background: rgba(15,118,110,0.16); border-color: #0F766E; color: #0F766E; }
      .bm-nav-cell.current { outline: 2px solid #0F766E; outline-offset: 1px; font-weight: 900; }
      .bm-nav-cell.flagged::after {
        content: ''; position: absolute; top: 3px; right: 3px; width: 7px; height: 7px;
        border-radius: 50%; background: #DC2626;
      }
      .bm-score-hero {
        display: flex; align-items: center; justify-content: space-between; gap: 1.25rem; flex-wrap: wrap;
        background: var(--surface, #fff); border: 2px solid var(--manga-ink, #16161A); border-radius: 14px;
        padding: 1.4rem 1.5rem; box-shadow: 6px 6px 0 var(--manga-ink, #16161A); margin-bottom: 1rem;
      }
      .bm-level-pill {
        display: inline-flex; align-items: center; justify-content: center;
        font-size: 1.85rem; font-weight: 900; padding: 0.45rem 1.1rem; border-radius: 12px;
        color: #fff; border: 2px solid #16161A; box-shadow: 4px 4px 0 #16161A;
      }
      .bm-bar-bg { height: 10px; border-radius: 999px; background: var(--bg-soft, rgba(0,0,0,0.08)); overflow: hidden; margin-top: 0.35rem; }
      .bm-bar-fill { height: 100%; border-radius: 999px; background: #0F766E; transition: width 0.35s ease; }
      .bm-rev-card {
        background: var(--surface, #fff); border: 2px solid var(--manga-ink, #16161A); border-left-width: 5px;
        border-radius: 10px; padding: 1rem 1.1rem; margin-bottom: 0.75rem;
      }
      .bm-rev-card.ok { border-left-color: #16A34A; }
      .bm-rev-card.ng { border-left-color: #DC2626; }
      .bm-zoom-overlay {
        position: fixed; inset: 0; z-index: 9999; background: rgba(0,0,0,0.82);
        display: flex; align-items: center; justify-content: center; padding: 1.5rem; cursor: zoom-out;
      }
      .bm-zoom-overlay img { max-width: 96vw; max-height: 92vh; border-radius: 10px; background: #fff; }
    `;
    document.head.appendChild(style);
  }

  class BjtMockExam {
    constructor(bjtWorkspace) {
      this.ws = bjtWorkspace;
      this.strictMode = true; // true = 1-play CBT lock, false = practice replay
      this.kankenData = null;
      this.kankenQ4Data = null;
      this.kankenQ6Data = null;
      this.cbt5Data = null;
      this.exam = null;
      this.timerId = null;
      this.audioEl = null;
      this.reviewFilter = 'wrong'; // 'wrong' | 'all' | 'p1' | 'p2' | 'p3'
      this._bindKeys();
    }

    _bindKeys() {
      document.addEventListener('keydown', (e) => {
        if (!this.exam || this.exam.phase !== 'running') return;
        if (this.ws.subView !== 'mock' || this.ws.app.currentView !== 'bjt') return;
        const tag = (e.target && e.target.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
        if (e.key >= '1' && e.key <= '4') {
          e.preventDefault();
          this.selectOption(parseInt(e.key, 10) - 1);
        } else if (e.key === 'Enter') {
          e.preventDefault();
          this.nextQuestion();
        }
      });
    }

    _getHistory() {
      try {
        const raw = localStorage.getItem(HISTORY_KEY);
        return raw ? JSON.parse(raw) : [];
      } catch (e) {
        return [];
      }
    }

    _saveHistory(entry) {
      const list = this._getHistory();
      list.unshift(entry);
      localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, 20)));
    }

    stopAll() {
      if (this.timerId) {
        clearInterval(this.timerId);
        this.timerId = null;
      }
      if (this.audioEl) {
        try { this.audioEl.pause(); this.audioEl.src = ''; } catch (e) {}
        this.audioEl = null;
      }
    }

    async openHome() {
      injectStyles();
      const body = document.getElementById('bjt-mock-body');
      if (!body) return;
      if (this.exam) {
        this.render();
        return;
      }
      body.innerHTML = '<div style="text-align:center; padding:2.5rem; color:var(--text-muted);">Đang tải ngân hàng đề thi thử BJT (701 câu)...</div>';
      const loadKanken = this.kankenData
        ? Promise.resolve(true)
        : fetch('/data/bjt-kanken-official.json?v=1').then(r => r.ok ? r.json() : null).then(d => { this.kankenData = d; return !!d; }).catch(() => false);
      const loadQ4 = this.kankenQ4Data
        ? Promise.resolve(true)
        : fetch('/data/bjt-kanken-q4.json?v=1').then(r => r.ok ? r.json() : null).then(d => { this.kankenQ4Data = d; return !!d; }).catch(() => false);
      const loadQ6 = this.kankenQ6Data
        ? Promise.resolve(true)
        : fetch('/data/bjt-kanken-q6.json?v=1').then(r => r.ok ? r.json() : null).then(d => { this.kankenQ6Data = d; return !!d; }).catch(() => false);
      const loadCbt5 = this.cbt5Data
        ? Promise.resolve(true)
        : fetch('/data/bjt-cbt5.json?v=2').then(r => r.ok ? r.json() : null).then(d => { this.cbt5Data = d; return !!d; }).catch(() => false);
      const [ok1, ok2] = await Promise.all([this.ws.ensureDataLoaded(), this.ws.ensureChoukaiLoaded(), loadKanken, loadQ4, loadQ6, loadCbt5]);
      if (!ok1 || !ok2) {
        body.innerHTML = '<div style="text-align:center; padding:2rem; color:var(--danger);">Không thể tải đủ dữ liệu đề thi BJT. Vui lòng thử lại.</div>';
        return;
      }
      this.renderHome();
    }

    setStrictMode(val) {
      this.strictMode = !!val;
      this.renderHome();
    }

    renderHome() {
      injectStyles();
      const body = document.getElementById('bjt-mock-body');
      if (!body) return;
      const hist = this._getHistory();
      const bestByPreset = {};
      hist.forEach(h => {
        if (!h.preset) return;
        if (!bestByPreset[h.preset] || h.score > bestByPreset[h.preset].score) {
          bestByPreset[h.preset] = h;
        }
      });

      const fixedExams = [
        {
          id: 'cbt1',
          tag: 'ĐỀ CỐ ĐỊNH #1 · 80 CÂU · 105 PHÚT',
          title: '📘 Đề chuẩn CBT #1 (MCBooks)',
          sub: '第1部 聴解 25 câu (45p) · 第2部 聴読解 25 câu (30p) · 第3部 読解 30 câu (30p)'
        },
        {
          id: 'cbt2',
          tag: 'ĐỀ CỐ ĐỊNH #2 · 80 CÂU · 105 PHÚT',
          title: '📕 Đề chuẩn CBT #2 (Quyển Đỏ 赤本)',
          sub: '第1部 聴解 25 câu (45p) · 第2部 聴読解 25 câu (30p) · 第3部 読解 30 câu (30p)'
        },
        {
          id: 'cbt3',
          tag: 'ĐỀ CỐ ĐỊNH #3 · 80 CÂU · 105 PHÚT',
          title: '📒 Đề chuẩn CBT #3 (Quyển Vàng · Tập A)',
          sub: '第1部 聴解 25 câu (45p) · 第2部 聴読解 25 câu (30p) · 第3部 読解 30 câu (30p)'
        },
        {
          id: 'cbt4',
          tag: 'ĐỀ CỐ ĐỊNH #4 · 80 CÂU · 105 PHÚT',
          title: '📙 Đề chuẩn CBT #4 (Quyển Vàng · Tập B)',
          sub: '第1部 聴解 25 câu (45p) · 第2部 聴読解 25 câu (30p) · 第3部 読解 30 câu (30p)'
        }
      ];
      if (this.cbt5Data && Array.isArray(this.cbt5Data.questions) && this.cbt5Data.questions.length === 80) {
        fixedExams.unshift({
          id: 'cbt5',
          tag: 'BIÊN SOẠN MỚI · 80 CÂU · 105 PHÚT · AUDIO NEURAL',
          title: '🌟 Đề chuẩn CBT #5 (Biên soạn mới · J2–J1+)',
          sub: '80 câu mới · Audio hội thoại Nam/Nữ Neural · 第1部 25c (45p) · 第2部 25c (30p) · 第3部 30c (30p)'
        });
      }
      if (this.kankenQ6Data && Array.isArray(this.kankenQ6Data.questions) && this.kankenQ6Data.questions.length === 100) {
        fixedExams.unshift({
          id: 'kanken_q6',
          tag: '🏛️ CHÍNH THỨC KANKEN #2 · 100 CÂU · AUDIO CD GỐC',
          title: '🏛️ Đề Chính Thức Kanken #2 (100 câu gốc)',
          sub: 'BJT公式模擬テスト＆ガイド bản 100 câu · CD gốc · 第1部 35c (45p) · 第2部 30c (30p) · 第3部 35c (45p)'
        });
      }
      if (this.kankenQ4Data && Array.isArray(this.kankenQ4Data.questions) && this.kankenQ4Data.questions.length === 80) {
        fixedExams.unshift({
          id: 'kanken_q4',
          tag: '🏛️ CHÍNH THỨC KANKEN #1 · 80 CÂU CBT · AUDIO CD GỐC',
          title: '🏆 Đề Chính Thức Kanken #1 (Bản CBT 80 câu)',
          sub: 'BJT公式模擬テスト＆ガイド bản CBT mới nhất · CD gốc · 第1部 25c (45p) · 第2部 25c (30p) · 第3部 30c (30p)'
        });
      }

      body.innerHTML = `
        <div class="it-hero" style="margin-bottom:1rem;">
          <span class="bjt-manga-ribbon" aria-hidden="true">模擬試験</span>
          <div>
            <div class="it-hero-title">Phòng thi thử BJT CBT — 4 Đề Chuẩn (80 câu · 0–800 điểm)</div>
            <div class="it-hero-sub">
              4 đề cố định tách riêng hoàn toàn (<strong>320 câu không trùng lặp</strong>) theo đúng format thi thật CBT của Kanken / Pearson VUE: <strong>第1部 聴解 (25c · 45p)</strong> → <strong>第2部 聴読解 (25c · 30p)</strong> → <strong>第3部 読解 (30c · 30p)</strong>, chấm điểm quy đổi <strong>0–800 (J5 → J1+)</strong>.
            </div>
          </div>
        </div>

        <div style="display:flex; align-items:center; gap:0.5rem; flex-wrap:wrap; margin-bottom:1rem;">
          <span style="font-size:0.84rem; font-weight:700; color:var(--text-muted);">Quy tắc phát Audio (第1部・第2部):</span>
          <button class="it-pill-btn ${this.strictMode ? 'active' : ''}" onclick="app.bjtWorkspace.mockExam.setStrictMode(true)">🔒 Chuẩn CBT thật (1 lượt nghe duy nhất)</button>
          <button class="it-pill-btn ${!this.strictMode ? 'active' : ''}" onclick="app.bjtWorkspace.mockExam.setStrictMode(false)">🔓 Chế độ luyện tập (nghe lại tự do)</button>
        </div>

        ${this.kankenData && Array.isArray(this.kankenData.questions) && this.kankenData.questions.length ? (() => {
          const kb = bestByPreset['kanken24'];
          const klv = kb ? getBjtLevel(kb.score) : null;
          return `
            <div class="bm-box" style="border-color:#0F766E; background:linear-gradient(135deg, rgba(15,118,110,0.08), var(--surface, #fff)); margin-bottom:1rem;">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:0.85rem; flex-wrap:wrap;">
                <div style="flex:1; min-width:240px;">
                  <div style="display:flex; align-items:center; gap:0.5rem; flex-wrap:wrap;">
                    <span class="bm-badge" style="background:#0F766E; color:#fff; border-color:#0F766E;">🏛️ MỚI 100% · CHÍNH THỨC KANKEN</span>
                    ${kb ? `<span style="font-family:var(--font-mono); font-size:0.78rem; font-weight:800; color:${klv.color};">${kb.score}/800 (${klv.level})</span>` : `<span style="font-size:0.76rem; color:var(--text-muted);">Chưa thi</span>`}
                  </div>
                  <div style="font-size:1.08rem; font-weight:800; margin-top:0.35rem;">🏛️ Đề mẫu chính thức BJT Kanken (24 câu · 45 phút)</div>
                  <div style="font-size:0.82rem; color:var(--text-muted); margin-top:0.2rem; line-height:1.5;">
                    Trích trực tiếp từ trang chủ <strong>kanken.or.jp/bjt</strong> (hoàn toàn mới, không trùng 417 câu cũ): <strong>第1部 聴解 8 câu</strong> (video CBT thật) · <strong>第2部 聴読解 8 câu</strong> (video CBT thật) · <strong>第3部 読解 8 câu</strong> (màn hình CBT thật) kèm giải thích chính thức dịch tiếng Việt.
                  </div>
                </div>
                <button class="btn btn-primary" onclick="app.bjtWorkspace.mockExam.startExam('kanken24')">${kb ? 'Thi lại Đề Kanken →' : 'Làm Đề Kanken (24 câu) →'}</button>
              </div>
            </div>
          `;
        })() : ''}

        <div class="bm-grid">
          ${fixedExams.map(ex => {
            const best = bestByPreset[ex.id];
            const bestLv = best ? getBjtLevel(best.score) : null;
            return `
              <div class="bm-card">
                <div>
                  <div style="display:flex; justify-content:space-between; align-items:center; gap:0.4rem; flex-wrap:wrap;">
                    <span class="bm-badge">${ex.tag}</span>
                    ${best ? `<span style="font-family:var(--font-mono); font-size:0.76rem; font-weight:800; color:${bestLv.color};">${best.score}/800 (${bestLv.level})</span>` : `<span style="font-size:0.74rem; color:var(--text-muted);">Chưa thi</span>`}
                  </div>
                  <div style="font-size:1.06rem; font-weight:800; margin-top:0.45rem;">${ex.title}</div>
                  <div style="font-size:0.81rem; color:var(--text-muted); margin-top:0.3rem; line-height:1.55;">${ex.sub}</div>
                </div>
                <button class="btn btn-primary" style="justify-content:center;" onclick="app.bjtWorkspace.mockExam.startExam('${ex.id}')">${best ? 'Thi lại đề này →' : 'Bắt đầu thi →'}</button>
              </div>
            `;
          }).join('')}
        </div>

        <div class="bm-box" style="padding:0.9rem 1.05rem; margin-bottom:1.1rem;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:0.65rem; flex-wrap:wrap;">
            <div>
              <strong style="font-size:0.92rem;">🎲 Chế độ trộn ngẫu nhiên (từ toàn kho 417 câu)</strong>
              <div style="font-size:0.8rem; color:var(--text-muted); margin-top:0.15rem;">Sinh đề mới mỗi lần bấm để luyện phản xạ hoặc test nhanh buổi tối.</div>
            </div>
            <div style="display:flex; gap:0.5rem; flex-wrap:wrap;">
              <button class="btn btn-sm" onclick="app.bjtWorkspace.mockExam.startExam('cbt80')">🎯 Trộn CBT 80 câu (105p)</button>
              <button class="btn btn-sm" onclick="app.bjtWorkspace.mockExam.startExam('mini40')">⚡ Rút gọn 40 câu (50p)</button>
            </div>
          </div>
        </div>

        ${hist.length > 0 ? `
          <div class="bm-box">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.65rem;">
              <strong style="font-size:0.98rem;">📊 Lịch sử thi thử gần đây (${hist.length})</strong>
              <button class="btn btn-sm" onclick="app.bjtWorkspace.mockExam.clearHistory()">Xóa lịch sử</button>
            </div>
            <div style="display:flex; flex-direction:column; gap:0.45rem;">
              ${hist.slice(0, 8).map(h => {
                const lv = getBjtLevel(h.score);
                return `
                  <div style="display:flex; justify-content:space-between; align-items:center; gap:0.75rem; flex-wrap:wrap; padding:0.55rem 0.75rem; border-radius:8px; border:1px solid var(--border); font-size:0.83rem;">
                    <div>
                      <strong>${esc(h.title)}</strong>
                      <span style="color:var(--text-muted); margin-left:0.45rem;">${esc(h.date)}</span>
                    </div>
                    <div style="display:flex; align-items:center; gap:0.65rem; flex-wrap:wrap;">
                      <span style="color:var(--text-muted);">聴解 ${h.p1.ok}/${h.p1.tot} · 聴読解 ${h.p2.ok}/${h.p2.tot} · 読解 ${h.p3.ok}/${h.p3.tot}</span>
                      <strong style="font-family:var(--font-mono); color:${lv.color};">${h.score}/800 (${lv.level})</strong>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        ` : ''}
      `;
    }

    clearHistory() {
      localStorage.removeItem(HISTORY_KEY);
      this.renderHome();
    }

    _buildParts(preset) {
      const chAll = (this.ws.choukaiData && this.ws.choukaiData.questions) || [];
      const dkAll = (this.ws.data && this.ws.data.dokkai) || [];

      const byC = (src, sec) => chAll.filter(q => (!src || q.source === src) && q.section === sec);
      const byD = (src, sec) => dkAll.filter(q => (!src || q.source === src) && q.section === sec);

      let title = '';
      let p1 = [], p2 = [], p3 = [];
      let t1 = 45 * 60, t2 = 30 * 60, t3 = 30 * 60;

      if (preset === 'kanken24') {
        const kq = (this.kankenData && this.kankenData.questions) || [];
        title = 'Đề mẫu chính thức Kanken (24 câu)';
        p1 = kq.filter(q => q.part === 1);
        p2 = kq.filter(q => q.part === 2);
        p3 = kq.filter(q => q.part === 3);
        t1 = 15 * 60; t2 = 15 * 60; t3 = 15 * 60;
      } else if (preset === 'kanken_q4') {
        const q4 = (this.kankenQ4Data && this.kankenQ4Data.questions) || [];
        title = 'Đề Chính Thức Kanken #1 (Bản CBT 80 câu)';
        p1 = q4.filter(q => q.part === 1);
        p2 = q4.filter(q => q.part === 2);
        p3 = q4.filter(q => q.part === 3);
        t1 = 45 * 60; t2 = 30 * 60; t3 = 30 * 60;
      } else if (preset === 'kanken_q6') {
        const q6 = (this.kankenQ6Data && this.kankenQ6Data.questions) || [];
        title = 'Đề Chính Thức Kanken #2 (100 câu gốc)';
        p1 = q6.filter(q => q.part === 1);
        p2 = q6.filter(q => q.part === 2);
        p3 = q6.filter(q => q.part === 3);
        t1 = 45 * 60; t2 = 30 * 60; t3 = 45 * 60;
      } else if (preset === 'cbt5') {
        const q5 = (this.cbt5Data && this.cbt5Data.questions) || [];
        title = 'Đề chuẩn CBT #5 (Biên soạn mới · 80 câu)';
        p1 = q5.filter(q => q.part === 1);
        p2 = q5.filter(q => q.part === 2);
        p3 = q5.filter(q => q.part === 3);
        t1 = 45 * 60; t2 = 30 * 60; t3 = 30 * 60;
      } else if (preset === 'cbt1') {
        title = 'Đề chuẩn CBT #1 (MCBooks · 80 câu)';
        p1 = [...byC('mcbooks', 'p1_s1').slice(0, 5), ...byC('mcbooks', 'p1_s2').slice(0, 8), ...byC('mcbooks', 'p1_s3').slice(0, 12)];
        p2 = [...byC('mcbooks', 'p2_s1').slice(0, 13), ...byC('mcbooks', 'p2_s2').slice(0, 12)];
        p3 = [...byD('mcbooks', 'vocab').slice(0, 10), ...byD('mcbooks', 'expression').slice(0, 10), ...byD('mcbooks', 'document').slice(0, 10)];
        t1 = 45 * 60; t2 = 30 * 60; t3 = 30 * 60;
      } else if (preset === 'cbt2') {
        title = 'Đề chuẩn CBT #2 (Quyển Đỏ · 80 câu)';
        p1 = [...byC('redbook', 'p1_s1').slice(0, 5), ...byC('redbook', 'p1_s2').slice(0, 8), ...byC('redbook', 'p1_s3').slice(0, 12)];
        p2 = [...byC('redbook', 'p2_s1').slice(0, 13), ...byC('redbook', 'p2_s2').slice(0, 12)];
        p3 = [...byD('redbook', 'vocab').slice(0, 10), ...byD('redbook', 'expression').slice(0, 10), ...byD('redbook', 'document').slice(0, 10)];
        t1 = 45 * 60; t2 = 30 * 60; t3 = 30 * 60;
      } else if (preset === 'cbt3') {
        title = 'Đề chuẩn CBT #3 (Quyển Vàng A · 80 câu)';
        p1 = [...byC('yellowbook', 'p1_s1').slice(0, 5), ...byC('yellowbook', 'p1_s2').slice(0, 8), ...byC('yellowbook', 'p1_s3').slice(0, 12)];
        p2 = [...byC('yellowbook', 'p2_s1').slice(0, 13), ...byC('yellowbook', 'p2_s2').slice(0, 12)];
        p3 = [...byD('jitsuryoku', 'vocab').slice(0, 10), ...byD('jitsuryoku', 'expression').slice(0, 10), ...byD('jitsuryoku', 'document').slice(0, 10)];
        t1 = 45 * 60; t2 = 30 * 60; t3 = 30 * 60;
      } else if (preset === 'cbt4') {
        title = 'Đề chuẩn CBT #4 (Quyển Vàng B · 80 câu)';
        p1 = [
          ...byC('yellowbook', 'p1_s1').slice(5, 10),
          ...byC('yellowbook', 'p1_s2').slice(8, 12),
          ...byC('mcbooks', 'p1_s2').slice(8, 10),
          ...byC('redbook', 'p1_s2').slice(8, 10),
          ...byC('yellowbook', 'p1_s3').slice(12, 24)
        ];
        p2 = [...byC('yellowbook', 'p2_s1').slice(13, 26), ...byC('yellowbook', 'p2_s2').slice(12, 24)];
        p3 = [...byD('jitsuryoku', 'vocab').slice(10, 20), ...byD('jitsuryoku', 'expression').slice(10, 20), ...byD('jitsuryoku', 'document').slice(10, 20)];
        t1 = 45 * 60; t2 = 30 * 60; t3 = 30 * 60;
      } else if (preset === 'mini40') {
        title = 'Đề rút gọn CBT (40 câu)';
        p1 = [...pickN(byC(null, 'p1_s1'), 3), ...pickN(byC(null, 'p1_s2'), 4), ...pickN(byC(null, 'p1_s3'), 5)];
        p2 = [...pickN(byC(null, 'p2_s1'), 6), ...pickN(byC(null, 'p2_s2'), 6)];
        p3 = [...pickN(byD(null, 'vocab'), 5), ...pickN(byD(null, 'expression'), 5), ...pickN(byD(null, 'document'), 6)];
        t1 = 20 * 60; t2 = 15 * 60; t3 = 15 * 60;
      } else {
        title = 'Đề chuẩn CBT Kanken (80 câu)';
        p1 = [...pickN(byC(null, 'p1_s1'), 5), ...pickN(byC(null, 'p1_s2'), 10), ...pickN(byC(null, 'p1_s3'), 10)];
        p2 = [...pickN(byC(null, 'p2_s1'), 15), ...pickN(byC(null, 'p2_s2'), 10)];
        p3 = [...pickN(byD(null, 'vocab'), 10), ...pickN(byD(null, 'expression'), 10), ...pickN(byD(null, 'document'), 10)];
        t1 = 45 * 60; t2 = 30 * 60; t3 = 30 * 60;
      }

      return {
        title,
        parts: [
          { key: 'p1', labelJp: '第1部 · 聴解', labelVi: 'Nghe hiểu', type: 'listening', durationSec: t1, questions: p1 },
          { key: 'p2', labelJp: '第2部 · 聴読解', labelVi: 'Nghe đọc hiểu', type: 'listening', durationSec: t2, questions: p2 },
          { key: 'p3', labelJp: '第3部 · 読解', labelVi: 'Đọc hiểu', type: 'reading', durationSec: t3, questions: p3 }
        ]
      };
    }

    startExam(preset) {
      this.stopAll();
      const built = this._buildParts(preset);
      this.exam = {
        preset,
        title: built.title,
        parts: built.parts,
        partIdx: 0,
        qIdx: 0,
        phase: 'intermission', // 'intermission' | 'running' | 'result'
        answers: {},  // { "<partKey>:<qIdx>": optionIndex }
        flags: {},    // { "<partKey>:<qIdx>": true }
        played: {},   // { "<partKey>:<qIdx>": count }
        remainingSec: built.parts[0].durationSec,
        showNav: false,
        scoreSummary: null
      };
      this.reviewFilter = 'wrong';
      this.render();
    }

    exitExam() {
      if (this.exam && this.exam.phase !== 'result') {
        if (!confirm('Thoát bài thi thử hiện tại? Tiến độ bài đang làm sẽ không được lưu.')) return;
      }
      this.stopAll();
      this.exam = null;
      this.renderHome();
    }

    beginCurrentPart() {
      if (!this.exam) return;
      const part = this.exam.parts[this.exam.partIdx];
      this.exam.phase = 'running';
      this.exam.qIdx = 0;
      this.exam.remainingSec = part.durationSec;
      this.exam.showNav = false;
      this._startTimer();
      this.render();
    }

    _startTimer() {
      this.stopAll();
      this.timerId = setInterval(() => {
        if (!this.exam || this.exam.phase !== 'running') return;
        this.exam.remainingSec--;
        const el = document.getElementById('bm-timer-val');
        if (el) {
          el.textContent = fmtTime(this.exam.remainingSec);
          if (this.exam.remainingSec <= 180) el.classList.add('warn');
        }
        if (this.exam.remainingSec <= 0) {
          this.finishCurrentPart(true);
        }
      }, 1000);
    }

    _qKey(partIdx, qIdx) {
      return `${this.exam.parts[partIdx].key}:${qIdx}`;
    }

    selectOption(optIdx) {
      if (!this.exam || this.exam.phase !== 'running') return;
      const key = this._qKey(this.exam.partIdx, this.exam.qIdx);
      this.exam.answers[key] = optIdx;
      for (let i = 0; i < 4; i++) {
        const b = document.getElementById(`bm-opt-${i}`);
        if (b) b.classList.toggle('selected', i === optIdx);
      }
      const cell = document.getElementById(`bm-nav-${this.exam.qIdx}`);
      if (cell) cell.classList.add('answered');
    }

    toggleFlag() {
      if (!this.exam || this.exam.phase !== 'running') return;
      const key = this._qKey(this.exam.partIdx, this.exam.qIdx);
      this.exam.flags[key] = !this.exam.flags[key];
      this.render();
    }

    toggleNav() {
      if (!this.exam) return;
      this.exam.showNav = !this.exam.showNav;
      this.render();
    }

    jumpToQuestion(idx) {
      if (!this.exam || this.exam.phase !== 'running') return;
      const part = this.exam.parts[this.exam.partIdx];
      if (part.type !== 'reading') return;
      if (idx < 0 || idx >= part.questions.length) return;
      this.exam.qIdx = idx;
      this.render();
    }

    prevQuestion() {
      if (!this.exam || this.exam.phase !== 'running') return;
      const part = this.exam.parts[this.exam.partIdx];
      if (part.type !== 'reading' || this.exam.qIdx <= 0) return;
      this.exam.qIdx--;
      this.render();
    }

    nextQuestion() {
      if (!this.exam || this.exam.phase !== 'running') return;
      const part = this.exam.parts[this.exam.partIdx];
      if (this.audioEl) {
        try { this.audioEl.pause(); } catch (e) {}
      }
      if (this.exam.qIdx < part.questions.length - 1) {
        this.exam.qIdx++;
        this.render();
      } else {
        this.finishCurrentPart(false);
      }
    }

    finishCurrentPart(autoTimeout) {
      if (!this.exam) return;
      const part = this.exam.parts[this.exam.partIdx];
      if (!autoTimeout && part.type === 'reading') {
        const unanswered = part.questions.filter((_, i) => this.exam.answers[this._qKey(this.exam.partIdx, i)] === undefined).length;
        const msg = unanswered > 0
          ? `Bạn còn ${unanswered} câu chưa chọn ở 第3部 読解. Nộp bài thi ngay?`
          : 'Bạn đã làm đủ các câu ở 第3部 読解. Nộp bài thi và xem điểm BJT?';
        if (!confirm(msg)) return;
      }
      this.stopAll();
      if (this.exam.partIdx < this.exam.parts.length - 1) {
        this.exam.partIdx++;
        this.exam.qIdx = 0;
        this.exam.phase = 'intermission';
        this.exam.remainingSec = this.exam.parts[this.exam.partIdx].durationSec;
        this.render();
      } else {
        this._gradeExam();
      }
    }

    playCurrentAudio() {
      if (!this.exam || this.exam.phase !== 'running') return;
      const part = this.exam.parts[this.exam.partIdx];
      const q = part.questions[this.exam.qIdx];
      if (!q || !q.audioUrl) return;
      const key = this._qKey(this.exam.partIdx, this.exam.qIdx);
      const count = this.exam.played[key] || 0;
      if (this.strictMode && count >= 1) return;

      if (this.audioEl) {
        try { this.audioEl.pause(); this.audioEl.src = ''; } catch (e) {}
      }
      const btn = document.getElementById('bm-audio-btn');
      const status = document.getElementById('bm-audio-status');
      this.audioEl = new Audio(q.audioUrl);
      this.exam.played[key] = count + 1;
      if (btn) {
        btn.disabled = true;
        btn.textContent = '🔊 Đang phát Audio...';
      }
      if (status) status.textContent = 'Đang phát (vui lòng lắng nghe kỹ)...';

      this.audioEl.onended = () => {
        if (status) status.textContent = this.strictMode ? 'Đã phát xong 1/1 lượt (chuẩn CBT).' : `Đã phát xong (lượt ${this.exam.played[key]}).`;
        if (btn) {
          if (this.strictMode) {
            btn.disabled = true;
            btn.textContent = '🔒 Đã dùng 1/1 lượt nghe';
          } else {
            btn.disabled = false;
            btn.textContent = '🔊 Nghe lại Audio';
          }
        }
      };
      this.audioEl.onerror = () => {
        if (status) status.textContent = 'Không tải được file Audio. Thử lại.';
        this.exam.played[key] = Math.max(0, (this.exam.played[key] || 1) - 1);
        if (btn) { btn.disabled = false; btn.textContent = '🔊 Phát Audio'; }
      };
      this.audioEl.play().catch(() => {
        this.exam.played[key] = Math.max(0, (this.exam.played[key] || 1) - 1);
        if (btn) { btn.disabled = false; btn.textContent = '🔊 Phát Audio'; }
      });
    }

    playReviewAudio(url) {
      if (!url) return;
      if (this.audioEl) {
        try { this.audioEl.pause(); this.audioEl.src = ''; } catch (e) {}
      }
      this.audioEl = new Audio(url);
      this.audioEl.play().catch(() => {});
    }

    zoomImage(url) {
      const ov = document.createElement('div');
      ov.className = 'bm-zoom-overlay';
      ov.innerHTML = `<img src="${esc(url)}" alt="Phóng to">`;
      ov.onclick = () => ov.remove();
      document.body.appendChild(ov);
    }

    _gradeExam() {
      const ex = this.exam;
      const stats = ex.parts.map((part, pIdx) => {
        let ok = 0;
        part.questions.forEach((q, qIdx) => {
          const picked = ex.answers[this._qKey(pIdx, qIdx)];
          if (picked === q.answerIndex) ok++;
        });
        const tot = part.questions.length || 1;
        return { key: part.key, labelJp: part.labelJp, labelVi: part.labelVi, ok, tot, pct: ok / tot };
      });
      // Weighted BJT 0-800 scaled score: Part 1 (35%) + Part 2 (30%) + Part 3 (35%)
      const weighted = stats[0].pct * 0.35 + stats[1].pct * 0.30 + stats[2].pct * 0.35;
      const score = Math.round(weighted * 800);
      const totalOk = stats.reduce((s, x) => s + x.ok, 0);
      const totalQ = stats.reduce((s, x) => s + x.tot, 0);

      ex.scoreSummary = { score, level: getBjtLevel(score), stats, totalOk, totalQ };
      ex.phase = 'result';

      const now = new Date();
      const dateStr = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      this._saveHistory({
        preset: ex.preset,
        title: ex.title,
        date: dateStr,
        score,
        p1: { ok: stats[0].ok, tot: stats[0].tot },
        p2: { ok: stats[1].ok, tot: stats[1].tot },
        p3: { ok: stats[2].ok, tot: stats[2].tot }
      });
      this.render();
    }

    setReviewFilter(f) {
      this.reviewFilter = f;
      this.render();
    }

    render() {
      injectStyles();
      const body = document.getElementById('bjt-mock-body');
      if (!body) return;
      if (!this.exam) {
        this.renderHome();
        return;
      }
      if (this.exam.phase === 'intermission') {
        this._renderIntermission(body);
      } else if (this.exam.phase === 'running') {
        this._renderRunning(body);
      } else {
        this._renderResult(body);
      }
    }

    _renderIntermission(body) {
      const ex = this.exam;
      const part = ex.parts[ex.partIdx];
      const mins = Math.round(part.durationSec / 60);
      const ruleText = part.type === 'listening'
        ? (this.strictMode
          ? 'Phần Nghe theo luật CBT thật: mỗi câu chỉ được phát Audio <strong>1 lượt duy nhất</strong> và không quay lại câu trước.'
          : 'Đang bật chế độ Luyện tập: bạn có thể nghe lại Audio nếu cần, sau đó bấm Câu tiếp theo.')
        : 'Phần Đọc hiểu: bạn có thể <strong>chuyển tự do giữa các câu</strong>, <strong>gắn cờ 🚩</strong> câu phân vân và kiểm tra lại trước khi nộp bài.';

      body.innerHTML = `
        <div class="bm-box" style="max-width:620px; margin:1.25rem auto; text-align:center; padding:2rem 1.5rem;">
          <span class="bm-badge">${esc(ex.title)} · PHẦN ${ex.partIdx + 1} / 3</span>
          <h2 style="font-family:var(--font-jp); font-size:1.65rem; font-weight:900; margin:0.75rem 0 0.35rem;">${esc(part.labelJp)}</h2>
          <div style="font-size:0.95rem; font-weight:700; color:var(--accent); margin-bottom:1rem;">${esc(part.labelVi)} · ${part.questions.length} câu · ${mins} phút</div>
          <p style="font-size:0.88rem; color:var(--text-muted); line-height:1.65; margin-bottom:1.4rem;">${ruleText}</p>
          <div style="display:flex; justify-content:center; gap:0.75rem; flex-wrap:wrap;">
            <button class="btn" onclick="app.bjtWorkspace.mockExam.exitExam()">← Thoát về sảnh</button>
            <button class="btn btn-primary" onclick="app.bjtWorkspace.mockExam.beginCurrentPart()">Bắt đầu ${esc(part.labelJp)} →</button>
          </div>
        </div>
      `;
    }

    _renderRunning(body) {
      const ex = this.exam;
      const part = ex.parts[ex.partIdx];
      const q = part.questions[ex.qIdx];
      const key = this._qKey(ex.partIdx, ex.qIdx);
      const picked = ex.answers[key];
      const flagged = !!ex.flags[key];
      const playCount = ex.played[key] || 0;
      const isLastInPart = ex.qIdx === part.questions.length - 1;
      const isReading = part.type === 'reading';

      body.innerHTML = `
        <div class="bm-topbar">
          <div style="display:flex; align-items:center; gap:0.55rem; flex-wrap:wrap;">
            <button class="btn btn-sm" onclick="app.bjtWorkspace.mockExam.exitExam()">✕ Thoát</button>
            <span class="bm-badge">${esc(part.labelJp)}</span>
            <strong style="font-size:0.88rem;">Câu ${ex.qIdx + 1} / ${part.questions.length}</strong>
          </div>
          <div style="display:flex; align-items:center; gap:0.55rem; flex-wrap:wrap;">
            ${isReading ? `<button class="btn btn-sm ${flagged ? 'btn-primary' : ''}" onclick="app.bjtWorkspace.mockExam.toggleFlag()">${flagged ? '🚩 Đã gắn cờ' : '🏳️ Gắn cờ'}</button>` : ''}
            ${isReading ? `<button class="btn btn-sm" onclick="app.bjtWorkspace.mockExam.toggleNav()">📋 Bảng câu</button>` : ''}
            <span class="bm-timer ${ex.remainingSec <= 180 ? 'warn' : ''}" id="bm-timer-val">${fmtTime(ex.remainingSec)}</span>
          </div>
        </div>

        <div class="bm-box">
          <div style="margin-bottom:0.55rem;">
            <span class="bm-badge">${esc(q.sectionLabel || part.labelJp)}</span>
          </div>

          ${q.youtubeUrl ? `
            <div class="bm-yt-wrap">
              <iframe src="${esc(q.youtubeUrl)}" title="BJT Official Sample Video" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>
            </div>
          ` : ''}

          ${q.audioUrl ? `
            <div class="bm-audio-bar">
              <button class="btn btn-sm btn-primary" id="bm-audio-btn" ${this.strictMode && playCount >= 1 ? 'disabled' : ''} onclick="app.bjtWorkspace.mockExam.playCurrentAudio()">
                ${this.strictMode && playCount >= 1 ? '🔒 Đã dùng 1/1 lượt nghe' : (playCount > 0 ? '🔊 Nghe lại Audio' : '🔊 Phát Audio câu này')}
              </button>
              <span id="bm-audio-status" style="font-size:0.82rem; color:var(--text-muted);">
                ${this.strictMode ? (playCount >= 1 ? 'Đã phát 1/1 lượt (chuẩn CBT).' : 'Bấm để phát Audio (1 lượt nghe duy nhất).') : 'Bấm để phát Audio.'}
              </span>
            </div>
          ` : ''}

          ${q.imageUrl ? `<img class="bm-img" src="${esc(q.imageUrl)}" alt="Hình minh họa BJT" onclick="app.bjtWorkspace.mockExam.zoomImage('${esc(q.imageUrl)}')">` : ''}

          ${q.passageJa ? `<div class="bm-passage">${esc(q.passageJa)}</div>` : ''}

          <div style="font-family:var(--font-jp); font-size:1.08rem; font-weight:700; line-height:1.75;">${esc(q.questionJa)}</div>

          ${isReading && ex.showNav ? `
            <div class="bm-nav-grid">
              ${part.questions.map((_, i) => {
                const k = this._qKey(ex.partIdx, i);
                const cls = [
                  'bm-nav-cell',
                  ex.answers[k] !== undefined ? 'answered' : '',
                  i === ex.qIdx ? 'current' : '',
                  ex.flags[k] ? 'flagged' : ''
                ].join(' ');
                return `<button class="${cls}" id="bm-nav-${i}" onclick="app.bjtWorkspace.mockExam.jumpToQuestion(${i})">${i + 1}</button>`;
              }).join('')}
            </div>
          ` : ''}
        </div>

        <div style="display:flex; flex-direction:column; gap:0.5rem; margin-bottom:1rem;">
          ${(q.options || []).map((opt, idx) => `
            <button class="bm-opt ${picked === idx ? 'selected' : ''}" id="bm-opt-${idx}" onclick="app.bjtWorkspace.mockExam.selectOption(${idx})">
              <span class="bm-key">${idx + 1}</span>
              <span>${esc(cleanOptText(opt))}</span>
            </button>
          `).join('')}
        </div>

        <div style="display:flex; justify-content:space-between; align-items:center; gap:0.65rem; flex-wrap:wrap;">
          <div>
            ${isReading && ex.qIdx > 0 ? `<button class="btn" onclick="app.bjtWorkspace.mockExam.prevQuestion()">← Câu trước</button>` : ''}
          </div>
          <div style="display:flex; gap:0.55rem; flex-wrap:wrap;">
            ${isReading ? `<button class="btn" style="border-color:#0F766E; color:#0F766E;" onclick="app.bjtWorkspace.mockExam.finishCurrentPart(false)">✓ Nộp bài thi</button>` : ''}
            <button class="btn btn-primary" onclick="app.bjtWorkspace.mockExam.nextQuestion()">
              ${isLastInPart ? (ex.partIdx < ex.parts.length - 1 ? `Hoàn tất ${esc(part.labelJp)} →` : 'Nộp bài & Chấm điểm →') : 'Câu tiếp theo →'}
            </button>
          </div>
        </div>
        <div style="text-align:center; font-size:0.74rem; color:var(--text-muted); margin-top:0.75rem;">Phím tắt: 1–4 Chọn đáp án · Enter Câu tiếp theo</div>
      `;
    }

    _renderResult(body) {
      const ex = this.exam;
      const sum = ex.scoreSummary;
      const lv = sum.level;

      const allItems = [];
      ex.parts.forEach((part, pIdx) => {
        part.questions.forEach((q, qIdx) => {
          const picked = ex.answers[this._qKey(pIdx, qIdx)];
          const ok = picked === q.answerIndex;
          allItems.push({ part, pIdx, qIdx, q, picked, ok });
        });
      });

      const wrongCnt = allItems.filter(x => !x.ok).length;
      const shown = allItems.filter(x => {
        if (this.reviewFilter === 'wrong') return !x.ok;
        if (this.reviewFilter === 'p1' || this.reviewFilter === 'p2' || this.reviewFilter === 'p3') return x.part.key === this.reviewFilter;
        return true;
      });

      body.innerHTML = `
        <div class="bm-score-hero">
          <div>
            <span class="bm-badge">KẾT QUẢ THI THỬ BJT · ${esc(ex.title)}</span>
            <div style="font-size:2.1rem; font-weight:900; margin-top:0.35rem; font-family:var(--font-mono);">
              ${sum.score} <span style="font-size:1rem; font-weight:600; color:var(--text-muted);">/ 800 điểm</span>
            </div>
            <div style="font-size:0.86rem; color:var(--text-muted); margin-top:0.2rem;">
              Đúng <strong>${sum.totalOk}/${sum.totalQ}</strong> câu (${Math.round((sum.totalOk / sum.totalQ) * 100)}%) · ${esc(lv.desc)}
            </div>
          </div>
          <div style="display:flex; flex-direction:column; align-items:flex-end; gap:0.55rem;">
            <div class="bm-level-pill" style="background:${lv.color};">${lv.level}</div>
            <button class="btn btn-sm" onclick="app.bjtWorkspace.mockExam.exitExam()">← Về sảnh Thi thử</button>
          </div>
        </div>

        <div class="bm-grid" style="grid-template-columns:repeat(auto-fit, minmax(210px, 1fr));">
          ${sum.stats.map(st => {
            const p = Math.round(st.pct * 100);
            return `
              <div class="bm-box" style="margin-bottom:0; padding:0.9rem 1rem;">
                <div style="display:flex; justify-content:space-between; align-items:center;">
                  <strong style="font-size:0.9rem;">${esc(st.labelJp)}</strong>
                  <span style="font-family:var(--font-mono); font-weight:800; color:#0F766E;">${st.ok}/${st.tot} (${p}%)</span>
                </div>
                <div class="bm-bar-bg"><div class="bm-bar-fill" style="width:${p}%;"></div></div>
              </div>
            `;
          }).join('')}
        </div>

        <div style="display:flex; gap:0.45rem; flex-wrap:wrap; margin:1.1rem 0 0.85rem;">
          <button class="it-pill-btn ${this.reviewFilter === 'wrong' ? 'active' : ''}" onclick="app.bjtWorkspace.mockExam.setReviewFilter('wrong')">❌ Chỉ câu sai (${wrongCnt})</button>
          <button class="it-pill-btn ${this.reviewFilter === 'all' ? 'active' : ''}" onclick="app.bjtWorkspace.mockExam.setReviewFilter('all')">📋 Tất cả (${allItems.length})</button>
          <button class="it-pill-btn ${this.reviewFilter === 'p1' ? 'active' : ''}" onclick="app.bjtWorkspace.mockExam.setReviewFilter('p1')">第1部 聴解</button>
          <button class="it-pill-btn ${this.reviewFilter === 'p2' ? 'active' : ''}" onclick="app.bjtWorkspace.mockExam.setReviewFilter('p2')">第2部 聴読解</button>
          <button class="it-pill-btn ${this.reviewFilter === 'p3' ? 'active' : ''}" onclick="app.bjtWorkspace.mockExam.setReviewFilter('p3')">第3部 読解</button>
        </div>

        ${shown.length === 0 ? '<div class="bm-box" style="text-align:center; color:var(--success); font-weight:700;">Tuyệt vời! Bạn không sai câu nào trong mục này 🎉</div>' : shown.map(item => {
          const q = item.q;
          const pickedStr = item.picked !== undefined ? `${item.picked + 1}. ${cleanOptText((q.options || [])[item.picked])}` : 'Chưa chọn';
          const ansStr = `${q.answerIndex + 1}. ${cleanOptText((q.options || [])[q.answerIndex])}`;
          return `
            <div class="bm-rev-card ${item.ok ? 'ok' : 'ng'}">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem; flex-wrap:wrap; margin-bottom:0.45rem;">
                <span class="bm-badge">${esc(item.part.labelJp)} · Câu ${item.qIdx + 1}</span>
                <div style="display:flex; align-items:center; gap:0.45rem;">
                  ${q.youtubeUrl ? `
            <div class="bm-yt-wrap">
              <iframe src="${esc(q.youtubeUrl)}" title="BJT Official Sample Video" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>
            </div>
          ` : ''}

          ${q.audioUrl ? `<button class="btn btn-sm" onclick="app.bjtWorkspace.mockExam.playReviewAudio('${esc(q.audioUrl)}')">🔊 Nghe lại</button>` : ''}
                  <strong style="font-size:0.84rem; color:${item.ok ? '#16A34A' : '#DC2626'};">${item.ok ? '✓ Đúng' : '✕ Sai'}</strong>
                </div>
              </div>
              ${q.youtubeUrl ? `<details style="margin-bottom:0.45rem;"><summary style="cursor:pointer; font-size:0.82rem; font-weight:700; color:var(--accent);">🎬 Xem lại Video CBT chính thức</summary><div class="bm-yt-wrap" style="margin-top:0.4rem;"><iframe src="${esc(q.youtubeUrl)}" title="BJT Official Sample Video" allowfullscreen></iframe></div></details>` : ''}
              ${q.imageUrl ? `<img class="bm-img" style="max-height:220px;" src="${esc(q.imageUrl)}" alt="Minh họa" onclick="app.bjtWorkspace.mockExam.zoomImage('${esc(q.imageUrl)}')">` : ''}
              ${q.passageJa ? `<details style="margin-bottom:0.45rem;"><summary style="cursor:pointer; font-size:0.82rem; font-weight:700; color:var(--accent);">Xem đoạn văn / tài liệu</summary><div class="bm-passage" style="margin-top:0.35rem; max-height:220px;">${esc(q.passageJa)}</div></details>` : ''}
              <div style="font-family:var(--font-jp); font-weight:700; font-size:0.95rem; margin-bottom:0.35rem;">${esc(q.questionJa)}</div>
              <div style="font-size:0.84rem; margin-bottom:0.4rem;">
                <span>Bạn chọn: <strong style="color:${item.ok ? '#16A34A' : '#DC2626'};">${esc(pickedStr)}</strong></span>
                ${!item.ok ? ` · <span>Đáp án đúng: <strong style="color:#16A34A;">${esc(q.answerLabelJa || ansStr)}</strong></span>` : (q.answerLabelJa ? ` · <span style="color:var(--text-muted);">${esc(q.answerLabelJa)}</span>` : '')}
              </div>
              ${q.explanationVi ? `<div style="font-size:0.84rem; color:var(--text-muted); line-height:1.6; border-top:1px dashed var(--border); padding-top:0.45rem;">${esc(q.explanationVi)}</div>` : ''}
              ${q.scriptJa ? `<details style="margin-top:0.45rem;"><summary style="cursor:pointer; font-size:0.82rem; font-weight:700; color:var(--accent);">📜 Xem Script tiếng Nhật</summary><div style="font-family:var(--font-jp); font-size:0.84rem; white-space:pre-wrap; line-height:1.7; margin-top:0.35rem; padding:0.65rem; border-radius:8px; background:var(--bg-soft, rgba(0,0,0,0.03));">${esc(q.scriptJa)}</div></details>` : ''}
            </div>
          `;
        }).join('')}
      `;
    }
  }

  global.BjtMockExam = BjtMockExam;
})(window);
