/**
 * Standalone Mimikara Oboeru & Shinkanzen Master (N2 & N1) Workspace Component
 * Tabs:
 *   1. Từ vựng Mimikara (N2 1.155 từ · N1 1.170 từ + 26 コラム)
 *   2. Ngữ pháp Shinkanzen (N2 185 mẫu · N1 97 mẫu 1課–20課)
 *   3. Luyện đề chuẩn JLPT (Đề thật 練習問題 II · 問題 · 模擬試験 · CBT Timer)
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

  function getExJa(ex) {
    return ex ? String(ex.ja || ex.jp || '') : '';
  }

  function safeJsStr(val) {
    return JSON.stringify(String(val == null ? '' : val)).replace(/"/g, '&quot;');
  }

  const STORAGE_KEY = 'kanji_mimi_progress_v1';
  const LEVEL_KEY = 'kanji_mimi_level';

  const ICONS = {
    speak: '<svg class="mimi-svg" viewBox="0 0 24 24"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>',
    check: '<svg class="mimi-svg" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg>',
    cards: '<svg class="mimi-svg" viewBox="0 0 24 24"><rect width="14" height="18" x="7" y="4" rx="2"/><path d="M3 8v10a2 2 0 0 0 2 2h10"/></svg>',
    bolt: '<svg class="mimi-svg" viewBox="0 0 24 24"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>'
  };

  class MimiWorkspace {
    constructor(app) {
      this.app = app;
      this.level = localStorage.getItem(LEVEL_KEY) === 'N1' ? 'N1' : 'N2';
      this.cache = {
        N1: { vocab: null, grammar: null },
        N2: { vocab: null, grammar: null }
      };
      this.subView = 'vocab'; // 'vocab' | 'grammar' | 'exam'
      this.vocabUnit = 'all'; // 'all' | number | 'columns'
      this.vocabStatus = 'all'; // 'all' | 'todo' | 'done'
      this.vocabLimit = 40;
      this._lastVocabQuery = '';
      this.grammarLesson = 'all';
      this.grammarLimit = 30;
      this._lastGrammarQuery = '';
      this.fcState = null;   // { kind: 'vocab'|'grammar', queue, index, flipped }
      this.examState = null; // { mode, label, queue, index, answered, selected, correct, streak, results, timerSec, timerId }
      this.vocabUnitPickerOpen = false;
      this._navSeq = 0;
      this._levelSeq = 0;
      this._bindKeys();
    }

    _bindKeys() {
      document.addEventListener('keydown', (e) => {
        if (document.documentElement.getAttribute('data-workspace') !== 'mimi') return;
        const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
        if (tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target && e.target.isContentEditable)) return;

        if ((this.subView === 'exam' || this.subView === 'vocab') && this.examState) {
          const st = this.examState;
          if (st.index >= st.queue.length) return;
          if (!st.answered && e.key >= '1' && e.key <= '4') {
            const idx = parseInt(e.key, 10) - 1;
            const q = st.queue[st.index];
            if (q && q.options && idx < q.options.length) {
              e.preventDefault();
              this._selectExamOpt(idx);
            }
          } else if (st.answered && e.key === 'Enter') {
            e.preventDefault();
            this._nextExamQuestion();
          }
        } else if (this.fcState) {
          const st = this.fcState;
          if (st.index >= st.queue.length) return;
          if (e.code === 'Space' || e.key === ' ') {
            e.preventDefault();
            this._flipFlashcard();
          } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            this._markFlashcard(false);
          } else if (e.key === 'ArrowRight') {
            e.preventDefault();
            this._markFlashcard(true);
          }
        }
      });
    }

    getProgress() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          return {
            masteredVocab: Array.isArray(parsed.masteredVocab) ? parsed.masteredVocab : [],
            masteredGrammar: Array.isArray(parsed.masteredGrammar) ? parsed.masteredGrammar : [],
            doneQuestions: Array.isArray(parsed.doneQuestions) ? parsed.doneQuestions : [],
            wrongQuestions: Array.isArray(parsed.wrongQuestions) ? parsed.wrongQuestions : []
          };
        }
      } catch (e) {}
      return { masteredVocab: [], masteredGrammar: [], doneQuestions: [], wrongQuestions: [] };
    }

    saveProgress(prog) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prog));
    }

    _stopExamTimer() {
      if (this.examState && this.examState.timerId) {
        clearInterval(this.examState.timerId);
        this.examState.timerId = null;
      }
    }

    _syncLevelButtons() {
      document.querySelectorAll('.mimi-level-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.mlevel === this.level);
      });
    }

    async setLevel(lv) {
      if (lv !== 'N1' && lv !== 'N2') return;
      if (this.level === lv && this.cache[lv].vocab && this.cache[lv].grammar) {
        this._syncLevelButtons();
        return;
      }

      const goingToN1 = lv === 'N1';
      const seq = ++this._levelSeq;
      this._stopExamTimer();
      this.level = lv;
      localStorage.setItem(LEVEL_KEY, lv);
      this.vocabUnit = 'all';
      this.vocabLimit = 40;
      this.grammarLesson = 'all';
      this.grammarLimit = 30;
      this.fcState = null;
      this.examState = null;
      this.vocabUnitPickerOpen = false;

      const stage = document.getElementById('mimi-stage');
      const curtain = document.getElementById('mimi-level-curtain');
      const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (reducedMotion || !stage || !curtain) {
        this._syncLevelButtons();
        const ok = await this.ensureDataLoaded();
        if (!ok || seq !== this._levelSeq) return;
        this._renderCurrentSubView();
        return;
      }

      const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
      const headerEl = document.querySelector('header');
      const headerH = headerEl ? Math.max(0, Math.round(headerEl.getBoundingClientRect().bottom)) : 64;
      curtain.style.setProperty('--mimi-header-h', `${headerH}px`);

      const codeEl = document.getElementById('mimi-curtain-code');
      const subEl = document.getElementById('mimi-curtain-sub');
      if (codeEl) codeEl.textContent = lv;
      if (subEl) {
        subEl.textContent = lv === 'N1'
          ? '耳から覚える N1 · 新完全マスター N1'
          : '耳から覚える N2 · 新完全マスター N2';
      }

      const loadPromise = this.ensureDataLoaded({ silent: true });

      try {
        stage.classList.remove('is-sliding-out-left', 'is-sliding-out-right', 'is-pre-enter-right', 'is-pre-enter-left', 'is-sliding-in');
        curtain.classList.remove('from-right', 'from-left', 'enter', 'exit-left', 'exit-right');
        curtain.classList.add(goingToN1 ? 'from-right' : 'from-left');
        document.body.classList.add('mimi-level-sliding');
        void curtain.offsetWidth;

        stage.classList.add(goingToN1 ? 'is-sliding-out-left' : 'is-sliding-out-right');
        curtain.classList.remove('from-right', 'from-left');
        curtain.classList.add('enter');

        await wait(320);
        if (seq !== this._levelSeq) return;

        const [ok] = await Promise.all([loadPromise, wait(240)]);
        if (seq !== this._levelSeq) return;

        this._syncLevelButtons();
        if (ok) {
          try {
            this._renderCurrentSubView();
          } catch (renderErr) {
            console.error('[MimiWorkspace] render error:', renderErr);
          }
        } else {
          const target = document.getElementById('mimi-vocab-body')
            || document.getElementById('mimi-grammar-body')
            || document.getElementById('mimi-exam-body');
          if (target) {
            target.innerHTML = `<div style="color:var(--danger); padding:2rem; text-align:center;">Không thể tải dữ liệu ${lv}. Vui lòng thử lại.</div>`;
          }
        }
        window.scrollTo({ top: 0, behavior: 'instant' });

        stage.classList.remove('is-sliding-out-left', 'is-sliding-out-right');
        stage.classList.add(goingToN1 ? 'is-pre-enter-right' : 'is-pre-enter-left');
        void stage.offsetWidth;

        curtain.classList.remove('enter');
        curtain.classList.add(goingToN1 ? 'exit-left' : 'exit-right');
        stage.classList.remove('is-pre-enter-right', 'is-pre-enter-left');
        stage.classList.add('is-sliding-in');

        await wait(350);
      } finally {
        if (seq === this._levelSeq) {
          stage.classList.remove('is-sliding-out-left', 'is-sliding-out-right', 'is-pre-enter-right', 'is-pre-enter-left', 'is-sliding-in');
          curtain.classList.remove('exit-left', 'exit-right', 'from-left', 'from-right', 'enter');
          document.body.classList.remove('mimi-level-sliding');
        }
      }
    }

    async ensureDataLoaded(opts = {}) {
      const { silent = false } = opts;
      const lv = this.level;
      const entry = this.cache[lv];
      if (entry.vocab && entry.grammar) return true;

      const target = document.getElementById('mimi-vocab-body')
        || document.getElementById('mimi-grammar-body')
        || document.getElementById('mimi-exam-body');
      if (!silent && target) {
        target.innerHTML = `<div style="color:var(--text-muted); padding:2rem; text-align:center;">Đang tải giáo trình Mimikara &amp; Shinkanzen ${lv}...</div>`;
      }

      try {
        const slug = lv.toLowerCase();
        const [vRes, gRes] = await Promise.all([
          entry.vocab ? Promise.resolve(null) : fetch(`/data/mimi-vocab-${slug}.json?v=2`),
          entry.grammar ? Promise.resolve(null) : fetch(`/data/mimi-grammar-${slug}.json?v=2`)
        ]);
        if (vRes) {
          if (!vRes.ok) throw new Error('Vocab HTTP ' + vRes.status);
          entry.vocab = await vRes.json();
        }
        if (gRes) {
          if (!gRes.ok) throw new Error('Grammar HTTP ' + gRes.status);
          entry.grammar = await gRes.json();
        }
        return true;
      } catch (e) {
        if (!silent && target) {
          target.innerHTML = `<div style="color:var(--danger); padding:2rem; text-align:center;">Không thể tải dữ liệu ${lv}. Vui lòng thử lại.</div>`;
        }
        return false;
      }
    }

    _curVocab() {
      return this.cache[this.level].vocab;
    }

    _curGrammar() {
      return this.cache[this.level].grammar;
    }

    _renderCurrentSubView() {
      if (this.subView === 'vocab') this.renderVocab();
      else if (this.subView === 'grammar') this.renderGrammar();
      else if (this.subView === 'exam') this.renderExam();
    }

    async navigateSubView(subView) {
      const navId = (this._navSeq = (this._navSeq || 0) + 1);
      this._levelSeq++;
      const stage = document.getElementById('mimi-stage');
      const curtain = document.getElementById('mimi-level-curtain');
      if (stage) stage.classList.remove('is-sliding-out-left', 'is-sliding-out-right', 'is-pre-enter-right', 'is-pre-enter-left', 'is-sliding-in');
      if (curtain) curtain.classList.remove('exit-left', 'exit-right', 'from-left', 'from-right', 'enter');
      document.body.classList.remove('mimi-level-sliding');
      this._stopExamTimer();
      this.subView = subView;
      this.fcState = null;
      this.examState = null;
      this.vocabUnitPickerOpen = false;

      if (this.app.currentView !== 'mimi') {
        this.app.navigate('mimi');
      }

      this._syncLevelButtons();
      document.querySelectorAll('.mimi-nav-btn, .mimi-mobile-nav-item').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.mimisub === subView);
      });

      const hashMap = { vocab: '#mimi', grammar: '#mimi/grammar', exam: '#mimi/exam' };
      if (hashMap[subView] && window.location.hash !== hashMap[subView]) {
        history.replaceState(null, '', hashMap[subView]);
      }

      ['mimi-vocab-panel', 'mimi-grammar-panel', 'mimi-exam-panel'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.style.display = 'none';
      });
      const panelMap = {
        vocab: 'mimi-vocab-panel',
        grammar: 'mimi-grammar-panel',
        exam: 'mimi-exam-panel'
      };
      const targetPanel = document.getElementById(panelMap[subView]);
      if (targetPanel) targetPanel.style.display = 'block';

      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      if (this._navSeq !== navId || this.subView !== subView) return;

      const ok = await this.ensureDataLoaded();
      if (!ok || this._navSeq !== navId || this.subView !== subView) return;

      this._renderCurrentSubView();
    }

    speak(text) {
      if (!text) return;
      if (this.app && typeof this.app.speakText === 'function') {
        this.app.speakText(text);
      } else if ('speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(text);
          u.lang = 'ja-JP';
          u.rate = 0.95;
          window.speechSynthesis.speak(u);
        } catch (e) {}
      }
    }

    // ==================== TAB 1: MIMIKARA VOCAB ====================

    setVocabUnit(u) {
      this.vocabUnit = u === 'all' || u === 'columns' ? u : Number(u);
      this.vocabLimit = 40;
      this.fcState = null;
      this.examState = null;
      this.vocabUnitPickerOpen = false;
      this.renderVocab();
    }

    setVocabStatus(st) {
      this.vocabStatus = st;
      this.vocabLimit = 40;
      this.fcState = null;
      this.vocabUnitPickerOpen = false;
      this.renderVocab();
    }

    loadMoreVocab() {
      this.vocabLimit += 40;
      this.renderVocab();
    }

    getFilteredVocab() {
      const vd = this._curVocab();
      const words = (vd && vd.words) || [];
      const prog = this.getProgress();
      const q = (document.getElementById('mimi-vocab-search')?.value || '').trim().toLowerCase();

      return words.filter(w => {
        if (typeof this.vocabUnit === 'number' && w.unit !== this.vocabUnit) return false;
        const done = prog.masteredVocab.includes(w.id);
        if (this.vocabStatus === 'done' && !done) return false;
        if (this.vocabStatus === 'todo' && done) return false;
        if (q) {
          const hay = [
            w.word, w.reading, w.han_viet, w.meaning, w.noteVi || '',
            (w.collocations || []).join(' '),
            (w.compounds || []).join(' '),
            (w.synonyms || []).join(' '),
            (w.antonyms || []).join(' '),
            (w.related || []).join(' ')
          ].join(' ').toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
    }

    toggleMasteredVocab(id, btnEl) {
      const prog = this.getProgress();
      const idx = prog.masteredVocab.indexOf(id);
      const isNow = idx === -1;
      if (isNow) prog.masteredVocab.push(id);
      else prog.masteredVocab.splice(idx, 1);
      this.saveProgress(prog);

      const vd = this._curVocab();
      const words = (vd && vd.words) || [];
      const doneCount = words.filter(w => prog.masteredVocab.includes(w.id)).length;
      const statsEl = document.getElementById('mimi-vocab-progress');
      if (statsEl) statsEl.textContent = `Đã thuộc ${doneCount}/${words.length} từ ${this.level}`;

      const card = btnEl ? btnEl.closest('.mimi-vocab-card') : null;
      if (card) {
        card.classList.toggle('mastered', isNow);
        btnEl.classList.toggle('active', isNow);
        const stamp = card.querySelector('.bjt-hanko-stamp');
        if (isNow && !stamp) {
          card.insertAdjacentHTML('afterbegin', '<span class="bjt-hanko-stamp" aria-hidden="true">済</span>');
        } else if (!isNow && stamp) {
          stamp.remove();
        }
      }
    }

    startVocabFlashcard() {
      const pool = this.getFilteredVocab();
      if (!pool.length) {
        this.app.showToast('Không có từ nào trong bộ lọc hiện tại.');
        return;
      }
      this._stopExamTimer();
      this.examState = null;
      this.vocabUnitPickerOpen = false;
      const prog = this.getProgress();
      const unmastered = pool.filter(w => !prog.masteredVocab.includes(w.id));
      const queue = (unmastered.length ? unmastered : pool).slice().sort(() => Math.random() - 0.5).slice(0, 35);
      this.fcState = { kind: 'vocab', queue, index: 0, flipped: false };
      this.renderVocab();
    }

    _buildVocabUnitExamPool(unitNum) {
      const vd = this._curVocab();
      const u = Number(unitNum);
      const stripFuri = s => String(s || '').replace(/[（(][ぁ-ん]{1,8}[）)]/g, '');
      const hasVi = s => /[àáảãạăắằẳẵặâấầẩẫậèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵđ]/i.test(String(s || ''));
      const out = [];
      const seenIds = new Set();

      const unitExams = ((vd && vd.exams) || []).filter(q => Number(q.unit) === u);
      unitExams.forEach(q => {
        if (seenIds.has(q.id)) return;
        seenIds.add(q.id);
        out.push({
          id: q.id,
          kind: 'vocab',
          source: q.source || `Mimikara ${this.level} Unit ${String(u).padStart(2, '0')}`,
          questionJa: stripFuri(q.questionJa),
          questionVi: q.questionVi || '',
          options: (q.options || []).map(stripFuri),
          answerIndex: q.answerIndex,
          explanationVi: q.explanationVi
        });
      });

      if (out.length < 15) {
        const allWords = ((vd && vd.words) || []).filter(w => !hasVi(w.word) && w.examples && w.examples.length);
        const unitWords = allWords.filter(w => Number(w.unit) === u);
        const candPool = unitWords.length >= 6 ? unitWords : allWords;
        unitWords.forEach(w => {
          const ex = w.examples.find(e => {
            const j = getExJa(e);
            return j && j.includes(w.word) && !hasVi(j);
          });
          if (!ex) return;
          const exJa = getExJa(ex);
          const cloze = stripFuri(exJa).replace(w.word, '（　　　）');
          if (!cloze.includes('（　　　）')) return;
          const dist = candPool
            .filter(c => c.id !== w.id && c.word !== w.word && !hasVi(c.word))
            .sort(() => Math.random() - 0.5)
            .slice(0, 3);
          if (dist.length < 3) return;
          const opts = [{ t: w.word, ok: true }, ...dist.map(d => ({ t: d.word, ok: false }))].sort(() => Math.random() - 0.5);
          const qid = `vq_${w.id}`;
          if (seenIds.has(qid)) return;
          seenIds.add(qid);
          out.push({
            id: qid,
            kind: 'vocab',
            source: `Từ vựng ${this.level} · Unit ${String(u).padStart(2, '0')}`,
            questionJa: cloze,
            questionVi: ex.vi || `${exJa} (${w.meaning})`,
            options: opts.map(o => o.t),
            answerIndex: opts.findIndex(o => o.ok),
            explanationVi: `Đáp án đúng: 「${w.word}」 (${w.reading}${w.han_viet ? ` · ${w.han_viet}` : ''}) — ${w.meaning}. Câu hoàn chỉnh: ${exJa}`
          });
        });
      }

      return out;
    }

    handleVocabUnitTestClick() {
      if (typeof this.vocabUnit === 'number') {
        this.startVocabUnitTest(this.vocabUnit);
        return;
      }
      this._stopExamTimer();
      this.fcState = null;
      this.examState = null;
      this.vocabUnitPickerOpen = !this.vocabUnitPickerOpen;
      this.renderVocab();
    }

    _closeUnitTestPicker() {
      this.vocabUnitPickerOpen = false;
      this.renderVocab();
    }

    startVocabUnitTest(unitNum) {
      const pool = this._buildVocabUnitExamPool(unitNum);
      if (!pool.length) {
        this.app.showToast(`Chưa có câu hỏi cho Unit ${unitNum}.`);
        return;
      }
      this.fcState = null;
      this.vocabUnitPickerOpen = false;
      const uPad = String(unitNum).padStart(2, '0');
      const queue = pool.slice().sort(() => Math.random() - 0.5).slice(0, 20);
      this.startExam({
        mode: 'vocab_unit',
        customQueue: queue,
        label: `Test Unit ${uPad} (${this.level})`
      });
    }

    startVocabRandomTest() {
      const pool = this._buildExamPool('vocab');
      if (!pool.length) {
        this.app.showToast('Chưa đủ dữ liệu đề từ vựng.');
        return;
      }
      this.fcState = null;
      this.vocabUnitPickerOpen = false;
      const queue = pool.slice().sort(() => Math.random() - 0.5).slice(0, 20);
      this.startExam({
        mode: 'vocab_random',
        customQueue: queue,
        label: `Test ngẫu nhiên Từ vựng ${this.level} (20 câu)`
      });
    }

    renderVocab() {
      const body = document.getElementById('mimi-vocab-body');
      const unitPills = document.getElementById('mimi-vocab-unit-pills');
      const statusPills = document.getElementById('mimi-vocab-status-pills');
      const searchWrap = document.getElementById('mimi-vocab-search-wrap');
      const statsEl = document.getElementById('mimi-vocab-progress');
      const subtitleEl = document.getElementById('mimi-vocab-subtitle');
      const vd = this._curVocab();
      if (!body || !vd) return;

      const words = vd.words || [];
      const units = vd.units || [];
      const columns = vd.columns || [];
      const prog = this.getProgress();
      const doneCount = words.filter(w => prog.masteredVocab.includes(w.id)).length;

      if (statsEl) statsEl.textContent = `Đã thuộc ${doneCount}/${words.length} từ ${this.level}`;
      if (subtitleEl) {
        subtitleEl.textContent = this.level === 'N1'
          ? `Mimikara Oboeru N1 · ${words.length} từ kèm Liên ngữ (連), Hợp thành (合), Đồng/Trái nghĩa & ${columns.length} コラム.`
          : `Mimikara Oboeru N2 · ${words.length} từ kèm Hán Việt, Pitch Accent, Liên ngữ (連), Hợp thành (合) & ${columns.length} コラム.`;
      }

      const unitTestLbl = document.getElementById('mimi-vocab-unit-test-label');
      if (unitTestLbl) {
        unitTestLbl.textContent = typeof this.vocabUnit === 'number'
          ? `Test Unit ${String(this.vocabUnit).padStart(2, '0')}`
          : 'Test từng Unit';
      }

      const hideFilters = !!this.fcState || !!this.examState || !!this.vocabUnitPickerOpen;
      if (unitPills) unitPills.style.display = hideFilters ? 'none' : '';
      if (statusPills) statusPills.style.display = (hideFilters || this.vocabUnit === 'columns') ? 'none' : '';
      if (searchWrap) searchWrap.style.display = (hideFilters || this.vocabUnit === 'columns') ? 'none' : '';

      if (this.examState && this.subView === 'vocab') {
        if (this.examState.index >= this.examState.queue.length) {
          this._renderExamSummary(body);
        } else {
          this._renderExamQuestion(body);
        }
        return;
      }

      if (this.vocabUnitPickerOpen) {
        body.innerHTML = `
          <div>
            <div style="display:flex; justify-content:space-between; align-items:center; gap:0.75rem; margin-bottom:0.9rem; flex-wrap:wrap;">
              <button class="btn btn-sm" onclick="app.mimiWorkspace._closeUnitTestPicker()">← Quay lại từ vựng</button>
              <span style="font-size:0.86rem; font-weight:700; color:var(--text-muted);">Chọn 1 Unit để làm bài kiểm tra ${this.level} (tối đa 20 câu)</span>
            </div>
            <div class="mimi-unit-test-grid">
              ${units.map(u => {
                const qCount = this._buildVocabUnitExamPool(u.unit).length;
                return `
                  <button type="button" class="mimi-unit-test-card" onclick="app.mimiWorkspace.startVocabUnitTest(${u.unit})">
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem;">
                      <span class="mimi-num-badge">UNIT ${String(u.unit).padStart(2, '0')}</span>
                      <span style="font-family:var(--font-mono); font-size:0.74rem; font-weight:700; color:var(--text-muted);">${qCount} câu</span>
                    </div>
                    <div style="font-family:var(--font-jp); font-weight:800; font-size:0.96rem; color:var(--text);">${escapeHtml(u.titleJp || u.title)}</div>
                    ${u.titleVi ? `<div style="font-size:0.78rem; color:var(--text-muted);">${escapeHtml(u.titleVi)}</div>` : ''}
                    <div style="font-size:0.78rem; font-weight:800; color:var(--primary); margin-top:0.2rem;">Làm bài test Unit →</div>
                  </button>
                `;
              }).join('')}
            </div>
          </div>
        `;
        return;
      }

      if (this.fcState && this.fcState.kind === 'vocab') {
        this._renderFlashcard(body);
        return;
      }

      if (unitPills) {
        let html = `<button class="it-pill-btn ${this.vocabUnit === 'all' ? 'active' : ''}" onclick="app.mimiWorkspace.setVocabUnit('all')">Tất cả (${words.length})</button>`;
        units.forEach(u => {
          html += `<button class="it-pill-btn ${this.vocabUnit === u.unit ? 'active' : ''}" onclick="app.mimiWorkspace.setVocabUnit(${u.unit})">${escapeHtml(u.titleJp || u.title)} (${u.count})</button>`;
        });
        if (columns.length > 0) {
          html += `<button class="it-pill-btn ${this.vocabUnit === 'columns' ? 'active' : ''}" onclick="app.mimiWorkspace.setVocabUnit('columns')">${columns.length} コラム Chuyên đề (${columns.length})</button>`;
        }
        unitPills.innerHTML = html;
      }

      if (statusPills) {
        statusPills.innerHTML = [
          { k: 'all', label: 'Tất cả trạng thái' },
          { k: 'todo', label: 'Chưa thuộc' },
          { k: 'done', label: 'Đã thuộc 済' }
        ].map(p => `<button class="it-pill-btn ${this.vocabStatus === p.k ? 'active' : ''}" onclick="app.mimiWorkspace.setVocabStatus('${p.k}')">${p.label}</button>`).join('');
      }

      if (this.vocabUnit === 'columns') {
        body.innerHTML = `
          <div class="mimi-col-grid">
            ${columns.map(c => `
              <div class="mimi-col-card">
                <div style="display:flex; justify-content:space-between; align-items:center;">
                  <span class="mimi-num-badge">コラム ${c.num}</span>
                </div>
                <div style="font-family:var(--font-jp); font-weight:800; font-size:1.05rem;">${escapeHtml(c.titleJp)}</div>
                <div style="font-size:0.86rem; font-weight:700; color:var(--primary);">${escapeHtml(c.titleVi)}</div>
                <div style="display:flex; flex-direction:column; gap:0.32rem; margin-top:0.25rem;">
                  ${(c.items || []).map(it => `
                    <div style="font-size:0.8rem; border-top:1px dashed var(--border-strong); padding-top:0.28rem;">
                      <strong style="font-family:var(--font-jp); color:var(--text);">${escapeHtml(it.word)}</strong>
                      ${it.reading ? `<span style="color:var(--text-muted);"> (${escapeHtml(it.reading)})</span>` : ''}
                      — <span style="color:var(--text);">${escapeHtml(it.vi)}</span>
                    </div>
                  `).join('')}
                </div>
              </div>
            `).join('')}
          </div>
        `;
        return;
      }

      const curQ = (document.getElementById('mimi-vocab-search')?.value || '').trim().toLowerCase();
      if (curQ !== this._lastVocabQuery) {
        this._lastVocabQuery = curQ;
        this.vocabLimit = 40;
      }

      const list = this.getFilteredVocab();
      if (!list.length) {
        body.innerHTML = '<div style="padding:2rem; text-align:center; color:var(--text-muted);">Không tìm thấy từ vựng phù hợp.</div>';
        return;
      }

      const shown = list.slice(0, this.vocabLimit);
      body.innerHTML = `
        <div class="mimi-vocab-grid">
          ${shown.map(w => {
            const isDone = prog.masteredVocab.includes(w.id);
            const pitchTxt = (w.pitch_accent && w.pitch_accent.length) ? w.pitch_accent.join('/') : '';
            const safeWord = safeJsStr(w.word);
            return `
              <div class="mimi-vocab-card ${isDone ? 'mastered' : ''}">
                ${isDone ? '<span class="bjt-hanko-stamp" aria-hidden="true">済</span>' : ''}
                <div class="mimi-word-top">
                  <div>
                    <div style="display:flex; gap:0.35rem; align-items:center; flex-wrap:wrap; margin-bottom:0.25rem;">
                      <span class="mimi-num-badge">#${w.num}</span>
                      ${w.han_viet ? `<span class="mimi-hv-badge">${escapeHtml(w.han_viet)}</span>` : ''}
                      ${pitchTxt ? `<span class="mimi-pitch-badge" title="Trọng âm Pitch Accent">[${escapeHtml(pitchTxt)}]</span>` : ''}
                    </div>
                    <div class="mimi-word-jp">${escapeHtml(w.word)}</div>
                    ${w.reading && w.reading !== w.word ? `<div class="mimi-reading-jp">${escapeHtml(w.reading)}</div>` : ''}
                    ${w.particle ? `<div class="mimi-particle-line">${escapeHtml(w.particle)}</div>` : ''}
                  </div>
                  <div style="display:flex; gap:0.3rem; flex-shrink:0;">
                    <button class="mimi-icon-btn" title="Nghe phát âm" onclick="app.mimiWorkspace.speak(${safeWord})">${ICONS.speak}</button>
                    <button class="mimi-icon-btn ${isDone ? 'active' : ''}" title="${isDone ? 'Đã thuộc' : 'Đánh dấu đã thuộc'}" onclick="app.mimiWorkspace.toggleMasteredVocab('${w.id}', this)">${ICONS.check}</button>
                  </div>
                </div>

                <div class="mimi-meaning-vi">${escapeHtml(w.meaning)}</div>

                ${(w.examples && w.examples.length) ? `
                  <div class="mimi-ex-box">
                    ${w.examples.slice(0, 2).map(ex => `
                      <div>
                        <div class="mimi-ex-ja">${escapeHtml(getExJa(ex))}</div>
                        ${ex.vi ? `<div class="mimi-ex-vi">${escapeHtml(ex.vi)}</div>` : ''}
                      </div>
                    `).join('')}
                  </div>
                ` : ''}

                ${(w.collocations?.length || w.compounds?.length || w.synonyms?.length || w.antonyms?.length || w.related?.length || w.noteVi) ? `
                  <div class="mimi-meta-rows">
                    ${w.collocations?.length ? `<div class="mimi-tag-row"><span class="mimi-mtag col">連</span><span>${escapeHtml(w.collocations.join('、'))}</span></div>` : ''}
                    ${w.compounds?.length ? `<div class="mimi-tag-row"><span class="mimi-mtag cmp">合</span><span>${escapeHtml(w.compounds.join('、'))}</span></div>` : ''}
                    ${w.synonyms?.length ? `<div class="mimi-tag-row"><span class="mimi-mtag syn">類</span><span>${escapeHtml(w.synonyms.join('、'))}</span></div>` : ''}
                    ${w.antonyms?.length ? `<div class="mimi-tag-row"><span class="mimi-mtag ant">対</span><span>${escapeHtml(w.antonyms.join('、'))}</span></div>` : ''}
                    ${w.related?.length ? `<div class="mimi-tag-row"><span class="mimi-mtag rel">関</span><span>${escapeHtml(w.related.join('、'))}</span></div>` : ''}
                    ${w.noteVi ? `<div class="mimi-tag-row"><span class="mimi-mtag note">※</span><span style="color:var(--text-muted);">${escapeHtml(w.noteVi)}</span></div>` : ''}
                  </div>
                ` : ''}

                ${(w.kanji_details && w.kanji_details.length) ? `
                  <div class="mimi-kanji-chips">
                    ${w.kanji_details.map(kd => `
                      <span class="mimi-kanji-chip" title="On: ${(kd.on_readings || []).join(', ')} | Kun: ${(kd.kun_readings || []).join(', ')}">
                        <strong>${escapeHtml(kd.kanji)}</strong> (${escapeHtml((kd.han_viet || []).join('/'))})
                      </span>
                    `).join('')}
                  </div>
                ` : ''}
              </div>
            `;
          }).join('')}
        </div>
        ${list.length > shown.length ? `
          <div style="text-align:center; margin-top:1.15rem;">
            <button class="btn" onclick="app.mimiWorkspace.loadMoreVocab()">Xem thêm (+40 / còn ${list.length - shown.length} từ)</button>
          </div>
        ` : ''}
      `;
    }

    // ==================== TAB 2: SHINKANZEN GRAMMAR ====================

    setGrammarLesson(les) {
      this.grammarLesson = (les === 'all' || les === 'tables') ? les : Number(les);
      this.grammarLimit = 30;
      this.fcState = null;
      this.renderGrammar();
    }

    loadMoreGrammar() {
      this.grammarLimit += 30;
      this.renderGrammar();
    }

    jumpToPattern(pat) {
      const inp = document.getElementById('mimi-grammar-search');
      this.grammarLesson = 'all';
      this.fcState = null;
      if (inp) inp.value = String(pat || '').replace(/^[〜～]+/, '');
      this.renderGrammar();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    toggleGrammarCard(id) {
      const card = document.querySelector(`.mimi-gr-card[data-gid="${id}"]`);
      if (card) card.classList.toggle('is-open');
    }

    toggleAllGrammar(openAll) {
      document.querySelectorAll('#mimi-grammar-wrap .mimi-gr-card').forEach(el => {
        el.classList.toggle('is-open', !!openAll);
      });
    }

    toggleMasteredGrammar(id, event) {
      if (event) event.stopPropagation();
      const prog = this.getProgress();
      const idx = prog.masteredGrammar.indexOf(id);
      const isNow = idx === -1;
      if (isNow) prog.masteredGrammar.push(id);
      else prog.masteredGrammar.splice(idx, 1);
      this.saveProgress(prog);

      const gd = this._curGrammar();
      const patterns = (gd && gd.patterns) || [];
      const done = patterns.filter(p => prog.masteredGrammar.includes(p.id)).length;
      const statsEl = document.getElementById('mimi-grammar-progress');
      if (statsEl) statsEl.textContent = `Đã thuộc ${done}/${patterns.length} mẫu ${this.level}`;

      const card = document.querySelector(`.mimi-gr-card[data-gid="${id}"]`);
      if (card) {
        card.classList.toggle('is-done', isNow);
        const btn = card.querySelector('.mimi-gr-check-btn');
        if (btn) btn.classList.toggle('active', isNow);
      }
    }

    getFilteredGrammar() {
      const gd = this._curGrammar();
      const patterns = (gd && gd.patterns) || [];
      const q = (document.getElementById('mimi-grammar-search')?.value || '').trim().toLowerCase();
      return patterns.filter(p => {
        if (this.grammarLesson !== 'all' && Number(p.lesson) !== this.grammarLesson) return false;
        if (q) {
          const hay = `${p.pattern} ${p.formation || ''} ${p.meaningVi || ''} ${p.meaningJp || ''} ${p.meaning || ''} ${p.nuanceVi || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
    }

    startGrammarFlashcard() {
      const pool = this.getFilteredGrammar();
      if (!pool.length) {
        this.app.showToast('Không có mẫu ngữ pháp nào trong bộ lọc.');
        return;
      }
      const prog = this.getProgress();
      const unmastered = pool.filter(p => !prog.masteredGrammar.includes(p.id));
      const queue = (unmastered.length ? unmastered : pool).slice().sort(() => Math.random() - 0.5).slice(0, 30);
      this.fcState = { kind: 'grammar', queue, index: 0, flipped: false };
      this.renderGrammar();
    }

    renderGrammar() {
      const body = document.getElementById('mimi-grammar-body');
      const pillsEl = document.getElementById('mimi-grammar-lesson-pills');
      const searchWrap = document.getElementById('mimi-grammar-search-wrap');
      const statsEl = document.getElementById('mimi-grammar-progress');
      const subtitleEl = document.getElementById('mimi-grammar-subtitle');
      const gd = this._curGrammar();
      if (!body || !gd) return;

      const patterns = gd.patterns || [];
      const lessons = gd.lessons || [];
      const summaryTables = gd.summaryTables || [];
      const prog = this.getProgress();
      const done = patterns.filter(p => prog.masteredGrammar.includes(p.id)).length;

      if (statsEl) statsEl.textContent = `Đã thuộc ${done}/${patterns.length} mẫu ${this.level}`;
      if (subtitleEl) {
        subtitleEl.textContent = this.level === 'N1'
          ? `Shinkanzen Master N1 Grammar · 20 bài (${patterns.length} mẫu) kèm quy tắc sắc thái (!) và nhóm mẫu đồng nghĩa.`
          : `Shinkanzen Master N2 Grammar · ${lessons.length} bài (${patterns.length} mẫu) kèm phân biệt sắc thái & ${summaryTables.length} Bảng tổng hợp IV (A–G).`;
      }

      const hideFilters = !!this.fcState;
      if (pillsEl) pillsEl.style.display = hideFilters ? 'none' : '';
      if (searchWrap) searchWrap.style.display = (hideFilters || this.grammarLesson === 'tables') ? 'none' : '';

      if (this.fcState && this.fcState.kind === 'grammar') {
        this._renderFlashcard(body);
        return;
      }

      if (pillsEl) {
        let html = `<button class="it-pill-btn ${this.grammarLesson === 'all' ? 'active' : ''}" onclick="app.mimiWorkspace.setGrammarLesson('all')">Tất cả (${patterns.length})</button>`;
        if (summaryTables.length > 0) {
          html += `<button class="it-pill-btn ${this.grammarLesson === 'tables' ? 'active' : ''}" onclick="app.mimiWorkspace.setGrammarLesson('tables')">${summaryTables.length} Bảng tổng hợp IV (A–G)</button>`;
        }
        lessons.forEach(l => {
          const shortLbl = l.titleJp ? `${l.lesson}課 ${l.titleJp}` : `Bài ${l.lesson}`;
          html += `<button class="it-pill-btn ${this.grammarLesson === l.lesson ? 'active' : ''}" onclick="app.mimiWorkspace.setGrammarLesson(${l.lesson})">${escapeHtml(shortLbl)} (${l.count})</button>`;
        });
        pillsEl.innerHTML = html;
      }

      if (this.grammarLesson === 'tables' && summaryTables.length > 0) {
        body.innerHTML = `
          <div class="mimi-table-grid">
            ${summaryTables.map(t => `
              <div class="mimi-table-card">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem;">
                  <span class="mimi-num-badge">整理 ${escapeHtml(t.code)}</span>
                  <span style="font-family:var(--font-mono); font-size:0.74rem; font-weight:700; color:var(--text-muted);">${(t.groups || []).reduce((s, g) => s + (g.items || []).length, 0)} mục</span>
                </div>
                <div style="font-family:var(--font-jp); font-weight:800; font-size:1.12rem; color:var(--text);">${escapeHtml(t.titleJp)}</div>
                <div style="font-size:0.86rem; font-weight:700; color:var(--primary); margin-bottom:0.25rem;">${escapeHtml(t.titleVi)}</div>
                ${(t.groups || []).map(g => `
                  <div class="mimi-table-group">
                    <div class="mimi-table-group-head">
                      <span style="font-family:var(--font-jp); font-weight:800; color:var(--text);">${escapeHtml(g.headingJp)}</span>
                      ${g.headingVi ? `<span style="font-size:0.78rem; color:var(--text-muted);"> · ${escapeHtml(g.headingVi)}</span>` : ''}
                    </div>
                    <div style="display:flex; flex-direction:column; gap:0.38rem;">
                      ${(g.items || []).map(it => `
                        <div class="mimi-table-row">
                          <div style="display:flex; justify-content:space-between; align-items:baseline; gap:0.5rem; flex-wrap:wrap;">
                            <strong style="font-family:var(--font-jp); font-size:0.94rem; color:var(--primary);">${escapeHtml(it.pattern)}</strong>
                            ${it.noteVi ? `<span style="font-size:0.78rem; color:var(--text-muted); font-weight:600;">${escapeHtml(it.noteVi)}</span>` : ''}
                          </div>
                          ${it.exampleJa ? `
                            <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:0.4rem; margin-top:0.18rem;">
                              <div style="font-size:0.8rem; line-height:1.45;">
                                <div style="font-family:var(--font-jp); color:var(--text);">${escapeHtml(it.exampleJa)}</div>
                                ${it.exampleVi ? `<div style="color:var(--text-muted);">${escapeHtml(it.exampleVi)}</div>` : ''}
                              </div>
                              <button type="button" class="mimi-icon-btn" style="width:26px; height:26px;" title="Nghe ví dụ" onclick="app.mimiWorkspace.speak(${safeJsStr(it.exampleJa)})">${ICONS.speak}</button>
                            </div>
                          ` : ''}
                        </div>
                      `).join('')}
                    </div>
                  </div>
                `).join('')}
              </div>
            `).join('')}
          </div>
        `;
        return;
      }

      const curQ = (document.getElementById('mimi-grammar-search')?.value || '').trim().toLowerCase();
      if (curQ !== this._lastGrammarQuery) {
        this._lastGrammarQuery = curQ;
        this.grammarLimit = 30;
      }

      const list = this.getFilteredGrammar();
      if (!list.length) {
        body.innerHTML = '<div style="padding:2rem; text-align:center; color:var(--text-muted);">Không tìm thấy mẫu ngữ pháp phù hợp.</div>';
        return;
      }

      const shown = list.slice(0, this.grammarLimit);
      body.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem; margin-bottom:0.75rem; flex-wrap:wrap;">
          <span style="font-size:0.82rem; color:var(--text-muted);">Hiển thị <strong>${shown.length}</strong> / ${list.length} mẫu ngữ pháp</span>
          <div style="display:flex; gap:0.4rem;">
            <button type="button" class="btn btn-sm" onclick="app.mimiWorkspace.toggleAllGrammar(true)">Mở tất cả</button>
            <button type="button" class="btn btn-sm" onclick="app.mimiWorkspace.toggleAllGrammar(false)">Thu gọn</button>
          </div>
        </div>
        <div class="mimi-grammar-list" id="mimi-grammar-wrap">
          ${shown.map((p, idx) => {
            const isDone = prog.masteredGrammar.includes(p.id);
            const isOpen = idx === 0;
            const sibs = p.siblings || p.nuance_group_patterns || [];
            const exs = p.examples || [];
            return `
              <div class="mimi-gr-card ${isDone ? 'is-done' : ''} ${isOpen ? 'is-open' : ''}" data-gid="${escapeHtml(p.id)}">
                <div class="mimi-gr-head" onclick="app.mimiWorkspace.toggleGrammarCard('${escapeHtml(p.id)}')">
                  <div style="display:flex; align-items:baseline; gap:0.55rem; flex-wrap:wrap;">
                    <span class="mimi-num-badge">${this.level === 'N1' ? `${p.lesson}課` : `Bài ${p.lesson}`}</span>
                    <span style="font-family:var(--font-jp); font-size:1.12rem; font-weight:800; color:var(--text);">${escapeHtml(p.pattern)}</span>
                    <span style="font-size:0.86rem; font-weight:700; color:var(--primary);">— ${escapeHtml(p.meaningVi)}</span>
                    ${p.register ? `<span class="mimi-register-tag">${escapeHtml(p.register)}</span>` : ''}
                  </div>
                  <div style="display:flex; align-items:center; gap:0.45rem; flex-shrink:0;">
                    <button type="button" class="mimi-icon-btn mimi-gr-check-btn ${isDone ? 'active' : ''}" title="${isDone ? 'Đã thuộc' : 'Đánh dấu đã thuộc'}" onclick="app.mimiWorkspace.toggleMasteredGrammar('${escapeHtml(p.id)}', event)">${ICONS.check}</button>
                    <span class="mimi-gr-chevron">▾</span>
                  </div>
                </div>
                <div class="mimi-gr-body">
                  ${p.formation ? `<div class="mimi-formation-box">Cách kết hợp: ${escapeHtml(p.formation)}</div>` : ''}
                  ${p.meaningJp ? `<div style="font-family:var(--font-jp); font-size:0.86rem; color:var(--text-muted); margin-bottom:0.25rem;">⇒ ${escapeHtml(p.meaningJp)}</div>` : ''}
                  ${p.nuanceVi ? `<div class="mimi-nuance-box"><strong>⚠️ Sắc thái &amp; Lưu ý:</strong> ${escapeHtml(p.nuanceVi)}</div>` : ''}
                  ${exs.length ? `
                    <div style="display:flex; flex-direction:column; gap:0.45rem; margin-top:0.8rem;">
                      ${exs.map(ex => {
                        const exJa = getExJa(ex);
                        const safeJa = safeJsStr(exJa);
                        return `
                          <div class="mimi-ex-box" style="flex-direction:row; justify-content:space-between; align-items:flex-start; gap:0.6rem;">
                            <div style="flex:1;">
                              <div class="mimi-ex-ja">${escapeHtml(exJa)}</div>
                              ${ex.vi ? `<div class="mimi-ex-vi" style="margin-top:0.2rem;">${escapeHtml(ex.vi)}</div>` : ''}
                            </div>
                            <button type="button" class="mimi-icon-btn" title="Nghe câu ví dụ" onclick="app.mimiWorkspace.speak(${safeJa})">${ICONS.speak}</button>
                          </div>
                        `;
                      }).join('')}
                    </div>
                  ` : ''}
                  ${sibs.length ? `
                    <div class="mimi-sibling-chips">
                      <span style="font-size:0.75rem; font-weight:700; color:var(--text-muted);">Mẫu tương đồng:</span>
                      ${sibs.map(s => `<button type="button" class="mimi-sibling-chip" onclick="app.mimiWorkspace.jumpToPattern(${safeJsStr(s)})">${escapeHtml(s)}</button>`).join('')}
                    </div>
                  ` : ''}
                </div>
              </div>
            `;
          }).join('')}
        </div>
        ${list.length > shown.length ? `
          <div style="text-align:center; margin-top:1.15rem;">
            <button class="btn" onclick="app.mimiWorkspace.loadMoreGrammar()">Xem thêm (+30 / còn ${list.length - shown.length} mẫu)</button>
          </div>
        ` : ''}
      `;
    }

    // ==================== SHARED 3D FLASHCARD ====================

    _exitFlashcard() {
      const kind = this.fcState ? this.fcState.kind : 'vocab';
      this.fcState = null;
      if (kind === 'vocab') this.renderVocab();
      else this.renderGrammar();
    }

    _flipFlashcard() {
      if (!this.fcState) return;
      this.fcState.flipped = !this.fcState.flipped;
      const card = document.getElementById('mimi-fc-card');
      if (card) card.classList.toggle('is-flipped', this.fcState.flipped);
    }

    _markFlashcard(known) {
      const st = this.fcState;
      if (!st || st.animating || st.index >= st.queue.length) return;
      st.animating = true;
      const item = st.queue[st.index];
      const prog = this.getProgress();
      const arr = st.kind === 'vocab' ? prog.masteredVocab : prog.masteredGrammar;
      const idx = arr.indexOf(item.id);
      if (known && idx === -1) {
        arr.push(item.id);
        this.saveProgress(prog);
      } else if (!known && idx !== -1) {
        arr.splice(idx, 1);
        this.saveProgress(prog);
      }

      const advance = () => {
        if (this.fcState !== st) return;
        st.index++;
        st.flipped = false;
        st.animating = false;
        st.justAdvanced = true;
        if (st.kind === 'vocab') this.renderVocab();
        else this.renderGrammar();
      };

      const card = document.getElementById('mimi-fc-card');
      const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (card && !reducedMotion) {
        card.classList.add(known ? 'swipe-right' : 'swipe-left');
        setTimeout(advance, 230);
      } else {
        advance();
      }
    }

    _renderFlashcard(body) {
      const st = this.fcState;
      if (st.index >= st.queue.length) {
        body.innerHTML = `
          <div class="quiz-question-box" style="max-width:520px; margin:0 auto; text-align:center; padding:2rem;">
            <div style="font-size:1.25rem; font-weight:800;">Hoàn thành Flashcard ${this.level}!</div>
            <div style="font-size:0.92rem; color:var(--text-muted); margin:0.5rem 0 1.15rem;">Bạn đã ôn xong <strong>${st.queue.length}</strong> thẻ.</div>
            <button class="btn btn-primary" onclick="app.mimiWorkspace._exitFlashcard()">Quay lại danh sách →</button>
          </div>
        `;
        return;
      }

      const item = st.queue[st.index];
      const pct = Math.round(((st.index + 1) / st.queue.length) * 100);
      const isVocab = st.kind === 'vocab';
      const frontText = isVocab ? item.word : item.pattern;
      const firstEx = item.examples && item.examples[0];
      const firstExJa = getExJa(firstEx);
      const speakTarget = isVocab ? item.word : (firstExJa || item.pattern);
      const safeSpeak = safeJsStr(speakTarget);

      const enterCls = st.justAdvanced ? 'card-enter' : '';
      st.justAdvanced = false;

      body.innerHTML = `
        <div style="max-width:640px; margin:0 auto;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.65rem;">
            <button class="btn btn-sm" onclick="app.mimiWorkspace._exitFlashcard()">← Thoát Flashcard</button>
            <span style="font-family:var(--font-mono); font-size:0.84rem; font-weight:700; color:var(--text-muted);">Thẻ ${st.index + 1} / ${st.queue.length}</span>
          </div>
          <div class="progress-bar" style="margin-bottom:1.1rem;"><div class="progress-fill" style="width:${pct}%;"></div></div>
          <div class="mimi-fc-scene">
            <div class="mimi-fc-card ${st.flipped ? 'is-flipped' : ''} ${enterCls}" id="mimi-fc-card" onclick="app.mimiWorkspace._flipFlashcard()">
              <div class="mimi-fc-face front">
                <span class="mimi-num-badge" style="margin-bottom:0.55rem;">${this.level} ${isVocab ? `#${item.num}` : `Bài ${item.lesson}`}</span>
                <div style="font-family:var(--font-jp); font-size:1.95rem; font-weight:800; color:var(--text);">${escapeHtml(frontText)}</div>
                ${isVocab && item.reading && item.reading !== item.word ? `<div style="font-size:1rem; color:var(--text-muted); margin-top:0.3rem;">${escapeHtml(item.reading)}</div>` : ''}
                ${isVocab && item.han_viet ? `<span class="mimi-hv-badge" style="margin-top:0.5rem;">${escapeHtml(item.han_viet)}</span>` : ''}
                ${!isVocab && item.formation ? `<div style="font-size:0.84rem; color:var(--primary); font-weight:700; margin-top:0.5rem;">${escapeHtml(item.formation)}</div>` : ''}
                <div style="margin-top:1.15rem; font-size:0.78rem; color:var(--text-muted);">Bấm vào thẻ hoặc Space để lật xem nghĩa</div>
              </div>
              <div class="mimi-fc-face back" style="gap:0.55rem; justify-content:flex-start; padding-top:1.35rem;">
                <div style="font-size:1.12rem; font-weight:800; color:var(--text);">${escapeHtml(isVocab ? item.meaning : item.meaningVi)}</div>
                ${isVocab && item.noteVi ? `<div style="font-size:0.82rem; color:var(--primary); font-weight:600;">※ ${escapeHtml(item.noteVi)}</div>` : ''}
                ${!isVocab && item.nuanceVi ? `<div class="mimi-nuance-box" style="text-align:left; margin-top:0.2rem;">${escapeHtml(item.nuanceVi)}</div>` : ''}
                ${firstEx ? `
                  <div class="mimi-ex-box" style="text-align:left; width:100%; margin-top:0.25rem;">
                    <div class="mimi-ex-ja">${escapeHtml(firstExJa)}</div>
                    ${firstEx.vi ? `<div class="mimi-ex-vi">${escapeHtml(firstEx.vi)}</div>` : ''}
                  </div>
                ` : ''}
              </div>
            </div>
          </div>
          <div style="display:flex; justify-content:center; gap:0.75rem; margin-top:1rem; flex-wrap:wrap;">
            <button class="btn" onclick="app.mimiWorkspace.speak(${safeSpeak})">${ICONS.speak} Nghe</button>
            <button class="btn mimi-fc-btn-miss" onclick="app.mimiWorkspace._markFlashcard(false)">← Chưa nhớ</button>
            <button class="btn btn-primary mimi-fc-btn-know" onclick="app.mimiWorkspace._markFlashcard(true)">Đã thuộc 済 →</button>
          </div>
          <div class="mimi-kbd-hint">Phím tắt: <code>Space</code> Lật thẻ · <code>←</code> Chưa nhớ · <code>→</code> Đã thuộc</div>
        </div>
      `;
    }

    // ==================== TAB 3: JLPT REAL-EXAM PRACTICE ====================

    _buildExamPool(kind) {
      const vd = this._curVocab();
      const gd = this._curGrammar();
      const stripFuri = s => String(s || '').replace(/[（(][ぁ-ん]{1,8}[）)]/g, '');
      const hasVi = s => /[àáảãạăắằẳẵặâấầẩẫậèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵđ]/i.test(String(s || ''));

      const out = [];

      // 1. Vocab authentic or generated Cloze questions (pure JP before answering)
      if (kind === 'vocab' || kind === 'mixed') {
        const bookVocabExams = (vd && vd.exams) || [];
        if (bookVocabExams.length) {
          bookVocabExams.forEach(q => {
            out.push({
              id: q.id,
              kind: 'vocab',
              source: q.source || `Mimikara ${this.level} 練習問題 II`,
              questionJa: stripFuri(q.questionJa),
              questionVi: q.questionVi || '',
              options: q.options.map(stripFuri),
              answerIndex: q.answerIndex,
              explanationVi: q.explanationVi
            });
          });
        } else {
          // Cloze from N2 words + examples (pure Japanese!)
          const words = ((vd && vd.words) || []).filter(w => !hasVi(w.word) && w.examples && w.examples.length);
          const byUnit = Object.create(null);
          words.forEach(w => { (byUnit[w.unit] = byUnit[w.unit] || []).push(w); });

          words.forEach(w => {
            const ex = w.examples.find(e => { const j = getExJa(e); return j && j.includes(w.word) && !hasVi(j); });
            if (!ex) return;
            const exJa = getExJa(ex);
            const cloze = stripFuri(exJa).replace(w.word, '（　　　）');
            if (!cloze.includes('（　　　）')) return;
            const candPool = (byUnit[w.unit] && byUnit[w.unit].length >= 6) ? byUnit[w.unit] : words;
            const dist = candPool
              .filter(c => c.id !== w.id && c.word !== w.word && !hasVi(c.word))
              .sort(() => Math.random() - 0.5)
              .slice(0, 3);
            if (dist.length < 3) return;
            const opts = [{ t: w.word, ok: true }, ...dist.map(d => ({ t: d.word, ok: false }))].sort(() => Math.random() - 0.5);
            out.push({
              id: `vq_${w.id}`,
              kind: 'vocab',
              source: `Từ vựng ${this.level} · Unit ${w.unit}`,
              questionJa: cloze,
              questionVi: ex.vi || `${exJa} (${w.meaning})`,
              options: opts.map(o => o.t),
              answerIndex: opts.findIndex(o => o.ok),
              explanationVi: `Đáp án đúng: 「${w.word}」 (${w.reading}${w.han_viet ? ` · ${w.han_viet}` : ''}) — ${w.meaning}. Câu hoàn chỉnh: ${exJa}`
            });
          });
        }
      }

      // 2. Grammar authentic (Shinkanzen N1 & N2) or contrast-cloze fallback
      if (kind === 'grammar' || kind === 'mixed') {
        const bookGrExams = (gd && gd.exams) || [];
        if (bookGrExams.length) {
          bookGrExams.forEach(q => {
            out.push({
              id: q.id,
              kind: 'grammar',
              source: q.source || `Shinkanzen ${this.level}`,
              questionJa: stripFuri(q.questionJa),
              questionVi: q.questionVi || '',
              options: q.options.map(stripFuri),
              answerIndex: q.answerIndex,
              explanationVi: q.explanationVi
            });
          });
        } else {
          const patterns = (gd && gd.patterns) || [];
          const cleanPat = s => String(s || '').replace(/^[〜～・\s]+/, '').split(/[・/／]/)[0].replace(/（[^）]*）/g, '').trim();
          patterns.forEach(p => {
            const rawCore = cleanPat(p.pattern);
            if (!rawCore || rawCore.length < 2 || hasVi(rawCore)) return;
            const ex = (p.examples || []).find(e => { const j = getExJa(e); return j && j.includes(rawCore) && !hasVi(j); });
            if (!ex) return;
            const exJa = getExJa(ex);
            const cloze = stripFuri(exJa).replace(rawCore, '（　　　）');
            if (!cloze.includes('（　　　）')) return;

            const sibNames = new Set((p.nuance_group_patterns || []).map(cleanPat).filter(x => x && x !== rawCore && !hasVi(x)));
            const distSet = new Set(Array.from(sibNames).slice(0, 3));
            const fallback = patterns.map(x => cleanPat(x.pattern)).filter(x => x && x !== rawCore && !hasVi(x)).sort(() => Math.random() - 0.5);
            for (const cand of fallback) {
              if (distSet.size >= 3) break;
              distSet.add(cand);
            }
            if (distSet.size < 3) return;
            const opts = [{ t: rawCore, ok: true }, ...Array.from(distSet).slice(0, 3).map(t => ({ t, ok: false }))].sort(() => Math.random() - 0.5);
            out.push({
              id: `gq_${p.id}`,
              kind: 'grammar',
              source: `Ngữ pháp ${this.level} · Bài ${p.lesson}`,
              questionJa: cloze,
              questionVi: `${ex.vi || ex.translation || ''}`,
              options: opts.map(o => o.t),
              answerIndex: opts.findIndex(o => o.ok),
              explanationVi: `Mẫu 「${p.pattern}」 (${p.formation || ''}): ${p.meaningVi}. ${p.nuanceVi || ''} | Câu gốc: ${exJa}`
            });
          });
        }
      }

      return out;
    }

    startExam(opts = {}) {
      this._stopExamTimer();
      const {
        mode = 'vocab',
        count = 20,
        timerSec = 0,
        mistakesOnly = false,
        customQueue = null,
        label = `Luyện đề JLPT ${this.level}`
      } = opts;

      const prog = this.getProgress();
      let pool = customQueue ? customQueue.slice() : this._buildExamPool(mode === 'cbt' || mode === 'mistakes' ? 'mixed' : mode);
      if (!customQueue && mistakesOnly) {
        pool = pool.filter(q => prog.wrongQuestions.includes(q.id));
      }

      if (!pool.length) {
        this.app.showToast(mistakesOnly ? 'Không còn câu hay sai nào!' : 'Chưa đủ dữ liệu đề cho chế độ này.');
        return;
      }

      const shuffled = pool.slice().sort(() => Math.random() - 0.5);
      const queue = customQueue ? shuffled : shuffled.slice(0, Math.min(count, shuffled.length));

      this.examState = {
        mode,
        label,
        queue,
        index: 0,
        answered: false,
        selected: -1,
        correct: 0,
        streak: 0,
        results: [],
        timerSec,
        timerId: null
      };

      if (timerSec > 0) {
        this.examState.timerId = setInterval(() => {
          if (!this.examState || this.examState.index >= this.examState.queue.length) {
            this._stopExamTimer();
            return;
          }
          this.examState.timerSec--;
          const el = document.getElementById('mimi-exam-timer');
          if (el) el.textContent = this._formatTimer(this.examState.timerSec);
          if (this.examState.timerSec <= 0) {
            this._stopExamTimer();
            this.examState.index = this.examState.queue.length;
            this._renderCurrentSubView();
            this.app.showToast(`Hết giờ thi thử JLPT ${this.level}!`);
          }
        }, 1000);
      }

      this._renderCurrentSubView();
    }

    _formatTimer(sec) {
      const s = Math.max(0, sec | 0);
      return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    }

    _exitExam() {
      this._stopExamTimer();
      this.examState = null;
      this._renderCurrentSubView();
    }

    _toggleExamTrans() {
      const box = document.getElementById('mimi-qfb-trans');
      const btn = document.getElementById('mimi-qfb-trans-btn');
      if (!box) return;
      const open = box.style.display === 'none' || !box.style.display;
      box.style.display = open ? 'block' : 'none';
      if (btn) btn.textContent = open ? 'Ẩn bản dịch câu' : 'Xem bản dịch tiếng Việt';
    }

    _selectExamOpt(oIdx) {
      const st = this.examState;
      if (!st || st.answered) return;
      st.answered = true;
      st.selected = oIdx;

      const q = st.queue[st.index];
      const ok = oIdx === q.answerIndex;
      if (ok) st.correct++;
      st.streak = ok ? (st.streak || 0) + 1 : 0;
      st.results.push({ id: q.id, kind: q.kind, ok, q });

      const prog = this.getProgress();
      if (!prog.doneQuestions.includes(q.id)) prog.doneQuestions.push(q.id);
      const wIdx = prog.wrongQuestions.indexOf(q.id);
      if (ok) {
        if (wIdx !== -1) prog.wrongQuestions.splice(wIdx, 1);
      } else if (wIdx === -1) {
        prog.wrongQuestions.push(q.id);
      }
      this.saveProgress(prog);

      (q.options || []).forEach((_, i) => {
        const btn = document.getElementById(`mimi-qopt-${i}`);
        if (!btn) return;
        btn.disabled = true;
        if (i === q.answerIndex) btn.classList.add('correct');
        else if (i === oIdx && !ok) btn.classList.add('incorrect');
      });

      if (global.BJTManga && typeof global.BJTManga.popSfx === 'function') {
        const chosenBtn = document.getElementById(`mimi-qopt-${oIdx}`);
        if (chosenBtn) global.BJTManga.popSfx(chosenBtn, ok, st.streak);
      }

      const fb = document.getElementById('mimi-qfb');
      const ft = document.getElementById('mimi-qfb-title');
      if (fb) {
        fb.style.display = 'block';
        fb.classList.remove('correct', 'incorrect');
        fb.classList.add(ok ? 'correct' : 'incorrect');
      }
      if (ft) {
        ft.style.color = ok ? '#15803D' : '#B91C1C';
        ft.textContent = ok
          ? `Chính xác! (Đáp án ${q.answerIndex + 1})`
          : `Chưa đúng — Đáp án đúng là ${q.answerIndex + 1}`;
      }
    }

    _nextExamQuestion() {
      if (!this.examState) return;
      this.examState.index++;
      this._renderCurrentSubView();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    _retrySessionWrong() {
      if (!this.examState) return;
      const wrongQs = this.examState.results.filter(r => !r.ok).map(r => r.q);
      if (!wrongQs.length) return;
      this.startExam({
        mode: 'retry',
        customQueue: wrongQs,
        label: `Ôn lại ${wrongQs.length} câu vừa sai (${this.level})`
      });
    }

    renderExam() {
      const body = document.getElementById('mimi-exam-body');
      const statsEl = document.getElementById('mimi-exam-progress');
      const vd = this._curVocab();
      const gd = this._curGrammar();
      if (!body || !vd || !gd) return;

      const prog = this.getProgress();
      const vPool = this._buildExamPool('vocab');
      const gPool = this._buildExamPool('grammar');
      const allIds = new Set([...vPool, ...gPool].map(q => q.id));
      const doneLv = prog.doneQuestions.filter(id => allIds.has(id)).length;
      const wrongLv = prog.wrongQuestions.filter(id => allIds.has(id)).length;

      if (statsEl) {
        statsEl.textContent = `${this.level} · Đã làm ${doneLv}/${allIds.size} câu · ${wrongLv} câu hay sai`;
      }

      if (this.examState) {
        if (this.examState.index >= this.examState.queue.length) {
          this._renderExamSummary(body);
        } else {
          this._renderExamQuestion(body);
        }
        return;
      }

      const hasBookVoExams = !!((vd && vd.exams) || []).length;
      const hasBookGrExams = !!((gd && gd.exams) || []).length;

      body.innerHTML = `
        <div class="mimi-exam-grid">
          <button type="button" class="mimi-exam-card" onclick="app.mimiWorkspace.startExam({ mode:'vocab', count:20, label:'Luyện Từ vựng ${this.level}' })">
            <span class="mimi-num-badge">${hasBookVoExams ? '練習問題 II Chuẩn Sách' : `Cloze Ngữ cảnh ${this.level}`}</span>
            <div style="font-size:1.1rem; font-weight:800; color:var(--text);">Trắc nghiệm Từ vựng ${this.level}</div>
            <div style="font-size:0.84rem; color:var(--text-muted); flex:1;">
              ${hasBookVoExams
                ? `${vPool.length} câu 練習問題 II bóc trực tiếp từ sách Mimikara Oboeru ${this.level} — thuần tiếng Nhật chuẩn đề thi thật.`
                : `${vPool.length} câu điền từ vào ngữ cảnh thực tế từ kho Mimikara ${this.level} — thuần tiếng Nhật.`}
            </div>
            <div style="font-size:0.82rem; font-weight:800; color:var(--primary);">Làm 20 câu →</div>
          </button>

          <button type="button" class="mimi-exam-card" onclick="app.mimiWorkspace.startExam({ mode:'grammar', count:20, label:'Luyện Ngữ pháp ${this.level}' })">
            <span class="mimi-num-badge">${hasBookGrExams ? '問題 & 模擬試験' : 'Đối chiếu Nhóm Sắc thái'}</span>
            <div style="font-size:1.1rem; font-weight:800; color:var(--text);">Trắc nghiệm Ngữ pháp ${this.level}</div>
            <div style="font-size:0.84rem; color:var(--text-muted); flex:1;">
              ${hasBookGrExams
                ? `${gPool.length} câu 問題 tích lũy & 模擬試験 từ Shinkanzen ${this.level} (bao gồm dạng ★ sắp xếp câu).`
                : `${gPool.length} câu bẫy phân biệt các mẫu dễ nhầm trong cùng nhóm sắc thái Shinkanzen ${this.level}.`}
            </div>
            <div style="font-size:0.82rem; font-weight:800; color:var(--primary);">Làm 20 câu →</div>
          </button>

          <button type="button" class="mimi-exam-card" onclick="app.mimiWorkspace.startExam({ mode:'cbt', count:25, timerSec:1200, label:'Thi thử CBT ${this.level} (25 câu)' })">
            <span class="mimi-num-badge">ĐỒNG HỒ 20 PHÚT</span>
            <div style="font-size:1.1rem; font-weight:800; color:var(--text);">Thi thử tổng hợp ${this.level}</div>
            <div style="font-size:0.84rem; color:var(--text-muted); flex:1;">
              Trộn Từ vựng + Ngữ pháp ${this.level} có đồng hồ đếm ngược, đánh giá tổng lực như phòng thi JLPT thật.
            </div>
            <div style="font-size:0.82rem; font-weight:800; color:var(--primary);">Bắt đầu thi thử →</div>
          </button>
        </div>

        ${wrongLv > 0 ? `
          <div style="margin-top:1rem; text-align:center;">
            <button class="btn" style="border:2px solid #DC2626; color:#DC2626; font-weight:700;" onclick="app.mimiWorkspace.startExam({ mode:'mistakes', mistakesOnly:true, count:50, label:'Ôn ${wrongLv} câu hay sai (${this.level})' })">
              ${ICONS.bolt} Ôn lại ${wrongLv} câu hay sai (${this.level})
            </button>
          </div>
        ` : ''}
      `;
    }

    _renderExamQuestion(body) {
      const st = this.examState;
      const q = st.queue[st.index];
      st.answered = false;
      const pct = Math.round(((st.index + 1) / st.queue.length) * 100);
      const safeSpeak = safeJsStr(q.questionJa);

      body.innerHTML = `
        <div style="max-width:720px; margin:0 auto;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:0.6rem; margin-bottom:0.65rem; flex-wrap:wrap;">
            <button class="btn btn-sm" onclick="app.mimiWorkspace._exitExam()">← Thoát bài</button>
            <span style="font-size:0.82rem; font-weight:700; color:var(--text-muted);">${escapeHtml(st.label)}</span>
            <div style="display:flex; align-items:center; gap:0.55rem;">
              ${st.timerSec > 0 ? `<span class="mimi-timer-badge" id="mimi-exam-timer">${this._formatTimer(st.timerSec)}</span>` : ''}
              <span style="font-family:var(--font-mono); font-size:0.84rem; font-weight:700; color:var(--text-muted);">Câu ${st.index + 1} / ${st.queue.length}</span>
            </div>
          </div>

          <div class="progress-bar" style="margin-bottom:1.05rem;"><div class="progress-fill" style="width:${pct}%;"></div></div>

          <div class="quiz-question-box">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem; margin-bottom:0.6rem;">
              <span class="mimi-num-badge">${escapeHtml(q.source)}</span>
              <button class="mimi-icon-btn" title="Nghe đọc câu" onclick="app.mimiWorkspace.speak(${safeSpeak})">${ICONS.speak}</button>
            </div>
            <div style="font-family:var(--font-jp); font-size:1.16rem; font-weight:600; line-height:1.75; color:var(--text);">
              ${escapeHtml(q.questionJa)}
            </div>
          </div>

          <div style="display:flex; flex-direction:column; gap:0.55rem;">
            ${(q.options || []).map((opt, idx) => `
              <button class="it-practice-opt" id="mimi-qopt-${idx}" onclick="app.mimiWorkspace._selectExamOpt(${idx})">
                <span class="mimi-keycap">${idx + 1}</span>
                <span>${escapeHtml(opt)}</span>
              </button>
            `).join('')}
          </div>

          <div id="mimi-qfb" class="mimi-quiz-feedback" style="display:none;">
            <div class="mimi-qfb-header">
              <div id="mimi-qfb-title" style="font-size:0.96rem; font-weight:800;"></div>
              <button class="btn btn-sm btn-primary" onclick="app.mimiWorkspace._nextExamQuestion()">Câu tiếp theo →</button>
            </div>
            <div style="font-size:0.88rem; line-height:1.6; color:var(--text);">${escapeHtml(q.explanationVi)}</div>
            ${q.questionVi ? `
              <div style="margin-top:0.65rem; padding-top:0.55rem; border-top:1px dashed var(--border-strong);">
                <button type="button" class="btn btn-sm" id="mimi-qfb-trans-btn" onclick="app.mimiWorkspace._toggleExamTrans()">Xem bản dịch tiếng Việt</button>
                <div id="mimi-qfb-trans" style="display:none; margin-top:0.5rem; font-size:0.84rem; color:var(--text-muted); line-height:1.55;">
                  <strong>Dịch câu:</strong> ${escapeHtml(q.questionVi)}
                </div>
              </div>
            ` : ''}
          </div>

          <div class="mimi-kbd-hint">Phím tắt: <code>1–4</code> Chọn đáp án · <code>Enter</code> Câu tiếp theo</div>
        </div>
      `;
    }

    _renderExamSummary(body) {
      this._stopExamTimer();
      const st = this.examState;
      const pct = Math.round((st.correct / (st.queue.length || 1)) * 100);
      const wrongCount = st.results.filter(r => !r.ok).length;

      body.innerHTML = `
        <div class="quiz-question-box" style="max-width:560px; margin:0 auto; padding:1.75rem; text-align:center;">
          <div class="mimi-num-badge" style="margin-bottom:0.6rem;">${this.level} COMPLETE</div>
          <div style="font-size:1.3rem; font-weight:800;">Hoàn thành: ${escapeHtml(st.label)}</div>
          <div style="font-size:1.12rem; margin:0.6rem 0 1.2rem; color:var(--text-muted);">
            Đúng <strong style="color:var(--text);">${st.correct} / ${st.queue.length}</strong> câu (<strong style="color:var(--primary);">${pct}%</strong>)
          </div>
          <div style="display:flex; justify-content:center; gap:0.7rem; flex-wrap:wrap;">
            ${wrongCount > 0 ? `<button class="btn" style="border:2px solid #DC2626; color:#DC2626; font-weight:700;" onclick="app.mimiWorkspace._retrySessionWrong()">Ôn lại ${wrongCount} câu vừa sai</button>` : ''}
            <button class="btn btn-primary" onclick="app.mimiWorkspace._exitExam()">${this.subView === 'vocab' ? 'Quay lại từ vựng →' : 'Quay lại kho đề →'}</button>
          </div>
        </div>
      `;
    }
  }

  global.MimiWorkspace = MimiWorkspace;
})(window);
