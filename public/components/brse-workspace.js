/**
 * Standalone Comtor / BrSE Handbook Workspace Component
 * 3 Core Practical Work Modules:
 *   1. Daily 5 IT Terms (5 từ IT mỗi ngày): 287 rich terms with Khi nào dùng, Ví dụ, Note, 3D Flashcards & Quiz.
 *   2. On-job Dictionary (Từ điển On-job): 2,370 deduplicated JP/EN/VI IT terms with search, bookmark & pagination.
 *   3. Phrases & Mail Templates (Mẫu câu & Mail): Short thread, Mail/Presentation notes, Coding/DB/API & Email templates.
 */
(function (global) {
  'use strict';

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  const ICONS = {
    speak: '<svg class="brse-svg" viewBox="0 0 24 24"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>',
    check: '<svg class="brse-svg" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg>',
    copy: '<svg class="brse-svg" viewBox="0 0 24 24"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>',
    star: '<svg class="brse-svg" viewBox="0 0 24 24"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
    cards: '<svg class="brse-svg" viewBox="0 0 24 24"><rect width="14" height="18" x="7" y="4" rx="2"/><path d="M3 8v10a2 2 0 0 0 2 2h10"/></svg>',
    bolt: '<svg class="brse-svg" viewBox="0 0 24 24"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>'
  };

  class BRSEWorkspace {
    constructor(app) {
      this.app = app;
      this.data = null;
      this.subView = 'daily'; // 'daily' | 'dict' | 'phrases'
      this.dailySet = 'all';
      this.dailyLimit = 30;
      this._lastDailyQuery = '';
      this.dailyStudy = null; // { mode: 'flashcard' | 'quiz', queue, index, flipped, answered, correct }
      this.dictSource = 'all';
      this.dictLimit = 50;
      this.phraseCat = 'all';
      this.phraseLimit = 40;
      this._navSeq = 0;
      this._bindKeys();
    }

    _bindKeys() {
      document.addEventListener('keydown', (e) => {
        if (document.documentElement.getAttribute('data-workspace') !== 'brse') return;
        if (this.subView !== 'daily' || !this.dailyStudy) return;
        const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
        if (tag === 'input' || tag === 'textarea' || (e.target && e.target.isContentEditable)) return;

        const st = this.dailyStudy;
        if (st.index >= st.queue.length) return;

        if (st.mode === 'quiz') {
          if (!st.answered && e.key >= '1' && e.key <= '4') {
            const idx = parseInt(e.key, 10) - 1;
            if (st.currentOpts && idx < st.currentOpts.length) {
              e.preventDefault();
              this._selectDailyQuiz(idx);
            }
          } else if (st.answered && e.key === 'Enter') {
            e.preventDefault();
            this._nextDailyQuiz();
          }
        } else if (st.mode === 'flashcard') {
          if (e.code === 'Space' || e.key === ' ') {
            e.preventDefault();
            this._flipDailyFlashcard();
          } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            this._markDailyFlashcard(false);
          } else if (e.key === 'ArrowRight') {
            e.preventDefault();
            this._markDailyFlashcard(true);
          }
        }
      });
    }

    getProgress() {
      try {
        const raw = localStorage.getItem('kanji_brse_progress_v1');
        if (raw) {
          const p = JSON.parse(raw);
          return {
            masteredDaily: Array.isArray(p.masteredDaily) ? p.masteredDaily : [],
            wrongDaily: Array.isArray(p.wrongDaily) ? p.wrongDaily : [],
            starredDict: Array.isArray(p.starredDict) ? p.starredDict : []
          };
        }
      } catch (e) {}
      return { masteredDaily: [], wrongDaily: [], starredDict: [] };
    }

    saveProgress(prog) {
      localStorage.setItem('kanji_brse_progress_v1', JSON.stringify(prog));
    }

    async ensureDataLoaded() {
      if (this.data) return true;
      const target = document.getElementById('brse-daily-body') || document.getElementById('brse-dict-body') || document.getElementById('brse-phrases-body');
      if (target) {
        target.innerHTML = '<div style="color:var(--text-muted); padding:2rem; text-align:center;">Đang tải sổ tay Comtor / BrSE...</div>';
      }
      try {
        const res = await fetch('/data/brse-handbook.json?v=1');
        if (!res.ok) throw new Error('HTTP ' + res.status);
        this.data = await res.json();
        return true;
      } catch (e) {
        if (target) {
          target.innerHTML = '<div style="color:var(--danger); padding:2rem; text-align:center;">Không thể tải dữ liệu Comtor / BrSE. Vui lòng thử lại.</div>';
        }
        return false;
      }
    }

    async navigateSubView(subView) {
      const navId = (this._navSeq = (this._navSeq || 0) + 1);
      this.subView = subView;
      this.dailyStudy = null;
      if (this.app.currentView !== 'brse') {
        this.app.navigate('brse');
      }

      document.querySelectorAll('.brse-nav-btn, .brse-mobile-nav-item').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.brsesub === subView);
      });

      const hashMap = { daily: '#brse', dict: '#brse/dict', phrases: '#brse/phrases' };
      if (hashMap[subView] && window.location.hash !== hashMap[subView]) {
        history.replaceState(null, '', hashMap[subView]);
      }

      ['brse-daily-panel', 'brse-dict-panel', 'brse-phrases-panel'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.style.display = 'none';
      });

      if (subView === 'daily') {
        document.getElementById('brse-daily-panel').style.display = 'block';
      } else if (subView === 'dict') {
        document.getElementById('brse-dict-panel').style.display = 'block';
      } else if (subView === 'phrases') {
        document.getElementById('brse-phrases-panel').style.display = 'block';
      }

      // Let the workspace-switch eyecatch paint before fetching/parsing JSON and building DOM
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      if (this._navSeq !== navId || this.subView !== subView) return;

      const ok = await this.ensureDataLoaded();
      if (!ok || this._navSeq !== navId || this.subView !== subView) return;

      if (subView === 'daily') this.renderDaily();
      else if (subView === 'dict') this.renderDict();
      else if (subView === 'phrases') this.renderPhrases();
    }

    speak(text) {
      if (!text) return;
      if (this.app && typeof this.app.speakText === 'function') {
        this.app.speakText(text);
      } else if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = 'ja-JP';
        window.speechSynthesis.speak(u);
      }
    }

    copyText(text) {
      if (!text) return;
      navigator.clipboard.writeText(text).then(() => {
        this.app.showToast('Đã copy vào clipboard!');
      }).catch(() => {});
    }

    speakDictById(id) {
      const item = (this.data && this.data.dictionary || []).find(x => x.id === id);
      if (item) this.speak(item.word);
    }

    copyDictById(id) {
      const item = (this.data && this.data.dictionary || []).find(x => x.id === id);
      if (item) this.copyText(item.word);
    }

    speakPhraseById(id) {
      const item = (this.data && this.data.phrases || []).find(x => x.id === id);
      if (item) this.speak(item.ja || item.title);
    }

    copyPhraseById(id) {
      const item = (this.data && this.data.phrases || []).find(x => x.id === id);
      if (item) this.copyText(item.ja || item.title || item.vi);
    }

    speakDailyById(id) {
      const item = (this.data && this.data.daily5 || []).find(x => x.id === id);
      if (item) this.speak(item.word);
    }

    // ==================== TAB 1: DAILY 5 IT TERMS ====================

    setDailySet(setVal) {
      this.dailySet = setVal;
      this.dailyLimit = 30;
      this.dailyStudy = null;
      this.renderDaily();
    }

    loadMoreDaily() {
      this.dailyLimit += 30;
      this.renderDaily();
    }

    getFilteredDaily() {
      const list = (this.data && this.data.daily5) || [];
      const q = (document.getElementById('brse-daily-search')?.value || '').trim().toLowerCase();
      return list.filter(item => {
        if (this.dailySet !== 'all' && String(item.setIndex) !== String(this.dailySet)) return false;
        if (q) {
          const hay = `${item.word} ${item.reading} ${item.en} ${item.vi} ${item.whenToUse} ${item.note}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
    }

    toggleMasteredDaily(id, btnEl) {
      const prog = this.getProgress();
      const idx = prog.masteredDaily.indexOf(id);
      const isNowMastered = idx === -1;
      if (isNowMastered) prog.masteredDaily.push(id);
      else prog.masteredDaily.splice(idx, 1);
      this.saveProgress(prog);

      const pill = document.getElementById('brse-daily-progress');
      const total = (this.data && this.data.daily5) ? this.data.daily5.length : 0;
      if (pill) {
        pill.textContent = `Đã thuộc ${prog.masteredDaily.length}/${total} từ`;
      }

      const card = btnEl ? btnEl.closest('.brse-card') : null;
      if (card) {
        card.classList.toggle('mastered', isNowMastered);
        card.classList.remove('manga-card-pop');
        void card.offsetWidth;
        card.classList.add('manga-card-pop');
        btnEl.classList.toggle('active', isNowMastered);
        btnEl.title = isNowMastered ? 'Đã thuộc (bấm để bỏ)' : 'Đánh dấu đã thuộc';
        const existingStamp = card.querySelector('.bjt-hanko-stamp');
        if (isNowMastered && !existingStamp) {
          card.insertAdjacentHTML('afterbegin', '<span class="bjt-hanko-stamp" aria-hidden="true">済</span>');
        } else if (!isNowMastered && existingStamp) {
          existingStamp.remove();
        }
      }
    }

    renderDaily() {
      const body = document.getElementById('brse-daily-body');
      const setPills = document.getElementById('brse-daily-set-pills');
      if (!body || !this.data) return;

      const all = this.data.daily5 || [];
      const prog = this.getProgress();
      const stats = document.getElementById('brse-daily-progress');
      if (stats) stats.textContent = `Đã thuộc ${prog.masteredDaily.length}/${all.length} từ`;

      const mistakeBtn = document.getElementById('brse-daily-mistake-btn');
      if (mistakeBtn) {
        mistakeBtn.style.display = prog.wrongDaily.length > 0 ? 'inline-flex' : 'none';
        mistakeBtn.textContent = `Ôn ${prog.wrongDaily.length} từ hay sai`;
      }

      if (setPills) {
        let maxSet = 1;
        const countsBySet = Object.create(null);
        for (let i = 0; i < all.length; i++) {
          const s = all[i].setIndex || 1;
          if (s > maxSet) maxSet = s;
          countsBySet[s] = (countsBySet[s] || 0) + 1;
        }
        let pillsHtml = `<button class="it-pill-btn ${this.dailySet === 'all' ? 'active' : ''}" onclick="app.brseWorkspace.setDailySet('all')">Tất cả (${all.length})</button>`;
        for (let s = 1; s <= maxSet; s++) {
          const cnt = countsBySet[s] || 0;
          pillsHtml += `<button class="it-pill-btn ${String(this.dailySet) === String(s) ? 'active' : ''}" onclick="app.brseWorkspace.setDailySet('${s}')">Set ${s} (${cnt})</button>`;
        }
        setPills.innerHTML = pillsHtml;
      }

      const searchWrap = document.getElementById('brse-daily-search-wrap');
      if (setPills) setPills.style.display = this.dailyStudy ? 'none' : '';
      if (searchWrap) searchWrap.style.display = this.dailyStudy ? 'none' : '';

      if (this.dailyStudy) {
        if (this.dailyStudy.mode === 'flashcard') this._renderDailyFlashcard(body);
        else this._renderDailyQuiz(body);
        return;
      }

      const curQ = (document.getElementById('brse-daily-search')?.value || '').trim().toLowerCase();
      if (curQ !== this._lastDailyQuery) {
        this._lastDailyQuery = curQ;
        this.dailyLimit = 30;
      }

      const list = this.getFilteredDaily();
      if (list.length === 0) {
        body.innerHTML = '<div style="padding:2rem; text-align:center; color:var(--text-muted);">Không tìm thấy từ nào phù hợp.</div>';
        return;
      }

      const shown = list.slice(0, this.dailyLimit);
      body.innerHTML = `
        <div class="brse-daily-grid">
          ${shown.map(item => {
            const isDone = prog.masteredDaily.includes(item.id);
            return `
              <div class="brse-card ${isDone ? 'mastered' : ''}">
                ${isDone ? '<span class="bjt-hanko-stamp" aria-hidden="true">済</span>' : ''}
                <div class="brse-card-head">
                  <div>
                    <div class="brse-word-jp">${escapeHtml(item.word)}</div>
                    ${item.reading ? `<div class="brse-reading">${escapeHtml(item.reading)}</div>` : ''}
                    ${item.en ? `<span class="brse-en-badge">${escapeHtml(item.en)}</span>` : ''}
                  </div>
                  <div style="display:flex; gap:0.3rem; flex-shrink:0;">
                    <button class="brse-icon-btn" title="Nghe phát âm" onclick="app.brseWorkspace.speakDailyById('${item.id}')">${ICONS.speak}</button>
                    <button class="brse-icon-btn ${isDone ? 'active' : ''}" title="${isDone ? 'Đã thuộc (bấm để bỏ)' : 'Đánh dấu đã thuộc'}" onclick="app.brseWorkspace.toggleMasteredDaily('${item.id}', this)">${ICONS.check}</button>
                  </div>
                </div>
                <div class="brse-meaning-vi">${escapeHtml(item.vi)}</div>
                ${item.whenToUse ? `<div class="brse-usage-box"><strong>Khi nào dùng:</strong> ${escapeHtml(item.whenToUse)}</div>` : ''}
                ${item.example ? `<div class="brse-example-box">${escapeHtml(item.example)}</div>` : ''}
                ${item.note ? `<div class="brse-note-box">${escapeHtml(item.note)}</div>` : ''}
              </div>
            `;
          }).join('')}
        </div>
        ${list.length > this.dailyLimit ? `
          <div style="text-align:center; margin-top:1.1rem;">
            <button class="btn" onclick="app.brseWorkspace.loadMoreDaily()">Xem thêm (+30 / còn ${list.length - this.dailyLimit} từ)</button>
          </div>
        ` : ''}
      `;
    }

    startDailyStudy(mode, mistakesOnly = false) {
      if (!this.data || !this.data.daily5) return;
      const prog = this.getProgress();
      let pool = mistakesOnly
        ? this.data.daily5.filter(x => prog.wrongDaily.includes(x.id))
        : this.getFilteredDaily();

      if (pool.length === 0) {
        this.app.showToast(mistakesOnly ? 'Không còn từ hay sai nào!' : 'Không có từ nào trong bộ lọc.');
        return;
      }

      if (mode === 'flashcard') {
        const unmastered = pool.filter(x => !prog.masteredDaily.includes(x.id));
        const queue = (unmastered.length > 0 ? unmastered : pool).slice().sort(() => Math.random() - 0.5).slice(0, 30);
        this.dailyStudy = { mode: 'flashcard', queue, index: 0, flipped: false };
      } else {
        const count = Math.min(mistakesOnly ? pool.length : 15, pool.length);
        const queue = pool.slice().sort(() => Math.random() - 0.5).slice(0, count);
        this.dailyStudy = { mode: 'quiz', queue, index: 0, answered: false, correct: 0, mistakesOnly };
      }
      this.renderDaily();
    }

    _exitDailyStudy() {
      this.dailyStudy = null;
      this.renderDaily();
    }

    _flipDailyFlashcard() {
      if (!this.dailyStudy || this.dailyStudy.mode !== 'flashcard') return;
      this.dailyStudy.flipped = !this.dailyStudy.flipped;
      const card = document.getElementById('brse-fc-card');
      if (card) card.classList.toggle('is-flipped', this.dailyStudy.flipped);
    }

    _markDailyFlashcard(known) {
      const st = this.dailyStudy;
      if (!st || st.mode !== 'flashcard') return;
      const item = st.queue[st.index];
      const prog = this.getProgress();
      const idx = prog.masteredDaily.indexOf(item.id);
      if (known && idx === -1) prog.masteredDaily.push(item.id);
      if (!known && idx !== -1) prog.masteredDaily.splice(idx, 1);
      this.saveProgress(prog);

      const card = document.getElementById('brse-fc-card');
      if (card) {
        card.classList.add(known ? 'swipe-right' : 'swipe-left');
        setTimeout(() => {
          st.index++;
          st.flipped = false;
          this.renderDaily();
        }, 210);
      } else {
        st.index++;
        st.flipped = false;
        this.renderDaily();
      }
    }

    _renderDailyFlashcard(body) {
      const st = this.dailyStudy;
      if (st.index >= st.queue.length) {
        body.innerHTML = `
          <div class="quiz-question-box" style="max-width:520px; margin:0 auto; text-align:center; padding:2rem;">
            <div style="font-size:1.25rem; font-weight:800;">Hoàn thành Flashcard 5 từ IT!</div>
            <div style="font-size:0.92rem; color:var(--text-muted); margin:0.5rem 0 1.1rem;">Bạn đã ôn xong <strong>${st.queue.length}</strong> thuật ngữ thực chiến.</div>
            <button class="btn btn-primary" onclick="app.brseWorkspace._exitDailyStudy()">Quay lại danh sách →</button>
          </div>
        `;
        return;
      }

      const item = st.queue[st.index];
      const pctProgress = st.queue.length ? Math.round(((st.index + 1) / st.queue.length) * 100) : 0;
      body.innerHTML = `
        <div style="max-width:620px; margin:0 auto;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.65rem;">
            <button class="btn btn-sm" onclick="app.brseWorkspace._exitDailyStudy()">← Thoát Flashcard</button>
            <span style="font-family:var(--font-mono); font-size:0.84rem; font-weight:700; color:var(--text-muted);">Thẻ ${st.index + 1} / ${st.queue.length}</span>
          </div>
          <div class="progress-bar" style="margin-bottom:1.1rem;"><div class="progress-fill" style="width:${pctProgress}%;"></div></div>
          <div class="brse-fc-scene">
            <div class="brse-fc-card ${st.flipped ? 'is-flipped' : ''}" id="brse-fc-card" onclick="app.brseWorkspace._flipDailyFlashcard()">
              <div class="brse-fc-face front">
                <div class="brse-word-jp" style="font-size:1.85rem;">${escapeHtml(item.word)}</div>
                ${item.reading ? `<div class="brse-reading" style="font-size:1rem; margin-top:0.3rem;">${escapeHtml(item.reading)}</div>` : ''}
                ${item.en ? `<span class="brse-en-badge" style="margin-top:0.45rem;">${escapeHtml(item.en)}</span>` : ''}
                <div style="margin-top:1.1rem; font-size:0.78rem; color:var(--text-muted);">Bấm vào thẻ hoặc Space để lật xem nghĩa</div>
              </div>
              <div class="brse-fc-face back" style="gap:0.55rem;">
                <div class="brse-meaning-vi" style="font-size:1.05rem;">${escapeHtml(item.vi)}</div>
                ${item.whenToUse ? `<div class="brse-usage-box"><strong>Khi nào dùng:</strong> ${escapeHtml(item.whenToUse)}</div>` : ''}
                ${item.example ? `<div class="brse-example-box">${escapeHtml(item.example)}</div>` : ''}
                ${item.note ? `<div class="brse-note-box">${escapeHtml(item.note)}</div>` : ''}
              </div>
            </div>
          </div>
          <div style="display:flex; justify-content:center; gap:0.75rem; margin-top:1rem; flex-wrap:wrap;">
            <button class="btn" onclick="app.brseWorkspace.speakDailyById('${item.id}')">${ICONS.speak} Nghe</button>
            <button class="btn brse-fc-btn-miss" onclick="app.brseWorkspace._markDailyFlashcard(false)">← Chưa nhớ</button>
            <button class="btn btn-primary brse-fc-btn-know" onclick="app.brseWorkspace._markDailyFlashcard(true)">Đã thuộc 済 →</button>
          </div>
          <div class="brse-kbd-hint">Phím tắt: <code>Space</code> Lật thẻ · <code>←</code> Chưa nhớ · <code>→</code> Đã thuộc</div>
        </div>
      `;
    }

    _renderDailyQuiz(body) {
      const st = this.dailyStudy;
      if (st.index >= st.queue.length) {
        const pct = Math.round((st.correct / st.queue.length) * 100);
        body.innerHTML = `
          <div class="quiz-question-box" style="max-width:520px; margin:0 auto; text-align:center; padding:2rem;">
            <div style="font-size:1.3rem; font-weight:800;">Hoàn thành Trắc nghiệm IT!</div>
            <div style="font-size:1rem; color:var(--text-muted); margin:0.55rem 0 1.2rem;">Đúng <strong>${st.correct} / ${st.queue.length}</strong> câu (<strong>${pct}%</strong>)</div>
            <button class="btn btn-primary" onclick="app.brseWorkspace._exitDailyStudy()">Quay lại danh sách →</button>
          </div>
        `;
        return;
      }

      const item = st.queue[st.index];
      const all = this.data.daily5 || [];
      const distractors = all
        .filter(x => x.id !== item.id && x.vi !== item.vi)
        .sort(() => Math.random() - 0.5)
        .slice(0, 3);
      const opts = [item, ...distractors].sort(() => Math.random() - 0.5);
      st.currentOpts = opts;
      st.answered = false;
      const pctProgress = st.queue.length ? Math.round(((st.index + 1) / st.queue.length) * 100) : 0;

      body.innerHTML = `
        <div style="max-width:680px; margin:0 auto;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.65rem;">
            <button class="btn btn-sm" onclick="app.brseWorkspace._exitDailyStudy()">← Thoát bài</button>
            <span style="font-family:var(--font-mono); font-size:0.84rem; font-weight:700; color:var(--text-muted);">Câu ${st.index + 1} / ${st.queue.length}</span>
          </div>
          <div class="progress-bar" style="margin-bottom:1.1rem;"><div class="progress-fill" style="width:${pctProgress}%;"></div></div>
          <div class="quiz-question-box">
            <div class="brse-quiz-kicker">
              <span>Chọn nghĩa tiếng Việt đúng nhất</span>
              ${item.setIndex ? `<span>Set ${item.setIndex}</span>` : ''}
            </div>
            <div style="display:flex; justify-content:space-between; align-items:center; gap:0.75rem;">
              <div>
                <div class="brse-word-jp" style="font-size:1.7rem;">${escapeHtml(item.word)}</div>
              </div>
              <button class="brse-icon-btn" onclick="app.brseWorkspace.speakDailyById('${item.id}')" title="Nghe phát âm">${ICONS.speak}</button>
            </div>
          </div>
          <div style="display:flex; flex-direction:column; gap:0.55rem;">
            ${opts.map((o, idx) => `
              <button class="it-practice-opt" id="brse-qopt-${idx}" onclick="app.brseWorkspace._selectDailyQuiz(${idx})">
                <span class="brse-keycap">${idx + 1}</span>
                <span class="brse-opt-text">${escapeHtml(o.vi)}</span>
              </button>
            `).join('')}
          </div>
          <div id="brse-qfb" class="brse-quiz-feedback" style="display:none;">
            <div class="brse-qfb-header">
              <div id="brse-qfb-title" class="brse-qfb-title"></div>
              <button class="btn btn-sm btn-primary" onclick="app.brseWorkspace._nextDailyQuiz()">Câu tiếp theo →</button>
            </div>
            ${(item.reading || item.en) ? `
              <div style="display:flex; gap:0.45rem; align-items:center; flex-wrap:wrap; margin-bottom:0.45rem;">
                ${item.reading ? `<span class="brse-reading" style="margin:0;">${escapeHtml(item.reading)}</span>` : ''}
                ${item.en ? `<span class="brse-en-badge" style="margin:0;">${escapeHtml(item.en)}</span>` : ''}
              </div>
            ` : ''}
            ${item.whenToUse ? `<div class="brse-usage-box"><strong>Khi nào dùng:</strong> ${escapeHtml(item.whenToUse)}</div>` : ''}
            ${item.example ? `<div class="brse-example-box" style="margin-top:0.45rem;">${escapeHtml(item.example)}</div>` : ''}
            ${item.note ? `<div class="brse-note-box" style="margin-top:0.45rem;">${escapeHtml(item.note)}</div>` : ''}
          </div>
          <div class="brse-kbd-hint">Phím tắt: <code>1–4</code> Chọn đáp án · <code>Enter</code> Câu tiếp theo</div>
        </div>
      `;
    }

    _selectDailyQuiz(oIdx) {
      const st = this.dailyStudy;
      if (!st || st.answered) return;
      st.answered = true;
      const item = st.queue[st.index];
      const chosen = st.currentOpts[oIdx];
      const ok = chosen.id === item.id;
      st.streak = ok ? (st.streak || 0) + 1 : 0;
      const prog = this.getProgress();
      const wIdx = prog.wrongDaily.indexOf(item.id);

      if (ok) {
        st.correct++;
        if (wIdx !== -1) {
          prog.wrongDaily.splice(wIdx, 1);
          this.saveProgress(prog);
        }
      } else if (wIdx === -1) {
        prog.wrongDaily.push(item.id);
        this.saveProgress(prog);
      }

      st.currentOpts.forEach((o, i) => {
        const el = document.getElementById(`brse-qopt-${i}`);
        if (!el) return;
        el.disabled = true;
        if (o.id === item.id) el.classList.add('correct');
        else if (i === oIdx && !ok) el.classList.add('incorrect');
      });

      if (window.BJTManga && typeof window.BJTManga.popSfx === 'function') {
        const chosenEl = document.getElementById(`brse-qopt-${oIdx}`);
        if (chosenEl) window.BJTManga.popSfx(chosenEl, ok, st.streak);
      }

      const fb = document.getElementById('brse-qfb');
      const ft = document.getElementById('brse-qfb-title');
      if (fb) {
        fb.style.display = 'block';
        fb.classList.remove('correct', 'incorrect');
        fb.classList.add(ok ? 'correct' : 'incorrect');
      }
      if (ft) {
        ft.style.color = ok ? '#15803d' : '#b91c1c';
        ft.textContent = ok ? 'Chính xác!' : `Chưa đúng — Đáp án đúng: ${item.vi}`;
      }
    }

    _nextDailyQuiz() {
      if (!this.dailyStudy) return;
      this.dailyStudy.index++;
      this.renderDaily();
    }

    // ==================== TAB 2: ON-JOB DICTIONARY ====================

    setDictSource(src) {
      this.dictSource = src;
      this.dictLimit = 50;
      document.querySelectorAll('#brse-dict-source-pills .it-pill-btn').forEach(b => {
        b.classList.toggle('active', b.dataset.dsrc === src);
      });
      this.renderDict();
    }

    loadMoreDict() {
      this.dictLimit += 50;
      this.renderDict();
    }

    toggleStarDict(id, btnEl) {
      const prog = this.getProgress();
      const idx = prog.starredDict.indexOf(id);
      const starred = idx === -1;
      if (starred) prog.starredDict.push(id);
      else prog.starredDict.splice(idx, 1);
      this.saveProgress(prog);
      if (btnEl) btnEl.classList.toggle('active', starred);
      if (this.dictSource === 'starred') this.renderDict();
    }

    renderDict() {
      const body = document.getElementById('brse-dict-body');
      const countEl = document.getElementById('brse-dict-count');
      if (!body || !this.data) return;

      const all = this.data.dictionary || [];
      const prog = this.getProgress();
      const q = (document.getElementById('brse-dict-search')?.value || '').trim().toLowerCase();

      const filtered = all.filter(item => {
        if (this.dictSource === 'starred') {
          if (!prog.starredDict.includes(item.id)) return false;
        } else if (this.dictSource !== 'all' && item.source !== this.dictSource) {
          return false;
        }
        if (q) {
          const hay = `${item.word} ${item.reading} ${item.hanViet} ${item.en} ${item.vi} ${item.example}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      const slice = filtered.slice(0, this.dictLimit);
      if (countEl) {
        countEl.textContent = `Hiển thị ${slice.length} / ${filtered.length} thuật ngữ (tổng ${all.length} từ On-job · Đã lưu ${prog.starredDict.length})`;
      }

      if (slice.length === 0) {
        body.innerHTML = '<div style="padding:2rem; text-align:center; color:var(--text-muted);">Không tìm thấy thuật ngữ phù hợp.</div>';
        return;
      }

      body.innerHTML = `
        <div class="brse-dict-list">
          ${slice.map(item => {
            const isStar = prog.starredDict.includes(item.id);
            return `
              <div class="brse-dict-row">
                <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:0.5rem;">
                  <div>
                    <div class="brse-word-jp" style="font-size:1.1rem;">${escapeHtml(item.word)}</div>
                    ${item.reading || item.hanViet ? `
                      <div class="brse-reading" style="font-size:0.78rem;">
                        ${escapeHtml(item.reading)}${item.reading && item.hanViet ? ' · ' : ''}${item.hanViet ? `[${escapeHtml(item.hanViet)}]` : ''}
                      </div>
                    ` : ''}
                  </div>
                  <div style="display:flex; gap:0.25rem; flex-shrink:0;">
                    <button class="brse-icon-btn" title="Nghe" onclick="app.brseWorkspace.speakDictById('${item.id}')">${ICONS.speak}</button>
                    <button class="brse-icon-btn" title="Copy" onclick="app.brseWorkspace.copyDictById('${item.id}')">${ICONS.copy}</button>
                    <button class="brse-icon-btn ${isStar ? 'active' : ''}" title="Lưu từ" onclick="app.brseWorkspace.toggleStarDict('${item.id}', this)">${ICONS.star}</button>
                  </div>
                </div>
                <div style="font-size:0.88rem; font-weight:600; color:var(--text);">${escapeHtml(item.vi)}</div>
                <div style="display:flex; gap:0.35rem; align-items:center; flex-wrap:wrap;">
                  <span class="brse-src-tag">${escapeHtml(item.sourceLabel)}</span>
                  ${item.en ? `<span class="brse-en-badge" style="margin-top:0;">${escapeHtml(item.en)}</span>` : ''}
                </div>
                ${item.example ? `<div style="font-size:0.76rem; color:var(--text-muted); margin-top:0.15rem;">${escapeHtml(item.example)}</div>` : ''}
              </div>
            `;
          }).join('')}
        </div>
        ${filtered.length > slice.length ? `
          <div style="text-align:center; margin-top:1.1rem;">
            <button class="btn" onclick="app.brseWorkspace.loadMoreDict()">Xem thêm ${Math.min(50, filtered.length - slice.length)} mục (còn ${filtered.length - slice.length})</button>
          </div>
        ` : ''}
      `;
    }

    // ==================== TAB 3: PHRASES & MAIL TEMPLATES ====================

    setPhraseCat(cat) {
      this.phraseCat = cat;
      this.phraseLimit = 40;
      document.querySelectorAll('#brse-phrase-pills .it-pill-btn').forEach(b => {
        b.classList.toggle('active', b.dataset.pcat === cat);
      });
      this.renderPhrases();
    }

    loadMorePhrases() {
      this.phraseLimit += 40;
      this.renderPhrases();
    }

    renderPhrases() {
      const body = document.getElementById('brse-phrases-body');
      const countEl = document.getElementById('brse-phrases-count');
      if (!body || !this.data) return;

      const all = this.data.phrases || [];
      const q = (document.getElementById('brse-phrases-search')?.value || '').trim().toLowerCase();

      const filtered = all.filter(item => {
        if (this.phraseCat !== 'all' && item.cat !== this.phraseCat) return false;
        if (q) {
          const hay = `${item.title} ${item.ja} ${item.reading} ${item.vi} ${item.example}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      const slice = filtered.slice(0, this.phraseLimit);
      if (countEl) {
        countEl.textContent = `Hiển thị ${slice.length} / ${filtered.length} mẫu câu & email thực chiến (tổng ${all.length})`;
      }

      if (slice.length === 0) {
        body.innerHTML = '<div style="padding:2rem; text-align:center; color:var(--text-muted);">Không tìm thấy mẫu câu phù hợp.</div>';
        return;
      }

      body.innerHTML = `
        <div class="brse-phrases-list">
          ${slice.map(item => {
            const copySource = item.ja || item.title || item.vi;
            return `
              <div class="brse-card">
                <div class="brse-card-head">
                  <div>
                    <span class="brse-src-tag">${escapeHtml(item.catLabel)}</span>
                    ${item.title ? `<div class="brse-word-jp" style="font-size:1.05rem; margin-top:0.35rem;">${escapeHtml(item.title)}</div>` : ''}
                    ${item.reading ? `<div class="brse-reading">${escapeHtml(item.reading)}</div>` : ''}
                  </div>
                  <div style="display:flex; gap:0.3rem; flex-shrink:0;">
                    ${item.ja ? `<button class="brse-icon-btn" title="Nghe" onclick="app.brseWorkspace.speakPhraseById('${item.id}')">${ICONS.speak}</button>` : ''}
                    <button class="brse-icon-btn" title="Copy" onclick="app.brseWorkspace.copyPhraseById('${item.id}')">${ICONS.copy}</button>
                  </div>
                </div>
                ${item.ja && item.ja !== item.title ? `<div class="brse-phrase-pre">${escapeHtml(item.ja)}</div>` : ''}
                ${item.vi ? `<div style="font-size:0.86rem; color:var(--text); line-height:1.6; white-space:pre-wrap;">${escapeHtml(item.vi)}</div>` : ''}
                ${item.example ? `<div class="brse-example-box">${escapeHtml(item.example)}</div>` : ''}
              </div>
            `;
          }).join('')}
        </div>
        ${filtered.length > slice.length ? `
          <div style="text-align:center; margin-top:1.1rem;">
            <button class="btn" onclick="app.brseWorkspace.loadMorePhrases()">Xem thêm ${Math.min(40, filtered.length - slice.length)} mục (còn ${filtered.length - slice.length})</button>
          </div>
        ` : ''}
      `;
    }
  }

  global.BRSEWorkspace = BRSEWorkspace;
})(window);
