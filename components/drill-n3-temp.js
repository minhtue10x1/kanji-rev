/**
 * TEMPORARY Cramming Module — Drill & Drill N3 文字・語彙
 * Self-contained (JS + injected CSS). Easy to remove after exam:
 * delete components/drill-n3-temp.js, data/drill-n3-temp.json (+ public/ mirrors)
 * and the 3 <!-- TEMP: DRILL N3 --> lines in index.html.
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'kanji_drill_n3_temp_v1';

  const SECTIONS = [
    { key: 'kanji_yomi', labelJp: '漢字読み', labelVi: 'Đọc Kanji' },
    { key: 'hyouki',     labelJp: '表記',     labelVi: 'Viết Kanji' },
    { key: 'bunmyaku',   labelJp: '文脈規定', labelVi: 'Ngữ cảnh' },
    { key: 'iikae',      labelJp: '言い換え', labelVi: 'Đồng nghĩa' },
    { key: 'youhou',     labelJp: '用法',     labelVi: 'Cách dùng' }
  ];

  const SEC_MAP = Object.fromEntries(SECTIONS.map(s => [s.key, s]));

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function escRuby(str) {
    return esc(str).replace(/([一-龯々ヶ]+)\[([ぁ-んァ-ヶー]+)\]/g, '<ruby>$1<rt>$2</rt></ruby>');
  }

  function escRegex(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function formatQuestionJa(str) {
    return esc(str).replace(/【([^】]+)】/g, '<span class="dn3-ul">$1</span>');
  }

  function formatOptionJa(opt, q) {
    const safeOpt = esc(opt);
    if (!q || q.section !== 'youhou' || !q.targetWord) return safeOpt;
    const tw = String(q.targetWord);
    let patStr = escRegex(tw);
    if (tw.endsWith('する')) {
      patStr = escRegex(tw.slice(0, -2)) + '(?:される|された|しない|しよう|して|した|する|し)?';
    } else if (tw.endsWith('な')) {
      patStr = escRegex(tw.slice(0, -1)) + '(?:な|だ|に)?';
    } else if (tw.endsWith('い')) {
      patStr = escRegex(tw.slice(0, -1)) + '(?:かった|くない|くて|く|い)';
    } else {
      const last = tw.slice(-1);
      const tails = {
        'る': '(?:らない|ました|ます|った|って|ない|ろう|る|た|て|り)',
        'く': '(?:かない|きました|きます|いた|いて|こう|く|け|き)',
        'す': '(?:さない|しました|します|した|して|そう|す|せ|し)',
        'う': '(?:わない|いました|います|った|って|おう|う|え|い)',
        'む': '(?:まない|みました|みます|んだ|んで|もう|む|め|み)'
      };
      if (tails[last]) patStr = escRegex(tw.slice(0, -1)) + tails[last];
    }
    return safeOpt.replace(new RegExp(patStr), '<span class="dn3-ul">$&</span>');
  }

  function safeJs(str) {
    return JSON.stringify(String(str == null ? '' : str)).replace(/"/g, '&quot;');
  }

  function injectStyles() {
    if (document.getElementById('drill-n3-temp-style')) return;
    const style = document.createElement('style');
    style.id = 'drill-n3-temp-style';
    style.textContent = `
      .dn3-trigger-pill {
        display: inline-flex;
        align-items: center;
        gap: 0.35rem;
        padding: 0.34rem 0.72rem;
        border: 2px solid #16161A;
        border-radius: 999px;
        background: #FEF3C7;
        color: #92400E;
        font-size: 0.76rem;
        font-weight: 800;
        cursor: pointer;
        box-shadow: 2px 2px 0 #16161A;
        white-space: nowrap;
        transition: transform 0.12s ease, box-shadow 0.12s ease;
      }
      .dn3-trigger-pill:hover { transform: translate(-1px, -1px); box-shadow: 3px 3px 0 #D97706; }
      html[data-theme="dark"] .dn3-trigger-pill {
        background: #451A03; color: #FDE68A; border-color: rgba(251, 191, 36, 0.55); box-shadow: 2px 2px 0 #000;
      }

      .dn3-portal-banner {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.85rem;
        flex-wrap: wrap;
        margin-bottom: 1rem;
        padding: 0.85rem 1.15rem;
        border: 2px solid #16161A;
        border-left: 6px solid #D97706;
        border-radius: 12px;
        background: #FFFBEB;
        box-shadow: 4px 4px 0 #16161A;
      }
      html[data-theme="dark"] .dn3-portal-banner {
        background: #1C160C; border-color: rgba(251, 191, 36, 0.4); border-left-color: #FBBF24;
      }

      #drill-n3-overlay {
        position: fixed;
        top: var(--dn3-top, 64px);
        left: 0; right: 0; bottom: 0;
        z-index: 38;
        background: var(--bg, #FAF6EC);
        overflow-y: auto;
        display: none;
        padding: 1.25rem 1rem 3rem;
      }
      #drill-n3-overlay.open { display: block; }
      .dn3-wrap { max-width: 1080px; margin: 0 auto; }

      .dn3-header {
        background: var(--surface, #fff);
        border: 2px solid #16161A;
        border-top: 5px solid #D97706;
        border-radius: 14px;
        padding: 1rem 1.25rem;
        box-shadow: 5px 5px 0 #16161A;
        margin-bottom: 1rem;
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
      }
      html[data-theme="dark"] .dn3-header { border-color: rgba(245,242,235,0.28); border-top-color: #FBBF24; box-shadow: 5px 5px 0 #000; }

      .dn3-top-row { display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; flex-wrap: wrap; }
      .dn3-tabs { display: flex; gap: 0.5rem; flex-wrap: wrap; border-top: 1.5px dashed var(--border-strong, #d6d3d1); padding-top: 0.75rem; align-items: center; justify-content: space-between; }
      .dn3-tab-group { display: flex; gap: 0.45rem; flex-wrap: wrap; }
      .dn3-btn {
        display: inline-flex; align-items: center; gap: 0.35rem;
        padding: 0.42rem 0.85rem; border: 2px solid #16161A; border-radius: 9px;
        background: var(--surface, #fff); color: var(--text); font-size: 0.82rem; font-weight: 700;
        cursor: pointer; box-shadow: 2px 2px 0 #16161A;
      }
      .dn3-btn:hover { transform: translate(-1px, -1px); }
      .dn3-btn.primary { background: #D97706; color: #fff; }
      .dn3-btn.active { background: #D97706; color: #fff; }
      html[data-theme="dark"] .dn3-btn { border-color: rgba(245,242,235,0.3); box-shadow: 2px 2px 0 #000; }
      html[data-theme="dark"] .dn3-btn.primary, html[data-theme="dark"] .dn3-btn.active { background: #F59E0B; color: #1C1917; }

      .dn3-pills { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-bottom: 0.8rem; }
      .dn3-pill {
        padding: 0.3rem 0.7rem; border: 1.5px solid #16161A; border-radius: 999px;
        background: var(--surface, #fff); color: var(--text-muted); font-size: 0.78rem; font-weight: 700; cursor: pointer;
      }
      .dn3-pill.active { background: #D97706; color: #fff; box-shadow: 2px 2px 0 #16161A; }
      html[data-theme="dark"] .dn3-pill { border-color: rgba(245,242,235,0.28); }
      html[data-theme="dark"] .dn3-pill.active { background: #F59E0B; color: #1C1917; }

      .dn3-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(305px, 1fr)); gap: 0.8rem; }
      .dn3-card {
        position: relative; background: var(--surface, #fff); border: 2px solid #16161A;
        border-radius: 12px; padding: 0.9rem 1rem; box-shadow: 4px 4px 0 #16161A;
        display: flex; flex-direction: column; gap: 0.4rem;
      }
      .dn3-card.done { border-color: #16A34A; }
      html[data-theme="dark"] .dn3-card { border-color: rgba(245,242,235,0.26); box-shadow: 4px 4px 0 #000; }
      html[data-theme="dark"] .dn3-card.done { border-color: #22C55E; }

      .dn3-stamp {
        position: absolute; top: 0.6rem; right: 4.8rem; width: 32px; height: 32px; border-radius: 50%;
        border: 2.5px solid #C82333; color: #C82333; font-family: 'Noto Serif JP', serif; font-size: 0.88rem; font-weight: 800;
        display: inline-flex; align-items: center; justify-content: center; transform: rotate(-12deg); opacity: 0.88; pointer-events: none;
      }
      html[data-theme="dark"] .dn3-stamp { border-color: #F87171; color: #F87171; }

      .dn3-badge {
        display: inline-block; font-family: var(--font-mono, monospace); font-size: 0.68rem; font-weight: 800;
        padding: 0.14rem 0.48rem; border-radius: 6px; background: #FEF3C7; color: #92400E; border: 1px solid #D97706;
      }
      html[data-theme="dark"] .dn3-badge { background: #451A03; color: #FDE68A; border-color: #F59E0B; }

      .dn3-icon-btn {
        width: 29px; height: 29px; border-radius: 7px; border: 1.5px solid #16161A;
        background: var(--surface-elevated); color: var(--text); cursor: pointer;
        display: inline-flex; align-items: center; justify-content: center; font-size: 0.82rem; font-weight: 800;
      }
      .dn3-icon-btn.active { background: #16A34A; color: #fff; border-color: #16A34A; }

      .dn3-ex { font-size: 0.82rem; padding: 0.45rem 0.6rem; border-left: 3px solid #D97706; border-radius: 6px; background: var(--surface-elevated); }

      /* Flashcard 3D */
      .dn3-fc-scene { perspective: 1100px; max-width: 600px; margin: 0 auto; }
      .dn3-fc-card {
        position: relative; min-height: 280px; transform-style: preserve-3d; cursor: pointer;
        transition: transform 0.5s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.22s ease;
      }
      .dn3-fc-card.is-flipped { transform: rotateY(180deg); }
      .dn3-fc-card.swipe-left { transform: translateX(-85px) rotate(-6deg); opacity: 0; }
      .dn3-fc-card.swipe-right { transform: translateX(85px) rotate(6deg); opacity: 0; }
      .dn3-fc-card.is-flipped.swipe-left { transform: rotateY(180deg) translateX(85px) rotate(6deg); opacity: 0; }
      .dn3-fc-card.is-flipped.swipe-right { transform: rotateY(180deg) translateX(-85px) rotate(-6deg); opacity: 0; }
      .dn3-fc-card.card-enter { animation: dn3CardIn 0.22s cubic-bezier(0.22, 1, 0.36, 1) backwards; }
      @keyframes dn3CardIn { 0% { opacity: 0; transform: translateX(28px) scale(0.97); } 100% { opacity: 1; transform: translateX(0) scale(1); } }
      .dn3-fc-face {
        position: absolute; inset: 0; backface-visibility: hidden; background: var(--surface, #fff);
        border: 2px solid #16161A; border-radius: 14px; padding: 1.4rem; box-shadow: 6px 6px 0 #16161A;
        display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; overflow-y: auto;
      }
      .dn3-fc-face.back { transform: rotateY(180deg); }
      html[data-theme="dark"] .dn3-fc-face { border-color: rgba(245,242,235,0.3); box-shadow: 6px 6px 0 #000; }

      /* Quiz */
      .dn3-qbox {
        background: var(--surface, #fff); border: 2px solid #16161A; border-radius: 12px;
        padding: 1.25rem 1.35rem; box-shadow: 5px 5px 0 #16161A; margin-bottom: 0.9rem;
      }
      .dn3-opt {
        display: flex; align-items: center; gap: 0.75rem; width: 100%; padding: 0.8rem 0.95rem;
        border: 2px solid #16161A; border-radius: 10px; background: var(--surface, #fff); color: var(--text);
        font-family: 'Noto Sans JP', sans-serif; font-size: 0.95rem; font-weight: 600; text-align: left; cursor: pointer;
        box-shadow: 3px 3px 0 rgba(22,22,26,0.16); transition: transform 0.12s ease;
      }
      .dn3-opt:hover:not(:disabled) { transform: translate(-2px, -2px); border-color: #D97706; box-shadow: 4px 4px 0 #D97706; }
      .dn3-opt.correct { border-color: #16A34A; background: rgba(22,163,74,0.12); color: #14532D; }
      .dn3-opt.incorrect { border-color: #DC2626; background: rgba(220,38,38,0.1); color: #7F1D1D; }
      html[data-theme="dark"] .dn3-qbox, html[data-theme="dark"] .dn3-opt { border-color: rgba(245,242,235,0.28); }
      html[data-theme="dark"] .dn3-opt.correct { color: #BBF7D0; background: rgba(22,163,74,0.2); }
      html[data-theme="dark"] .dn3-opt.incorrect { color: #FECACA; background: rgba(220,38,38,0.2); }
      .dn3-keycap {
        width: 26px; height: 26px; border-radius: 6px; border: 1.5px solid currentColor;
        display: inline-flex; align-items: center; justify-content: center; font-family: var(--font-mono); font-size: 0.78rem; font-weight: 800; flex-shrink: 0;
      }
      .dn3-fb {
        margin-top: 0.9rem; padding: 0.95rem 1.1rem; border: 2px solid #16161A; border-left-width: 5px; border-radius: 10px;
        background: var(--surface, #fff);
      }
      .dn3-fb.correct { border-color: #16A34A; background: rgba(22,163,74,0.06); }
      .dn3-fb.incorrect { border-color: #DC2626; background: rgba(220,38,38,0.05); }
      .dn3-ruby-exp { font-family: 'Noto Sans JP', var(--font-sans, sans-serif); line-height: 2.15; }
      .dn3-ruby-exp ruby { ruby-position: over; }
      .dn3-ruby-exp rt { font-size: 0.64em; font-weight: 600; color: #B45309; letter-spacing: 0.01em; }
      html[data-theme="dark"] .dn3-ruby-exp rt { color: #FCD34D; }
      .dn3-ul {
        text-decoration: underline;
        text-decoration-thickness: 2.5px;
        text-underline-offset: 4px;
        text-decoration-color: #D97706;
        font-weight: 800;
      }
      html[data-theme="dark"] .dn3-ul { text-decoration-color: #FBBF24; }
      .dn3-rounds { display: grid; grid-template-columns: repeat(auto-fill, minmax(175px, 1fr)); gap: 0.65rem; }
      .dn3-round-card {
        background: var(--surface, #fff); border: 2px solid #16161A; border-radius: 10px;
        padding: 0.75rem 0.85rem; box-shadow: 3px 3px 0 #16161A; text-align: left; cursor: pointer;
      }
      .dn3-round-card:hover { transform: translate(-2px, -2px); border-color: #D97706; box-shadow: 4px 4px 0 #D97706; }
      html[data-theme="dark"] .dn3-round-card { border-color: rgba(245,242,235,0.28); box-shadow: 3px 3px 0 #000; }

      @media (max-width: 680px) {
        .dn3-grid { grid-template-columns: 1fr; }
      }
    `;
    document.head.appendChild(style);
  }

  class DrillN3Temp {
    constructor() {
      this.data = null;
      this.isOpen = false;
      this.tab = 'vocab';       // 'vocab' | 'quiz'
      this.secFilter = 'all';   // 'all' | section key
      this.statusFilter = 'all';// 'all' | 'todo' | 'done'
      this.quizSec = 'kanji_yomi';
      this.limit = 50;
      this.query = '';
      this.fc = null;
      this.quiz = null;
      this._bindKeys();
    }

    _getProg() {
      try {
        const p = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
        return {
          doneWords: Array.isArray(p.doneWords) ? p.doneWords : [],
          doneQs: Array.isArray(p.doneQs) ? p.doneQs : [],
          wrongQs: Array.isArray(p.wrongQs) ? p.wrongQs : []
        };
      } catch (e) {
        return { doneWords: [], doneQs: [], wrongQs: [] };
      }
    }

    _saveProg(p) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
    }

    _bindKeys() {
      document.addEventListener('keydown', (e) => {
        if (!this.isOpen) return;
        const tag = (e.target && e.target.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
        if (e.key === 'Escape') { this.close(); return; }

        if (this.tab === 'quiz' && this.quiz) {
          const st = this.quiz;
          if (st.index >= st.queue.length) return;
          if (!st.answered && e.key >= '1' && e.key <= '4') {
            e.preventDefault();
            this._pickOpt(parseInt(e.key, 10) - 1);
          } else if (st.answered && e.key === 'Enter') {
            e.preventDefault();
            this._nextQ();
          }
        } else if (this.tab === 'vocab' && this.fc) {
          const st = this.fc;
          if (st.index >= st.queue.length) return;
          if (e.code === 'Space' || e.key === ' ') { e.preventDefault(); this._flipFc(); }
          else if (e.key === 'ArrowLeft') { e.preventDefault(); this._markFc(false); }
          else if (e.key === 'ArrowRight') { e.preventDefault(); this._markFc(true); }
        }
      });
    }

    _ensureOverlay() {
      injectStyles();
      let ov = document.getElementById('drill-n3-overlay');
      if (!ov) {
        ov = document.createElement('div');
        ov.id = 'drill-n3-overlay';
        ov.innerHTML = '<div class="dn3-wrap" id="dn3-root"></div>';
        document.body.appendChild(ov);
      }
      return ov;
    }

    async open() {
      const ov = this._ensureOverlay();
      const hdr = document.querySelector('header');
      const top = hdr ? Math.max(0, Math.round(hdr.getBoundingClientRect().bottom)) : 64;
      ov.style.setProperty('--dn3-top', `${top}px`);
      ov.classList.add('open');
      this.isOpen = true;
      document.body.style.overflow = 'hidden';

      if (!this.data) {
        const root = document.getElementById('dn3-root');
        if (root) root.innerHTML = '<div style="text-align:center; padding:3rem; color:var(--text-muted);">Đang tải dữ liệu Drill &amp; Drill N3...</div>';
        try {
          const res = await fetch('/data/drill-n3-temp.json?v=2');
          if (!res.ok) throw new Error('HTTP ' + res.status);
          this.data = await res.json();
        } catch (err) {
          if (root) root.innerHTML = '<div style="text-align:center; padding:3rem; color:#DC2626;">Không thể tải dữ liệu Drill N3. Vui lòng thử lại.</div>';
          return;
        }
      }
      this.render();
    }

    close() {
      const ov = document.getElementById('drill-n3-overlay');
      if (ov) ov.classList.remove('open');
      this.isOpen = false;
      document.body.style.overflow = '';
    }

    speak(text) {
      if (!text) return;
      if (global.app && typeof global.app.speakText === 'function') {
        global.app.speakText(text);
      } else if ('speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(text);
          u.lang = 'ja-JP'; u.rate = 0.95;
          window.speechSynthesis.speak(u);
        } catch (e) {}
      }
    }

    setTab(t) { this.tab = t; this.fc = null; this.quiz = null; this.render(); }
    setSec(s) { this.secFilter = s; this.limit = 50; this.fc = null; this.render(); }
    setStatus(st) { this.statusFilter = st; this.limit = 50; this.fc = null; this.render(); }
    setQuizSec(s) { this.quizSec = s; this.quiz = null; this.render(); }
    onSearch(v) { this.query = v.trim().toLowerCase(); this.limit = 50; this.render(); }
    loadMore() { this.limit += 50; this.render(); }

    _filteredItems() {
      const qs = (this.data && this.data.questions) || [];
      const prog = this._getProg();
      return qs.filter(q => {
        if (this.secFilter !== 'all' && q.section !== this.secFilter) return false;
        const done = prog.doneWords.includes(q.id);
        if (this.statusFilter === 'done' && !done) return false;
        if (this.statusFilter === 'todo' && done) return false;
        if (this.query) {
          const hay = `${q.targetWord} ${q.targetReading} ${q.targetVi} ${q.questionJa} ${q.questionVi}`.toLowerCase();
          if (!hay.includes(this.query)) return false;
        }
        return true;
      });
    }

    toggleDoneWord(id) {
      const prog = this._getProg();
      const idx = prog.doneWords.indexOf(id);
      if (idx === -1) prog.doneWords.push(id);
      else prog.doneWords.splice(idx, 1);
      this._saveProg(prog);
      this.render();
    }

    startFlashcard() {
      const pool = this._filteredItems();
      if (!pool.length) return;
      const prog = this._getProg();
      const todo = pool.filter(x => !prog.doneWords.includes(x.id));
      const queue = (todo.length ? todo : pool).slice().sort(() => Math.random() - 0.5).slice(0, 40);
      this.fc = { queue, index: 0, flipped: false, animating: false, justAdvanced: false };
      this.render();
    }

    _flipFc() {
      if (!this.fc) return;
      this.fc.flipped = !this.fc.flipped;
      const el = document.getElementById('dn3-fc-card');
      if (el) el.classList.toggle('is-flipped', this.fc.flipped);
    }

    _markFc(known) {
      const st = this.fc;
      if (!st || st.animating || st.index >= st.queue.length) return;
      st.animating = true;
      const item = st.queue[st.index];
      const prog = this._getProg();
      const idx = prog.doneWords.indexOf(item.id);
      if (known && idx === -1) { prog.doneWords.push(item.id); this._saveProg(prog); }
      else if (!known && idx !== -1) { prog.doneWords.splice(idx, 1); this._saveProg(prog); }
      const go = () => {
        if (this.fc !== st) return;
        st.index++; st.flipped = false; st.animating = false; st.justAdvanced = true;
        this.render();
      };
      const el = document.getElementById('dn3-fc-card');
      if (el) { el.classList.add(known ? 'swipe-right' : 'swipe-left'); setTimeout(go, 220); }
      else go();
    }

    startQuiz({ section = null, round = null, random = false, mistakes = false, count = 20, label = 'Luyện đề Drill N3' }) {
      const all = (this.data && this.data.questions) || [];
      const prog = this._getProg();
      let pool = all;
      if (mistakes) pool = all.filter(q => prog.wrongQs.includes(q.id));
      else if (section && round != null) pool = all.filter(q => q.section === section && Number(q.round) === Number(round));
      else if (section) pool = all.filter(q => q.section === section);
      if (!pool.length) return;
      const cap = Math.max(1, Number(count) || 20);
      const queue = mistakes
        ? pool.slice().sort(() => Math.random() - 0.5)
        : (random ? pool.slice().sort(() => Math.random() - 0.5).slice(0, cap) : pool.slice());
      this.tab = 'quiz';
      this.quiz = { label, queue, index: 0, answered: false, selected: -1, correct: 0, results: [] };
      this.render();
    }

    _pickOpt(idx) {
      const st = this.quiz;
      if (!st || st.answered) return;
      st.answered = true;
      st.selected = idx;
      const q = st.queue[st.index];
      const ok = idx === q.answerIndex;
      if (ok) st.correct++;
      st.results.push({ ok, q });

      const prog = this._getProg();
      if (!prog.doneQs.includes(q.id)) prog.doneQs.push(q.id);
      const wIdx = prog.wrongQs.indexOf(q.id);
      if (ok) { if (wIdx !== -1) prog.wrongQs.splice(wIdx, 1); }
      else if (wIdx === -1) prog.wrongQs.push(q.id);
      this._saveProg(prog);

      q.options.forEach((_, i) => {
        const b = document.getElementById(`dn3-opt-${i}`);
        if (!b) return;
        b.disabled = true;
        if (i === q.answerIndex) b.classList.add('correct');
        else if (i === idx && !ok) b.classList.add('incorrect');
      });
      const fb = document.getElementById('dn3-fb');
      const ft = document.getElementById('dn3-fb-title');
      if (fb) { fb.style.display = 'block'; fb.classList.add(ok ? 'correct' : 'incorrect'); }
      if (ft) {
        ft.style.color = ok ? '#15803D' : '#B91C1C';
        ft.textContent = ok ? `Chính xác! (Đáp án ${q.answerIndex + 1})` : `Chưa đúng — Đáp án đúng là ${q.answerIndex + 1}`;
      }
    }

    _toggleTrans() {
      const box = document.getElementById('dn3-fb-trans');
      const btn = document.getElementById('dn3-fb-trans-btn');
      if (!box) return;
      const open = box.style.display === 'none' || !box.style.display;
      box.style.display = open ? 'block' : 'none';
      if (btn) btn.textContent = open ? 'Ẩn dịch câu' : 'Xem dịch tiếng Việt';
    }

    _nextQ() {
      if (!this.quiz) return;
      this.quiz.index++;
      this.quiz.answered = false;
      this.quiz.selected = -1;
      this.render();
      const ov = document.getElementById('drill-n3-overlay');
      if (ov) ov.scrollTo({ top: 0, behavior: 'smooth' });
    }

    render() {
      const root = document.getElementById('dn3-root');
      if (!root || !this.data) return;
      const qs = this.data.questions || [];
      const prog = this._getProg();
      const doneW = qs.filter(q => prog.doneWords.includes(q.id)).length;
      const doneQ = qs.filter(q => prog.doneQs.includes(q.id)).length;
      const wrongQ = qs.filter(q => prog.wrongQs.includes(q.id)).length;

      let bodyHtml = '';

      if (this.tab === 'vocab') {
        if (this.fc) {
          bodyHtml = this._renderFcHtml();
        } else {
          const list = this._filteredItems();
          const shown = list.slice(0, this.limit);
          bodyHtml = `
            <div class="dn3-pills">
              <button class="dn3-pill ${this.secFilter === 'all' ? 'active' : ''}" onclick="drillN3Temp.setSec('all')">Tất cả (${qs.length})</button>
              ${SECTIONS.map(s => {
                const cnt = qs.filter(q => q.section === s.key).length;
                return `<button class="dn3-pill ${this.secFilter === s.key ? 'active' : ''}" onclick="drillN3Temp.setSec('${s.key}')">${s.labelJp} · ${s.labelVi} (${cnt})</button>`;
              }).join('')}
            </div>
            <div class="dn3-pills">
              ${[
                { k: 'all', l: 'Tất cả trạng thái' },
                { k: 'todo', l: 'Chưa thuộc' },
                { k: 'done', l: 'Đã thuộc 済' }
              ].map(p => `<button class="dn3-pill ${this.statusFilter === p.k ? 'active' : ''}" onclick="drillN3Temp.setStatus('${p.k}')">${p.l}</button>`).join('')}
            </div>
            <div style="margin-bottom:0.85rem;">
              <input type="text" class="search-input" value="${esc(this.query)}" placeholder="Tìm nhanh từ vựng, cách đọc, nghĩa Việt..." oninput="drillN3Temp.onSearch(this.value)" style="width:100%;">
            </div>
            <div class="dn3-grid">
              ${shown.map(q => {
                const isDone = prog.doneWords.includes(q.id);
                const sec = SEC_MAP[q.section] || { labelJp: q.section };
                return `
                  <div class="dn3-card ${isDone ? 'done' : ''}">
                    ${isDone ? '<span class="dn3-stamp" aria-hidden="true">済</span>' : ''}
                    <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:0.5rem;">
                      <div>
                        <span class="dn3-badge">${esc(sec.labelJp)} · 第${q.round}回 #${q.num}</span>
                        <div style="font-family:'Noto Sans JP',sans-serif; font-size:1.3rem; font-weight:800; margin-top:0.2rem;">${esc(q.targetWord)}</div>
                        ${q.targetReading && q.targetReading !== q.targetWord ? `<div style="font-size:0.86rem; color:var(--text-muted);">${esc(q.targetReading)}</div>` : ''}
                      </div>
                      <div style="display:flex; gap:0.3rem;">
                        <button class="dn3-icon-btn" title="Nghe" onclick="drillN3Temp.speak(${safeJs(q.targetWord)})">🔊</button>
                        <button class="dn3-icon-btn ${isDone ? 'active' : ''}" title="Đánh dấu thuộc" onclick="drillN3Temp.toggleDoneWord('${q.id}')">✓</button>
                      </div>
                    </div>
                    <div style="font-size:0.92rem; font-weight:700; color:var(--text);">${esc(q.targetVi)}</div>
                    <div class="dn3-ex">
                      <div style="font-family:'Noto Sans JP',sans-serif; font-weight:600;">${esc(q.questionJa)}</div>
                      <div style="color:var(--text-muted); margin-top:0.15rem;">${esc(q.questionVi)}</div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
            ${list.length > shown.length ? `<div style="text-align:center; margin-top:1rem;"><button class="dn3-btn" onclick="drillN3Temp.loadMore()">Xem thêm (+50 / còn ${list.length - shown.length})</button></div>` : ''}
          `;
        }
      } else {
        if (this.quiz) {
          bodyHtml = this._renderQuizHtml();
        } else {
          const secQs = qs.filter(q => q.section === this.quizSec);
          const rounds = Array.from(new Set(secQs.map(q => q.round))).sort((a, b) => a - b);
          const secInfo = SEC_MAP[this.quizSec] || { labelJp: this.quizSec, labelVi: '' };
          bodyHtml = `
            <div style="display:flex; gap:0.5rem; flex-wrap:wrap; margin-bottom:0.9rem;">
              <button class="dn3-btn primary" onclick="drillN3Temp.startQuiz({ random: true, count: 20, label: 'Test ngẫu nhiên 20 câu (Cả 5 phần)' })">⚡ Test 20 câu (Cả 5 phần)</button>
              <button class="dn3-btn primary" onclick="drillN3Temp.startQuiz({ random: true, count: 50, label: 'Test ngẫu nhiên 50 câu (Cả 5 phần)' })">⚡ Test 50 câu (Cả 5 phần)</button>
              <button class="dn3-btn" onclick="drillN3Temp.startQuiz({ section: '${this.quizSec}', random: true, count: 20, label: 'Trộn 20 câu · ${secInfo.labelJp}' })">🎲 Trộn 20 câu (${esc(secInfo.labelJp)})</button>
              <button class="dn3-btn" onclick="drillN3Temp.startQuiz({ section: '${this.quizSec}', random: true, count: 50, label: 'Trộn 50 câu · ${secInfo.labelJp}' })">🎲 Trộn 50 câu (${esc(secInfo.labelJp)})</button>
              ${wrongQ > 0 ? `<button class="dn3-btn" style="border-color:#DC2626; color:#DC2626;" onclick="drillN3Temp.startQuiz({ mistakes: true, label: 'Ôn lại ${wrongQ} câu sai' })">🔥 Ôn ${wrongQ} câu hay sai</button>` : ''}
            </div>
            <div class="dn3-pills">
              ${SECTIONS.map(s => {
                const cnt = qs.filter(q => q.section === s.key).length;
                return `<button class="dn3-pill ${this.quizSec === s.key ? 'active' : ''}" onclick="drillN3Temp.setQuizSec('${s.key}')">${s.labelJp} · ${s.labelVi} (${cnt})</button>`;
              }).join('')}
            </div>
            <div class="dn3-rounds">
              ${rounds.map(r => {
                const rQs = secQs.filter(q => q.round === r);
                const rDone = rQs.filter(q => prog.doneQs.includes(q.id)).length;
                return `
                  <button type="button" class="dn3-round-card" onclick="drillN3Temp.startQuiz({ section: '${this.quizSec}', round: ${r}, label: '${secInfo.labelJp} · 第${r}回' })">
                    <span class="dn3-badge">${esc(secInfo.labelJp)} · 第${r}回</span>
                    <div style="font-weight:800; font-size:0.95rem; margin-top:0.35rem;">Bài ${r} (${rQs.length} câu)</div>
                    <div style="font-size:0.78rem; color:var(--text-muted); margin-top:0.15rem;">Đã làm ${rDone}/${rQs.length} câu</div>
                  </button>
                `;
              }).join('')}
            </div>
          `;
        }
      }

      root.innerHTML = `
        <div class="dn3-header">
          <div class="dn3-top-row">
            <div>
              <div style="display:flex; align-items:center; gap:0.5rem; flex-wrap:wrap;">
                <span class="dn3-badge">TẠM THỜI · ÔN THI NGÀY MAI</span>
                <strong style="font-size:1.15rem;">Drill &amp; Drill N3 文字・語彙 (${qs.length} câu · 5 phần)</strong>
              </div>
              <div style="font-size:0.82rem; color:var(--text-muted); margin-top:0.18rem;">
                Đã thuộc ${doneW}/${qs.length} từ · Đã làm ${doneQ}/${qs.length} câu · ${wrongQ} câu hay sai
              </div>
            </div>
            <button class="dn3-btn" onclick="drillN3Temp.close()">✕ Đóng</button>
          </div>
          <div class="dn3-tabs">
            <div class="dn3-tab-group">
              <button class="dn3-btn ${this.tab === 'vocab' ? 'active' : ''}" onclick="drillN3Temp.setTab('vocab')">📖 Ôn Từ vựng (${qs.length})</button>
              <button class="dn3-btn ${this.tab === 'quiz' ? 'active' : ''}" onclick="drillN3Temp.setTab('quiz')">⚡ Luyện đề 5 phần</button>
            </div>
            ${this.tab === 'vocab' && !this.fc ? `<button class="dn3-btn primary" onclick="drillN3Temp.startFlashcard()">🃏 Flashcard 3D bộ lọc này</button>` : ''}
          </div>
        </div>
        ${bodyHtml}
      `;
    }

    _renderFcHtml() {
      const st = this.fc;
      if (st.index >= st.queue.length) {
        return `
          <div class="dn3-qbox" style="max-width:500px; margin:0 auto; text-align:center;">
            <div style="font-size:1.2rem; font-weight:800;">Hoàn thành ${st.queue.length} thẻ Flashcard!</div>
            <div style="margin-top:1rem;"><button class="dn3-btn primary" onclick="drillN3Temp.fc=null; drillN3Temp.render()">← Quay lại danh sách</button></div>
          </div>
        `;
      }
      const q = st.queue[st.index];
      const enterCls = st.justAdvanced ? 'card-enter' : '';
      st.justAdvanced = false;
      const sec = SEC_MAP[q.section] || { labelJp: q.section };
      return `
        <div style="max-width:600px; margin:0 auto;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.65rem;">
            <button class="dn3-btn" onclick="drillN3Temp.fc=null; drillN3Temp.render()">← Thoát Flashcard</button>
            <span style="font-family:var(--font-mono); font-weight:700; font-size:0.84rem;">Thẻ ${st.index + 1} / ${st.queue.length}</span>
          </div>
          <div class="dn3-fc-scene">
            <div class="dn3-fc-card ${st.flipped ? 'is-flipped' : ''} ${enterCls}" id="dn3-fc-card" onclick="drillN3Temp._flipFc()">
              <div class="dn3-fc-face front">
                <span class="dn3-badge" style="margin-bottom:0.5rem;">${esc(sec.labelJp)} · 第${q.round}回</span>
                <div style="font-family:'Noto Sans JP',sans-serif; font-size:2rem; font-weight:800;">${esc(q.targetWord)}</div>
                ${q.targetReading && q.targetReading !== q.targetWord ? `<div style="font-size:1rem; color:var(--text-muted); margin-top:0.25rem;">${esc(q.targetReading)}</div>` : ''}
                <div style="margin-top:1rem; font-size:0.78rem; color:var(--text-muted);">Bấm vào thẻ hoặc Space để lật</div>
              </div>
              <div class="dn3-fc-face back" style="gap:0.55rem;">
                <div style="font-size:1.15rem; font-weight:800;">${esc(q.targetVi)}</div>
                <div class="dn3-ex" style="width:100%; text-align:left;">
                  <div style="font-family:'Noto Sans JP',sans-serif; font-weight:600;">${esc(q.questionJa)}</div>
                  <div style="color:var(--text-muted); margin-top:0.2rem;">${esc(q.questionVi)}</div>
                </div>
                <div class="dn3-ruby-exp" style="font-size:0.82rem; color:var(--text-muted); text-align:left; width:100%;">${escRuby(q.explanationVi)}</div>
              </div>
            </div>
          </div>
          <div style="display:flex; justify-content:center; gap:0.65rem; margin-top:1rem; flex-wrap:wrap;">
            <button class="dn3-btn" onclick="drillN3Temp.speak(${safeJs(q.targetWord)})">🔊 Nghe</button>
            <button class="dn3-btn" style="border-color:#DC2626; color:#DC2626;" onclick="drillN3Temp._markFc(false)">← Chưa nhớ</button>
            <button class="dn3-btn primary" onclick="drillN3Temp._markFc(true)">Đã thuộc 済 →</button>
          </div>
        </div>
      `;
    }

    _renderQuizHtml() {
      const st = this.quiz;
      if (st.index >= st.queue.length) {
        const pct = Math.round((st.correct / (st.queue.length || 1)) * 100);
        const wrongs = st.results.filter(r => !r.ok).map(r => r.q);
        return `
          <div class="dn3-qbox" style="max-width:540px; margin:0 auto; text-align:center;">
            <span class="dn3-badge">HOÀN THÀNH</span>
            <div style="font-size:1.25rem; font-weight:800; margin-top:0.5rem;">${esc(st.label)}</div>
            <div style="font-size:1.1rem; margin:0.6rem 0 1.1rem;">Đúng <strong>${st.correct}/${st.queue.length}</strong> câu (<strong>${pct}%</strong>)</div>
            <div style="display:flex; justify-content:center; gap:0.6rem; flex-wrap:wrap;">
              ${wrongs.length ? `<button class="dn3-btn" style="border-color:#DC2626; color:#DC2626;" onclick="drillN3Temp.startQuiz({ mistakes: true, label: 'Ôn câu vừa sai' })">Ôn ${wrongs.length} câu sai</button>` : ''}
              <button class="dn3-btn primary" onclick="drillN3Temp.quiz=null; drillN3Temp.render()">← Quay lại chọn bài</button>
            </div>
          </div>
        `;
      }
      const q = st.queue[st.index];
      const sec = SEC_MAP[q.section] || { labelJp: q.section };
      return `
        <div style="max-width:720px; margin:0 auto;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem; margin-bottom:0.65rem; flex-wrap:wrap;">
            <button class="dn3-btn" onclick="drillN3Temp.quiz=null; drillN3Temp.render()">← Thoát bài</button>
            <span style="font-size:0.84rem; font-weight:700; color:var(--text-muted);">${esc(st.label)}</span>
            <span style="font-family:var(--font-mono); font-weight:800; font-size:0.84rem;">Câu ${st.index + 1} / ${st.queue.length}</span>
          </div>
          <div class="dn3-qbox">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.5rem;">
              <span class="dn3-badge">${esc(sec.labelJp)} · 第${q.round}回 #${q.num}</span>
              <button class="dn3-icon-btn" title="Nghe" onclick="drillN3Temp.speak(${safeJs(q.questionJa)})">🔊</button>
            </div>
            <div style="font-family:'Noto Sans JP',sans-serif; font-size:1.14rem; font-weight:600; line-height:1.75;">${formatQuestionJa(q.questionJa)}</div>
          </div>
          <div style="display:flex; flex-direction:column; gap:0.5rem;">
            ${q.options.map((o, i) => `
              <button class="dn3-opt" id="dn3-opt-${i}" onclick="drillN3Temp._pickOpt(${i})">
                <span class="dn3-keycap">${i + 1}</span>
                <span>${formatOptionJa(o, q)}</span>
              </button>
            `).join('')}
          </div>
          <div id="dn3-fb" class="dn3-fb" style="display:none;">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:0.6rem; flex-wrap:wrap; margin-bottom:0.45rem;">
              <div id="dn3-fb-title" style="font-weight:800;"></div>
              <button class="dn3-btn primary" onclick="drillN3Temp._nextQ()">Câu tiếp theo →</button>
            </div>
            <div class="dn3-ruby-exp" style="font-size:0.9rem;">${escRuby(q.explanationVi)}</div>
            ${q.questionVi ? `
              <div style="margin-top:0.55rem; padding-top:0.5rem; border-top:1px dashed var(--border-strong);">
                <button class="dn3-btn" id="dn3-fb-trans-btn" onclick="drillN3Temp._toggleTrans()">Xem dịch tiếng Việt</button>
                <div id="dn3-fb-trans" style="display:none; margin-top:0.45rem; font-size:0.84rem; color:var(--text-muted);"><strong>Dịch câu:</strong> ${esc(q.questionVi)}</div>
              </div>
            ` : ''}
          </div>
          <div style="text-align:center; font-size:0.74rem; color:var(--text-muted); margin-top:0.75rem;">Phím tắt: 1–4 Chọn đáp án · Enter Câu tiếp · Esc Đóng</div>
        </div>
      `;
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', injectStyles, { once: true });
  } else {
    injectStyles();
  }
  global.drillN3Temp = new DrillN3Temp();
})(window);
