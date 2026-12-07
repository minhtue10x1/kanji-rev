/**
 * Standalone IT Passport (ITパスポート国家試験) Workspace Component
 * Tabs:
 *   1. Lộ trình 15 Chương (Strategy Ch.1-5 · Management Ch.6-8 · Technology Ch.9-15)
 *   2. Kho Thuật ngữ & Flashcard (Indexed glossary + 3D Flashcard)
 *   3. Luyện đề Past Exam (22 cụm 出る順！過去問 + CBT Timer Mode)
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

  const STORAGE_KEY = 'kanji_itpp_progress_v1';

  const DOMAIN_META = {
    strategy: {
      jp: 'ストラテジ系',
      vi: 'Chiến lược & Doanh nghiệp (Ch.1–5)',
      shortVi: 'Strategy'
    },
    management: {
      jp: 'マネジメント系',
      vi: 'Quản lý dự án & Dịch vụ IT (Ch.6–8)',
      shortVi: 'Management'
    },
    technology: {
      jp: 'テクノロジ系',
      vi: 'Công nghệ, Mạng & Bảo mật (Ch.9–15)',
      shortVi: 'Technology'
    }
  };

  const ICONS = {
    speak: '<svg class="itpp-svg" viewBox="0 0 24 24"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>',
    check: '<svg class="itpp-svg" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg>',
    cards: '<svg class="itpp-svg" viewBox="0 0 24 24"><rect width="14" height="18" x="7" y="4" rx="2"/><path d="M3 8v10a2 2 0 0 0 2 2h10"/></svg>',
    bolt: '<svg class="itpp-svg" viewBox="0 0 24 24"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>'
  };

  class ITPPWorkspace {
    constructor(app) {
      this.app = app;
      this.data = null;
      this.subView = 'chapters'; // 'chapters' | 'glossary' | 'exam'
      this.chapterDomain = 'all';
      this.selectedChapter = null;
      this.glossaryDomain = 'all';
      this.glossaryLimit = 40;
      this._lastGlossaryQuery = '';
      this.glossaryStudy = null; // { queue, index, flipped }
      this.examState = null;     // { mode, label, queue, index, answered, selected, correct, streak, results, showVi, timerSec, timerId }
      this._navSeq = 0;
      this._bindKeys();
    }

    _bindKeys() {
      document.addEventListener('keydown', (e) => {
        if (document.documentElement.getAttribute('data-workspace') !== 'itpp') return;
        const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
        if (tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target && e.target.isContentEditable)) return;

        if (this.subView === 'exam' && this.examState) {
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
        } else if (this.subView === 'glossary' && this.glossaryStudy) {
          const st = this.glossaryStudy;
          if (st.index >= st.queue.length) return;
          if (e.code === 'Space' || e.key === ' ') {
            e.preventDefault();
            this._flipGlossaryCard();
          } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            this._markGlossaryCard(false);
          } else if (e.key === 'ArrowRight') {
            e.preventDefault();
            this._markGlossaryCard(true);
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
            masteredGlossary: Array.isArray(parsed.masteredGlossary) ? parsed.masteredGlossary : [],
            doneQuestions: Array.isArray(parsed.doneQuestions) ? parsed.doneQuestions : [],
            wrongQuestions: Array.isArray(parsed.wrongQuestions) ? parsed.wrongQuestions : [],
            readChapters: Array.isArray(parsed.readChapters) ? parsed.readChapters : [],
            readLessons: Array.isArray(parsed.readLessons) ? parsed.readLessons : []
          };
        }
      } catch (e) {}
      return { masteredGlossary: [], doneQuestions: [], wrongQuestions: [], readChapters: [], readLessons: [] };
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

    async ensureDataLoaded() {
      if (this.data) return true;
      const target = document.getElementById('itpp-chapters-body')
        || document.getElementById('itpp-glossary-body')
        || document.getElementById('itpp-exam-body');
      if (target) {
        target.innerHTML = '<div style="color:var(--text-muted); padding:2rem; text-align:center;">Đang tải giáo trình &amp; đề thi IT Passport...</div>';
      }
      try {
        const res = await fetch('/data/it-passport.json?v=3');
        if (!res.ok) throw new Error('HTTP ' + res.status);
        this.data = await res.json();
        return true;
      } catch (e) {
        if (target) {
          target.innerHTML = '<div style="color:var(--danger); padding:2rem; text-align:center;">Không thể tải dữ liệu IT Passport. Vui lòng thử lại.</div>';
        }
        return false;
      }
    }

    async navigateSubView(subView) {
      const navId = (this._navSeq = (this._navSeq || 0) + 1);
      this._stopExamTimer();
      this.subView = subView;
      this.selectedChapter = null;
      this.glossaryStudy = null;
      this.examState = null;

      if (this.app.currentView !== 'itpp') {
        this.app.navigate('itpp');
      }

      document.querySelectorAll('.itpp-nav-btn, .itpp-mobile-nav-item').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.itppsub === subView);
      });

      const hashMap = { chapters: '#itpp', glossary: '#itpp/glossary', exam: '#itpp/exam' };
      if (hashMap[subView] && window.location.hash !== hashMap[subView]) {
        history.replaceState(null, '', hashMap[subView]);
      }

      ['itpp-chapters-panel', 'itpp-glossary-panel', 'itpp-exam-panel'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.style.display = 'none';
      });

      const panelMap = {
        chapters: 'itpp-chapters-panel',
        glossary: 'itpp-glossary-panel',
        exam: 'itpp-exam-panel'
      };
      const targetPanel = document.getElementById(panelMap[subView]);
      if (targetPanel) targetPanel.style.display = 'block';

      // Yield 2 animation frames so the Manga eyecatch paints before heavy JSON/DOM work
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      if (this._navSeq !== navId || this.subView !== subView) return;

      const ok = await this.ensureDataLoaded();
      if (!ok || this._navSeq !== navId || this.subView !== subView) return;

      if (subView === 'chapters') this.renderChapters();
      else if (subView === 'glossary') this.renderGlossary();
      else if (subView === 'exam') this.renderExam();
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

    speakGlossaryById(id) {
      const item = (this.data && this.data.glossary || []).find(x => x.id === id);
      if (item) this.speak(item.term);
    }

    // ==================== TAB 1: 15 CHAPTERS ====================

    setChapterDomain(domain) {
      this.chapterDomain = domain;
      this.selectedChapter = null;
      this.renderChapters();
    }

    openChapter(chNum) {
      this.selectedChapter = Number(chNum);
      this.renderChapters();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    closeChapterDetail() {
      this.selectedChapter = null;
      this.renderChapters();
    }

    toggleChapterRead(chNum) {
      const prog = this.getProgress();
      const idx = prog.readChapters.indexOf(chNum);
      if (idx === -1) prog.readChapters.push(chNum);
      else prog.readChapters.splice(idx, 1);
      this.saveProgress(prog);
      this.renderChapters();
    }

    toggleLessonCard(code) {
      const card = document.querySelector(`.itpp-lesson-card[data-code="${code}"]`);
      if (card) card.classList.toggle('is-open');
    }

    toggleAllLessons(openAll) {
      document.querySelectorAll('#itpp-lessons-wrap .itpp-lesson-card').forEach(el => {
        el.classList.toggle('is-open', !!openAll);
      });
    }

    toggleLessonRead(code, event) {
      if (event) event.stopPropagation();
      const prog = this.getProgress();
      const idx = prog.readLessons.indexOf(code);
      const isNow = idx === -1;
      if (isNow) prog.readLessons.push(code);
      else prog.readLessons.splice(idx, 1);
      this.saveProgress(prog);

      const card = document.querySelector(`.itpp-lesson-card[data-code="${code}"]`);
      if (card) {
        card.classList.toggle('is-done', isNow);
        const btn = card.querySelector('.itpp-lesson-check-btn');
        if (btn) {
          btn.classList.toggle('active', isNow);
          btn.title = isNow ? 'Đã học bài này' : 'Đánh dấu đã học';
        }
      }

      const ch = (this.data && this.data.chapters || []).find(c => c.chapter === this.selectedChapter);
      const stat = document.getElementById('itpp-ch-lesson-stat');
      if (ch && stat) {
        const doneInCh = (ch.lessons || []).filter(l => prog.readLessons.includes(l.code)).length;
        stat.textContent = `Đã học ${doneInCh}/${(ch.lessons || []).length} bài`;
      }
    }

    renderChapters() {
      const body = document.getElementById('itpp-chapters-body');
      const pillsEl = document.getElementById('itpp-chapter-domain-pills');
      const statsEl = document.getElementById('itpp-chapters-progress');
      if (!body || !this.data) return;

      const chapters = this.data.chapters || [];
      const questions = this.data.questions || [];
      const prog = this.getProgress();

      if (statsEl) {
        statsEl.textContent = `Đã học ${prog.readChapters.length}/${chapters.length} chương`;
      }

      if (pillsEl) {
        pillsEl.style.display = this.selectedChapter ? 'none' : '';
        if (!this.selectedChapter) {
          const counts = { all: chapters.length, strategy: 0, management: 0, technology: 0 };
          chapters.forEach(c => { if (counts[c.domain] !== undefined) counts[c.domain]++; });
          pillsEl.innerHTML = [
            { k: 'all', label: `Tất cả (${counts.all})` },
            { k: 'strategy', label: `ストラテジ系 (${counts.strategy})` },
            { k: 'management', label: `マネジメント系 (${counts.management})` },
            { k: 'technology', label: `テクノロジ系 (${counts.technology})` }
          ].map(p => `
            <button class="it-pill-btn ${this.chapterDomain === p.k ? 'active' : ''}" onclick="app.itppWorkspace.setChapterDomain('${p.k}')">${p.label}</button>
          `).join('');
        }
      }

      if (this.selectedChapter !== null) {
        this._renderChapterDetail(body, prog);
        return;
      }

      const qCountByCh = Object.create(null);
      questions.forEach(q => { qCountByCh[q.chapter] = (qCountByCh[q.chapter] || 0) + 1; });

      const list = chapters.filter(c => this.chapterDomain === 'all' || c.domain === this.chapterDomain);

      body.innerHTML = `
        <div class="itpp-chapters-grid">
          ${list.map(ch => {
            const isRead = prog.readChapters.includes(ch.chapter);
            const dm = DOMAIN_META[ch.domain] || DOMAIN_META.strategy;
            const qCnt = qCountByCh[ch.chapter] || 0;
            const fCnt = (ch.formulas || []).length;
            const lessons = ch.lessons || [];
            const doneLessons = lessons.filter(l => prog.readLessons.includes(l.code)).length;
            return `
              <div class="itpp-ch-card ${isRead ? 'is-read' : ''}" onclick="app.itppWorkspace.openChapter(${ch.chapter})">
                ${isRead ? '<span class="bjt-hanko-stamp" aria-hidden="true">済</span>' : ''}
                <div class="itpp-ch-head">
                  <span class="itpp-ch-num">CHƯƠNG ${String(ch.chapter).padStart(2, '0')}</span>
                  <span class="itpp-domain-badge ${ch.domain}">${dm.jp}</span>
                </div>
                <div class="itpp-ch-title-jp">${escapeHtml(ch.titleJp)}</div>
                <div class="itpp-ch-title-vi">${escapeHtml(ch.titleVi)}</div>
                <div class="itpp-ch-summary">${escapeHtml(ch.summaryVi)}</div>
                <div class="itpp-ch-foot">
                  <span>${doneLessons}/${lessons.length} bài${fCnt ? ` · ${fCnt} công thức` : ''} · ${qCnt} câu 過去問</span>
                  <span style="font-weight:800; color:var(--primary);">Chi tiết →</span>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    }

    _renderChapterDetail(body, prog) {
      const ch = (this.data.chapters || []).find(c => c.chapter === this.selectedChapter);
      if (!ch) {
        this.selectedChapter = null;
        this.renderChapters();
        return;
      }
      const dm = DOMAIN_META[ch.domain] || DOMAIN_META.strategy;
      const isRead = prog.readChapters.includes(ch.chapter);
      const chTerms = (this.data.glossary || []).filter(g => g.chapter === ch.chapter);
      const chQuestions = (this.data.questions || []).filter(q => q.chapter === ch.chapter);

      body.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; gap:0.75rem; flex-wrap:wrap; margin-bottom:0.95rem;">
          <button class="btn btn-sm" onclick="app.itppWorkspace.closeChapterDetail()">← Quay lại 15 chương</button>
          <div style="display:flex; gap:0.5rem; flex-wrap:wrap;">
            <button class="btn btn-sm ${isRead ? '' : 'btn-primary'}" onclick="app.itppWorkspace.toggleChapterRead(${ch.chapter})">
              ${isRead ? '✓ Đã học xong chương này (Bấm để bỏ)' : 'Đánh dấu đã học xong 済'}
            </button>
            ${chQuestions.length > 0 ? `
              <button class="btn btn-sm btn-primary" onclick="app.itppWorkspace.startExamForChapter(${ch.chapter})">
                ${ICONS.bolt} Luyện ${chQuestions.length} câu 過去問 chương ${ch.chapter} →
              </button>
            ` : ''}
          </div>
        </div>

        <div class="itpp-detail-box">
          <div style="display:flex; align-items:center; gap:0.6rem; flex-wrap:wrap; margin-bottom:0.45rem;">
            <span class="itpp-domain-badge ${ch.domain}">${dm.jp} · ${dm.shortVi}</span>
            <span class="itpp-ch-num">CHƯƠNG ${String(ch.chapter).padStart(2, '0')}</span>
          </div>
          <h2 style="margin:0; font-size:1.35rem; font-family:var(--font-jp);">${escapeHtml(ch.titleJp)}</h2>
          <div style="font-size:1rem; font-weight:700; color:var(--primary); margin:0.2rem 0 0.65rem;">${escapeHtml(ch.titleVi)}</div>
          <p style="margin:0; font-size:0.92rem; line-height:1.6; color:var(--text-muted);">${escapeHtml(ch.summaryVi)}</p>

          ${(ch.formulas && ch.formulas.length) ? `
            <div style="margin-top:1.15rem;">
              <div style="font-size:0.86rem; font-weight:800; text-transform:uppercase; letter-spacing:0.05em; color:var(--text);">Công thức &amp; Quy tắc hay ra thi</div>
              <div class="itpp-formula-grid">
                ${ch.formulas.map(f => `
                  <div class="itpp-formula-box">
                    <div class="itpp-formula-name">${escapeHtml(f.name)}</div>
                    <div class="itpp-formula-expr">${escapeHtml(f.expr)}</div>
                    ${f.note ? `<div class="itpp-formula-note">${escapeHtml(f.note)}</div>` : ''}
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}
        </div>

        <div class="itpp-detail-box">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:0.65rem; flex-wrap:wrap;">
            <div>
              <span style="font-size:0.98rem; font-weight:800; color:var(--text);">Bài giảng chi tiết theo sách (${(ch.lessons || []).length} bài)</span>
              <span id="itpp-ch-lesson-stat" class="itpp-progress-pill" style="margin-left:0.5rem;">Đã học ${(ch.lessons || []).filter(l => prog.readLessons.includes(l.code)).length}/${(ch.lessons || []).length} bài</span>
            </div>
            <div style="display:flex; gap:0.4rem;">
              <button type="button" class="btn btn-sm" onclick="app.itppWorkspace.toggleAllLessons(true)">Mở tất cả</button>
              <button type="button" class="btn btn-sm" onclick="app.itppWorkspace.toggleAllLessons(false)">Thu gọn</button>
            </div>
          </div>
          <div class="itpp-lesson-list" id="itpp-lessons-wrap">
            ${(() => {
              const lessons = ch.lessons || [];
              const firstUnread = lessons.findIndex(x => !prog.readLessons.includes(x.code));
              const openIdx = firstUnread >= 0 ? firstUnread : 0;
              return lessons.map((l, i) => {
                const isDone = prog.readLessons.includes(l.code);
                const isOpen = i === openIdx;
                return `
                  <div class="itpp-lesson-card ${isDone ? 'is-done' : ''} ${isOpen ? 'is-open' : ''}" data-code="${escapeHtml(l.code)}">
                    <div class="itpp-lesson-card-head" onclick="app.itppWorkspace.toggleLessonCard('${escapeHtml(l.code)}')">
                      <div class="itpp-lesson-head" style="margin-bottom:0;">
                        <span class="itpp-lesson-code">${escapeHtml(l.code)}</span>
                        <span style="font-family:var(--font-jp); font-weight:800; font-size:0.96rem;">${escapeHtml(l.titleJp)}</span>
                        <span style="font-size:0.84rem; color:var(--primary); font-weight:700;">— ${escapeHtml(l.titleVi)}</span>
                      </div>
                      <div style="display:flex; align-items:center; gap:0.45rem; flex-shrink:0;">
                        <button type="button" class="itpp-icon-btn itpp-lesson-check-btn ${isDone ? 'active' : ''}" title="${isDone ? 'Đã học bài này' : 'Đánh dấu đã học'}" onclick="app.itppWorkspace.toggleLessonRead('${escapeHtml(l.code)}', event)">${ICONS.check}</button>
                        <span class="itpp-lesson-chevron">▾</span>
                      </div>
                    </div>
                    <div class="itpp-lesson-body">
                      ${l.overviewVi ? `<div class="itpp-lesson-overview">${escapeHtml(l.overviewVi)}</div>` : ''}
                      ${(l.sections && l.sections.length) ? l.sections.map(sec => `
                        <div class="itpp-sec-block">
                          <div class="itpp-sec-heading">${escapeHtml(sec.heading)}</div>
                          ${sec.bodyVi ? `<div class="itpp-sec-body">${escapeHtml(sec.bodyVi)}</div>` : ''}
                          ${(sec.bullets && sec.bullets.length) ? `
                            <ul class="itpp-sec-bullets">
                              ${sec.bullets.map(b => `<li>${escapeHtml(b)}</li>`).join('')}
                            </ul>
                          ` : ''}
                        </div>
                      `).join('') : ((l.keyPoints && l.keyPoints.length) ? `
                        <ul class="itpp-sec-bullets" style="margin-top:0.65rem;">
                          ${l.keyPoints.map(kp => `<li>${escapeHtml(kp)}</li>`).join('')}
                        </ul>
                      ` : '')}
                      ${(l.comparisonTable && l.comparisonTable.headers && l.comparisonTable.rows) ? `
                        <div class="itpp-table-wrap">
                          ${l.comparisonTable.title ? `<div class="itpp-table-title">${escapeHtml(l.comparisonTable.title)}</div>` : ''}
                          <table class="itpp-table">
                            <thead><tr>${l.comparisonTable.headers.map(h => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead>
                            <tbody>
                              ${l.comparisonTable.rows.map(r => `<tr>${r.map(c => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`).join('')}
                            </tbody>
                          </table>
                        </div>
                      ` : ''}
                      ${l.workedExample ? `
                        <div class="itpp-worked-box">
                          <div style="font-weight:800; color:#0369A1; margin-bottom:0.25rem;">📐 Ví dụ tính toán: ${escapeHtml(l.workedExample.title || '')}</div>
                          ${l.workedExample.problem ? `<div style="margin-bottom:0.35rem;"><strong>Đề bài:</strong> ${escapeHtml(l.workedExample.problem)}</div>` : ''}
                          ${(l.workedExample.steps && l.workedExample.steps.length) ? `
                            <ol style="margin:0.25rem 0 0.35rem 1.2rem; padding:0;">
                              ${l.workedExample.steps.map(st => `<li>${escapeHtml(st)}</li>`).join('')}
                            </ol>
                          ` : ''}
                          ${l.workedExample.answer ? `<div style="font-weight:800; color:var(--text);">→ Đáp án: ${escapeHtml(l.workedExample.answer)}</div>` : ''}
                        </div>
                      ` : ''}
                      ${(l.examTips && l.examTips.length) ? `
                        <div class="itpp-tip-box">
                          <div style="font-weight:800; color:#B45309; margin-bottom:0.25rem;">試験のツボ · Điểm hay bẫy khi thi</div>
                          <ul style="margin:0.15rem 0 0 1.15rem; padding:0;">
                            ${l.examTips.map(tp => `<li>${escapeHtml(tp)}</li>`).join('')}
                          </ul>
                        </div>
                      ` : ''}
                      ${(l.keyTerms && l.keyTerms.length) ? `
                        <div class="itpp-term-chips">
                          ${l.keyTerms.map(t => `<button type="button" class="itpp-term-chip" title="Bấm để nghe phát âm" onclick="app.itppWorkspace.speak(${JSON.stringify(t).replace(/"/g, '&quot;')})">${escapeHtml(t)}</button>`).join('')}
                        </div>
                      ` : ''}
                    </div>
                  </div>
                `;
              }).join('');
            })()}
          </div>
        </div>

        ${chTerms.length ? `
          <div class="itpp-detail-box">
            <div style="font-size:0.95rem; font-weight:800; color:var(--text); margin-bottom:0.65rem;">Thuật ngữ trọng tâm Chương ${ch.chapter} (${chTerms.length} từ)</div>
            <div class="itpp-glossary-grid">
              ${chTerms.map(g => `
                <div class="itpp-term-card">
                  <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:0.4rem;">
                    <div>
                      <div style="font-family:var(--font-jp); font-weight:800; font-size:1rem;">${escapeHtml(g.term)}</div>
                      ${g.reading ? `<div style="font-size:0.76rem; color:var(--text-muted);">${escapeHtml(g.reading)}</div>` : ''}
                    </div>
                    <button class="itpp-icon-btn" title="Nghe" onclick="app.itppWorkspace.speakGlossaryById('${g.id}')">${ICONS.speak}</button>
                  </div>
                  ${g.abbr ? `<div><span class="itpp-abbr-badge">${escapeHtml(g.abbr)}</span></div>` : ''}
                  <div style="font-size:0.86rem; font-weight:600; color:var(--text);">${escapeHtml(g.vi)}</div>
                  ${g.note ? `<div style="font-size:0.76rem; color:var(--text-muted);">${escapeHtml(g.note)}</div>` : ''}
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}
      `;
    }

    // ==================== TAB 2: GLOSSARY & FLASHCARD ====================

    setGlossaryDomain(domain) {
      this.glossaryDomain = domain;
      this.glossaryLimit = 40;
      this.glossaryStudy = null;
      this.renderGlossary();
    }

    loadMoreGlossary() {
      this.glossaryLimit += 40;
      this.renderGlossary();
    }

    getFilteredGlossary() {
      const list = (this.data && this.data.glossary) || [];
      const q = (document.getElementById('itpp-glossary-search')?.value || '').trim().toLowerCase();
      return list.filter(g => {
        if (this.glossaryDomain !== 'all' && g.domain !== this.glossaryDomain) return false;
        if (q) {
          const hay = `${g.term} ${g.reading} ${g.abbr} ${g.vi} ${g.note}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
    }

    toggleMasteredGlossary(id, btnEl) {
      const prog = this.getProgress();
      const idx = prog.masteredGlossary.indexOf(id);
      const isNow = idx === -1;
      if (isNow) prog.masteredGlossary.push(id);
      else prog.masteredGlossary.splice(idx, 1);
      this.saveProgress(prog);

      const total = (this.data && this.data.glossary) ? this.data.glossary.length : 0;
      const statsEl = document.getElementById('itpp-glossary-progress');
      if (statsEl) statsEl.textContent = `Đã thuộc ${prog.masteredGlossary.length}/${total} từ`;

      const card = btnEl ? btnEl.closest('.itpp-term-card') : null;
      if (card) {
        card.classList.toggle('mastered', isNow);
        btnEl.classList.toggle('active', isNow);
        const existingStamp = card.querySelector('.bjt-hanko-stamp');
        if (isNow && !existingStamp) {
          card.insertAdjacentHTML('afterbegin', '<span class="bjt-hanko-stamp" aria-hidden="true">済</span>');
        } else if (!isNow && existingStamp) {
          existingStamp.remove();
        }
      }
    }

    startGlossaryFlashcard() {
      const pool = this.getFilteredGlossary();
      if (!pool.length) {
        this.app.showToast('Không có thuật ngữ nào trong bộ lọc.');
        return;
      }
      const prog = this.getProgress();
      const unmastered = pool.filter(x => !prog.masteredGlossary.includes(x.id));
      const queue = (unmastered.length ? unmastered : pool).slice().sort(() => Math.random() - 0.5).slice(0, 30);
      this.glossaryStudy = { queue, index: 0, flipped: false };
      this.renderGlossary();
    }

    _exitGlossaryFlashcard() {
      this.glossaryStudy = null;
      this.renderGlossary();
    }

    _flipGlossaryCard() {
      if (!this.glossaryStudy) return;
      this.glossaryStudy.flipped = !this.glossaryStudy.flipped;
      const el = document.getElementById('itpp-fc-card');
      if (el) el.classList.toggle('is-flipped', this.glossaryStudy.flipped);
    }

    _markGlossaryCard(known) {
      const st = this.glossaryStudy;
      if (!st || st.index >= st.queue.length) return;
      const item = st.queue[st.index];
      const prog = this.getProgress();
      const idx = prog.masteredGlossary.indexOf(item.id);
      if (known && idx === -1) {
        prog.masteredGlossary.push(item.id);
        this.saveProgress(prog);
      } else if (!known && idx !== -1) {
        prog.masteredGlossary.splice(idx, 1);
        this.saveProgress(prog);
      }
      st.index++;
      st.flipped = false;
      this.renderGlossary();
    }

    renderGlossary() {
      const body = document.getElementById('itpp-glossary-body');
      const pillsEl = document.getElementById('itpp-glossary-domain-pills');
      const searchWrap = document.getElementById('itpp-glossary-search-wrap');
      const statsEl = document.getElementById('itpp-glossary-progress');
      if (!body || !this.data) return;

      const all = this.data.glossary || [];
      const prog = this.getProgress();
      if (statsEl) statsEl.textContent = `Đã thuộc ${prog.masteredGlossary.length}/${all.length} từ`;

      if (pillsEl) pillsEl.style.display = this.glossaryStudy ? 'none' : '';
      if (searchWrap) searchWrap.style.display = this.glossaryStudy ? 'none' : '';

      if (this.glossaryStudy) {
        this._renderGlossaryFlashcard(body);
        return;
      }

      if (pillsEl) {
        const counts = { all: all.length, strategy: 0, management: 0, technology: 0 };
        all.forEach(g => { if (counts[g.domain] !== undefined) counts[g.domain]++; });
        pillsEl.innerHTML = [
          { k: 'all', label: `Tất cả (${counts.all})` },
          { k: 'strategy', label: `ストラテジ系 (${counts.strategy})` },
          { k: 'management', label: `マネジメント系 (${counts.management})` },
          { k: 'technology', label: `テクノロジ系 (${counts.technology})` }
        ].map(p => `
          <button class="it-pill-btn ${this.glossaryDomain === p.k ? 'active' : ''}" onclick="app.itppWorkspace.setGlossaryDomain('${p.k}')">${p.label}</button>
        `).join('');
      }

      const curQ = (document.getElementById('itpp-glossary-search')?.value || '').trim().toLowerCase();
      if (curQ !== this._lastGlossaryQuery) {
        this._lastGlossaryQuery = curQ;
        this.glossaryLimit = 40;
      }

      const list = this.getFilteredGlossary();
      if (!list.length) {
        body.innerHTML = '<div style="padding:2rem; text-align:center; color:var(--text-muted);">Không tìm thấy thuật ngữ phù hợp.</div>';
        return;
      }

      const shown = list.slice(0, this.glossaryLimit);
      body.innerHTML = `
        <div class="itpp-glossary-grid">
          ${shown.map(g => {
            const isDone = prog.masteredGlossary.includes(g.id);
            const dm = DOMAIN_META[g.domain] || DOMAIN_META.strategy;
            return `
              <div class="itpp-term-card ${isDone ? 'mastered' : ''}">
                ${isDone ? '<span class="bjt-hanko-stamp" aria-hidden="true">済</span>' : ''}
                <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:0.5rem;">
                  <div>
                    <div style="font-family:var(--font-jp); font-size:1.08rem; font-weight:800; color:var(--text);">${escapeHtml(g.term)}</div>
                    ${g.reading ? `<div style="font-size:0.78rem; color:var(--text-muted);">${escapeHtml(g.reading)}</div>` : ''}
                  </div>
                  <div style="display:flex; gap:0.3rem; flex-shrink:0;">
                    <button class="itpp-icon-btn" title="Nghe phát âm" onclick="app.itppWorkspace.speakGlossaryById('${g.id}')">${ICONS.speak}</button>
                    <button class="itpp-icon-btn ${isDone ? 'active' : ''}" title="${isDone ? 'Đã thuộc' : 'Đánh dấu đã thuộc'}" onclick="app.itppWorkspace.toggleMasteredGlossary('${g.id}', this)">${ICONS.check}</button>
                  </div>
                </div>
                <div style="display:flex; gap:0.35rem; align-items:center; flex-wrap:wrap;">
                  <span class="itpp-domain-badge ${g.domain}">${dm.shortVi} · Ch.${g.chapter}</span>
                  ${g.abbr ? `<span class="itpp-abbr-badge">${escapeHtml(g.abbr)}</span>` : ''}
                </div>
                <div style="font-size:0.9rem; font-weight:700; color:var(--text); margin-top:0.15rem;">${escapeHtml(g.vi)}</div>
                ${g.example ? `<div style="font-size:0.78rem; color:var(--text-muted); font-family:var(--font-jp);">${escapeHtml(g.example)}</div>` : ''}
                ${g.note ? `<div style="font-size:0.78rem; color:var(--primary); font-weight:600;">${escapeHtml(g.note)}</div>` : ''}
              </div>
            `;
          }).join('')}
        </div>
        ${list.length > shown.length ? `
          <div style="text-align:center; margin-top:1.15rem;">
            <button class="btn" onclick="app.itppWorkspace.loadMoreGlossary()">Xem thêm (+40 / còn ${list.length - shown.length} từ)</button>
          </div>
        ` : ''}
      `;
    }

    _renderGlossaryFlashcard(body) {
      const st = this.glossaryStudy;
      if (st.index >= st.queue.length) {
        body.innerHTML = `
          <div class="quiz-question-box" style="max-width:520px; margin:0 auto; text-align:center; padding:2rem;">
            <div style="font-size:1.25rem; font-weight:800;">Hoàn thành Flashcard IT Passport!</div>
            <div style="font-size:0.92rem; color:var(--text-muted); margin:0.5rem 0 1.15rem;">Bạn đã ôn xong <strong>${st.queue.length}</strong> thuật ngữ.</div>
            <button class="btn btn-primary" onclick="app.itppWorkspace._exitGlossaryFlashcard()">Quay lại kho từ →</button>
          </div>
        `;
        return;
      }

      const item = st.queue[st.index];
      const pct = Math.round(((st.index + 1) / st.queue.length) * 100);
      const dm = DOMAIN_META[item.domain] || DOMAIN_META.strategy;

      body.innerHTML = `
        <div style="max-width:620px; margin:0 auto;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.65rem;">
            <button class="btn btn-sm" onclick="app.itppWorkspace._exitGlossaryFlashcard()">← Thoát Flashcard</button>
            <span style="font-family:var(--font-mono); font-size:0.84rem; font-weight:700; color:var(--text-muted);">Thẻ ${st.index + 1} / ${st.queue.length}</span>
          </div>
          <div class="progress-bar" style="margin-bottom:1.1rem;"><div class="progress-fill" style="width:${pct}%;"></div></div>
          <div class="itpp-fc-scene">
            <div class="itpp-fc-card ${st.flipped ? 'is-flipped' : ''}" id="itpp-fc-card" onclick="app.itppWorkspace._flipGlossaryCard()">
              <div class="itpp-fc-face front">
                <span class="itpp-domain-badge ${item.domain}" style="margin-bottom:0.6rem;">${dm.jp} · Ch.${item.chapter}</span>
                <div style="font-family:var(--font-jp); font-size:1.85rem; font-weight:800; color:var(--text);">${escapeHtml(item.term)}</div>
                ${item.reading ? `<div style="font-size:0.96rem; color:var(--text-muted); margin-top:0.25rem;">${escapeHtml(item.reading)}</div>` : ''}
                ${item.abbr ? `<span class="itpp-abbr-badge" style="margin-top:0.5rem;">${escapeHtml(item.abbr)}</span>` : ''}
                <div style="margin-top:1.1rem; font-size:0.78rem; color:var(--text-muted);">Bấm vào thẻ hoặc Space để lật xem nghĩa</div>
              </div>
              <div class="itpp-fc-face back" style="gap:0.55rem;">
                <div style="font-size:1.08rem; font-weight:800; color:var(--text);">${escapeHtml(item.vi)}</div>
                ${item.example ? `<div style="font-family:var(--font-jp); font-size:0.86rem; color:var(--text-muted);">${escapeHtml(item.example)}</div>` : ''}
                ${item.note ? `<div style="font-size:0.84rem; color:var(--primary); font-weight:600; background:var(--surface-elevated); padding:0.55rem 0.85rem; border-radius:8px; border:1px solid var(--border-strong);">${escapeHtml(item.note)}</div>` : ''}
              </div>
            </div>
          </div>
          <div style="display:flex; justify-content:center; gap:0.75rem; margin-top:1rem; flex-wrap:wrap;">
            <button class="btn" onclick="app.itppWorkspace.speakGlossaryById('${item.id}')">${ICONS.speak} Nghe</button>
            <button class="btn itpp-fc-btn-miss" onclick="app.itppWorkspace._markGlossaryCard(false)">← Chưa nhớ</button>
            <button class="btn btn-primary itpp-fc-btn-know" onclick="app.itppWorkspace._markGlossaryCard(true)">Đã thuộc 済 →</button>
          </div>
          <div class="itpp-kbd-hint">Phím tắt: <code>Space</code> Lật thẻ · <code>←</code> Chưa nhớ · <code>→</code> Đã thuộc</div>
        </div>
      `;
    }

    // ==================== TAB 3: EXAM / KAKOMON ====================

    startExam(opts = {}) {
      if (!this.data || !this.data.questions) return;
      this._stopExamTimer();

      const {
        mode = 'quick',
        domain = 'all',
        chapter = null,
        mistakesOnly = false,
        customQueue = null,
        count = 15,
        timerSec = 0,
        label = 'Luyện đề IT Passport'
      } = opts;

      const prog = this.getProgress();
      let pool = customQueue ? customQueue.slice() : this.data.questions.slice();

      if (!customQueue) {
        if (mistakesOnly) {
          pool = pool.filter(q => prog.wrongQuestions.includes(q.id));
        } else {
          if (domain && domain !== 'all') pool = pool.filter(q => q.domain === domain);
          if (chapter) pool = pool.filter(q => q.chapter === Number(chapter));
        }
      }

      if (!pool.length) {
        this.app.showToast(mistakesOnly ? 'Không còn câu hay sai nào!' : 'Chưa có câu hỏi cho bộ lọc này.');
        return;
      }

      const shuffled = pool.slice().sort(() => Math.random() - 0.5);
      const limit = customQueue ? shuffled.length : Math.min(count || shuffled.length, shuffled.length);
      const queue = shuffled.slice(0, limit);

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
        showVi: false,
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
          const el = document.getElementById('itpp-exam-timer');
          if (el) el.textContent = this._formatTimer(this.examState.timerSec);
          if (this.examState.timerSec <= 0) {
            this._stopExamTimer();
            this.examState.index = this.examState.queue.length;
            this.renderExam();
            this.app.showToast('Hết giờ làm bài thi thử CBT!');
          }
        }, 1000);
      }

      this.renderExam();
    }

    startExamForChapter(chNum) {
      const ch = (this.data && this.data.chapters || []).find(c => c.chapter === Number(chNum));
      const label = ch ? `Đề Chương ${ch.chapter}: ${ch.titleVi}` : `Đề Chương ${chNum}`;
      this.navigateSubView('exam').then(() => {
        this.startExam({ mode: 'chapter', chapter: chNum, count: 99, label });
      });
    }

    _formatTimer(sec) {
      const s = Math.max(0, sec | 0);
      const m = Math.floor(s / 60);
      const r = s % 60;
      return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
    }

    _exitExam() {
      this._stopExamTimer();
      this.examState = null;
      this.renderExam();
    }

    _toggleExamTrans() {
      const box = document.getElementById('itpp-qfb-trans');
      const btn = document.getElementById('itpp-qfb-trans-btn');
      if (!box) return;
      const open = box.style.display === 'none' || !box.style.display;
      box.style.display = open ? 'block' : 'none';
      if (btn) btn.textContent = open ? 'Ẩn bản dịch tiếng Việt' : 'Xem bản dịch tiếng Việt (Đề & 4 đáp án)';
    }

    _selectExamOpt(oIdx) {
      const st = this.examState;
      if (!st || st.answered) return;
      st.answered = true;
      st.selected = oIdx;

      const q = st.queue[st.index];
      const ok = oIdx === q.answer;
      if (ok) st.correct++;
      st.streak = ok ? (st.streak || 0) + 1 : 0;
      st.results.push({ id: q.id, domain: q.domain, ok, q });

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
        const btn = document.getElementById(`itpp-qopt-${i}`);
        if (!btn) return;
        btn.disabled = true;
        if (i === q.answer) btn.classList.add('correct');
        else if (i === oIdx && !ok) btn.classList.add('incorrect');
      });

      if (global.BJTManga && typeof global.BJTManga.popSfx === 'function') {
        const chosenBtn = document.getElementById(`itpp-qopt-${oIdx}`);
        if (chosenBtn) global.BJTManga.popSfx(chosenBtn, ok, st.streak);
      }

      const fb = document.getElementById('itpp-qfb');
      const ft = document.getElementById('itpp-qfb-title');
      if (fb) {
        fb.style.display = 'block';
        fb.classList.remove('correct', 'incorrect');
        fb.classList.add(ok ? 'correct' : 'incorrect');
      }
      if (ft) {
        const correctOpt = q.options[q.answer];
        ft.style.color = ok ? '#15803D' : '#B91C1C';
        ft.textContent = ok
          ? `Chính xác! (${correctOpt ? correctOpt.label : ''})`
          : `Chưa đúng — Đáp án đúng là ${correctOpt ? correctOpt.label : ''}`;
      }
    }

    _nextExamQuestion() {
      if (!this.examState) return;
      this.examState.index++;
      this.renderExam();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    _retrySessionWrong() {
      if (!this.examState) return;
      const wrongQs = this.examState.results.filter(r => !r.ok).map(r => r.q);
      if (!wrongQs.length) return;
      this.startExam({
        mode: 'retry',
        customQueue: wrongQs,
        label: `Ôn lại ${wrongQs.length} câu vừa sai`
      });
    }

    renderExam() {
      const body = document.getElementById('itpp-exam-body');
      const statsEl = document.getElementById('itpp-exam-progress');
      if (!body || !this.data) return;

      const allQ = this.data.questions || [];
      const prog = this.getProgress();
      if (statsEl) {
        statsEl.textContent = `Đã làm ${prog.doneQuestions.length}/${allQ.length} câu · ${prog.wrongQuestions.length} câu hay sai`;
      }

      if (this.examState) {
        if (this.examState.index >= this.examState.queue.length) {
          this._renderExamSummary(body);
        } else {
          this._renderExamQuestion(body);
        }
        return;
      }

      const counts = { strategy: 0, management: 0, technology: 0 };
      allQ.forEach(q => { if (counts[q.domain] !== undefined) counts[q.domain]++; });
      const chapters = this.data.chapters || [];

      body.innerHTML = `
        <div class="itpp-exam-hub">
          <div class="itpp-detail-box" style="margin-bottom:0;">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:1rem; flex-wrap:wrap;">
              <div>
                <div style="font-size:1.15rem; font-weight:800; color:var(--text);">Kho Đề thi thật IT Passport — 出る順！過去問</div>
                <div style="font-size:0.86rem; color:var(--text-muted); margin-top:0.2rem;">
                  Tổng cộng <strong>${allQ.length}</strong> câu 過去問 chọn lọc theo 15 chương kèm giải thích chi tiết tiếng Việt.
                </div>
              </div>
              <div style="display:flex; gap:0.55rem; flex-wrap:wrap;">
                <button class="btn btn-primary" onclick="app.itppWorkspace.startExam({ mode:'quick', count:15, label:'Luyện nhanh 15 câu' })">
                  ${ICONS.bolt} Luyện nhanh 15 câu
                </button>
                <button class="btn" style="border:2px solid var(--border); font-weight:700;" onclick="app.itppWorkspace.startExam({ mode:'cbt', count:30, timerSec:1500, label:'Thi thử CBT 30 câu (25 phút)' })">
                  Thi thử CBT 30 câu (25 phút)
                </button>
                ${prog.wrongQuestions.length > 0 ? `
                  <button class="btn" style="border:1.5px solid #DC2626; color:#DC2626; font-weight:700;" onclick="app.itppWorkspace.startExam({ mode:'mistakes', mistakesOnly:true, count:50, label:'Ôn ${prog.wrongQuestions.length} câu hay sai' })">
                    Ôn ${prog.wrongQuestions.length} câu hay sai
                  </button>
                ` : ''}
              </div>
            </div>
          </div>

          <div class="itpp-domain-grid">
            ${['strategy', 'management', 'technology'].map(d => {
              const dm = DOMAIN_META[d];
              return `
                <button type="button" class="itpp-domain-card" onclick="app.itppWorkspace.startExam({ mode:'domain', domain:'${d}', count:20, label:'Luyện mảng ${dm.jp}' })">
                  <div style="display:flex; justify-content:space-between; align-items:center; width:100%;">
                    <span class="itpp-domain-badge ${d}">${dm.jp}</span>
                    <span style="font-family:var(--font-mono); font-size:0.76rem; font-weight:700; color:var(--text-muted);">${counts[d]} câu</span>
                  </div>
                  <div style="font-size:1.02rem; font-weight:800; color:var(--text); margin-top:0.25rem;">${dm.shortVi}</div>
                  <div style="font-size:0.82rem; color:var(--text-muted); flex:1;">${dm.vi}</div>
                  <div style="font-size:0.8rem; font-weight:800; color:var(--primary); margin-top:0.25rem;">Làm 20 câu mảng này →</div>
                </button>
              `;
            }).join('')}
          </div>

          <div class="itpp-detail-box" style="margin-bottom:0; display:flex; align-items:center; justify-content:space-between; gap:0.75rem; flex-wrap:wrap;">
            <div>
              <div style="font-size:0.95rem; font-weight:800; color:var(--text);">Hoặc chọn luyện riêng từng chương</div>
              <div style="font-size:0.8rem; color:var(--text-muted);">Ôn chắc từng phần ngay sau khi đọc lý thuyết</div>
            </div>
            <div style="display:flex; gap:0.5rem; align-items:center; flex-wrap:wrap;">
              <select id="itpp-exam-chapter-sel" class="level-combo-select" style="max-width:290px;">
                ${chapters.map(c => `<option value="${c.chapter}">Chương ${c.chapter}: ${escapeHtml(c.titleVi)}</option>`).join('')}
              </select>
              <button class="btn btn-sm btn-primary" onclick="app.itppWorkspace.startExamForChapter(document.getElementById('itpp-exam-chapter-sel').value)">Làm đề chương này →</button>
            </div>
          </div>
        </div>
      `;
    }

    _renderExamQuestion(body) {
      const st = this.examState;
      const q = st.queue[st.index];
      st.answered = false;
      const pct = Math.round(((st.index + 1) / st.queue.length) * 100);
      const dm = DOMAIN_META[q.domain] || DOMAIN_META.strategy;

      body.innerHTML = `
        <div style="max-width:740px; margin:0 auto;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:0.6rem; margin-bottom:0.65rem; flex-wrap:wrap;">
            <button class="btn btn-sm" onclick="app.itppWorkspace._exitExam()">← Thoát bài</button>
            <span style="font-size:0.82rem; font-weight:700; color:var(--text-muted);">${escapeHtml(st.label)}</span>
            <div style="display:flex; align-items:center; gap:0.55rem;">
              ${st.timerSec > 0 ? `<span class="itpp-timer-badge" id="itpp-exam-timer">${this._formatTimer(st.timerSec)}</span>` : ''}
              <span style="font-family:var(--font-mono); font-size:0.84rem; font-weight:700; color:var(--text-muted);">Câu ${st.index + 1} / ${st.queue.length}</span>
            </div>
          </div>

          <div class="progress-bar" style="margin-bottom:1.05rem;"><div class="progress-fill" style="width:${pct}%;"></div></div>

          <div class="quiz-question-box">
            <div class="itpp-quiz-kicker">
              <div style="display:flex; gap:0.45rem; align-items:center; flex-wrap:wrap;">
                <span class="itpp-domain-badge ${q.domain}">${dm.jp}</span>
                <span>Ch.${q.chapter} · ${escapeHtml(q.source)}</span>
              </div>
              <button class="itpp-icon-btn" title="Nghe đọc câu hỏi" onclick="app.itppWorkspace.speak(${JSON.stringify(q.questionJp).replace(/"/g, '&quot;')})">${ICONS.speak}</button>
            </div>
            <div class="itpp-jp-q">${escapeHtml(q.questionJp)}</div>
            ${q.diagram ? `<pre style="margin:0.75rem 0 0; padding:0.75rem 0.9rem; background:var(--surface-elevated); border:1.5px solid var(--border); border-radius:8px; font-family:var(--font-mono); font-size:0.8rem; line-height:1.5; overflow-x:auto; white-space:pre-wrap;">${escapeHtml(q.diagram)}</pre>` : ''}
          </div>

          <div style="display:flex; flex-direction:column; gap:0.55rem;">
            ${(q.options || []).map((o, idx) => `
              <button class="it-practice-opt" id="itpp-qopt-${idx}" onclick="app.itppWorkspace._selectExamOpt(${idx})">
                <span class="itpp-keycap">${escapeHtml(o.label)}</span>
                <span style="font-family:var(--font-jp); line-height:1.5;">${escapeHtml(o.jp)}</span>
              </button>
            `).join('')}
          </div>

          <div id="itpp-qfb" class="itpp-quiz-feedback" style="display:none;">
            <div class="itpp-qfb-header">
              <div id="itpp-qfb-title" style="font-size:0.96rem; font-weight:800;"></div>
              <button class="btn btn-sm btn-primary" onclick="app.itppWorkspace._nextExamQuestion()">Câu tiếp theo →</button>
            </div>
            ${q.keyTerm ? `<div style="margin-bottom:0.45rem;"><span class="itpp-abbr-badge">Từ khóa: ${escapeHtml(q.keyTerm)}</span></div>` : ''}
            <div style="font-size:0.88rem; line-height:1.6; color:var(--text);">${escapeHtml(q.explanationVi)}</div>
            <div style="margin-top:0.65rem; padding-top:0.55rem; border-top:1px dashed var(--border-strong);">
              <button type="button" class="btn btn-sm" id="itpp-qfb-trans-btn" onclick="app.itppWorkspace._toggleExamTrans()">Xem bản dịch tiếng Việt (Đề &amp; 4 đáp án)</button>
              <div id="itpp-qfb-trans" class="itpp-vi-q" style="display:none;">
                <div style="margin-bottom:0.45rem;"><strong>Dịch đề:</strong> ${escapeHtml(q.questionVi)}</div>
                <div style="display:flex; flex-direction:column; gap:0.25rem; font-size:0.84rem;">
                  ${(q.options || []).map(o => `<div><strong>${escapeHtml(o.label)}.</strong> ${escapeHtml(o.vi && o.vi !== o.jp ? o.vi : o.jp)}</div>`).join('')}
                </div>
              </div>
            </div>
          </div>

          <div class="itpp-kbd-hint">Phím tắt: <code>1–4</code> Chọn nhanh ア/イ/ウ/エ · <code>Enter</code> Câu tiếp theo</div>
        </div>
      `;
    }

    _renderExamSummary(body) {
      this._stopExamTimer();
      const st = this.examState;
      const total = st.queue.length || 1;
      const pct = Math.round((st.correct / total) * 100);
      const passed = pct >= 60;
      const wrongCount = st.results.filter(r => !r.ok).length;

      const byDomain = { strategy: [0, 0], management: [0, 0], technology: [0, 0] };
      st.results.forEach(r => {
        if (byDomain[r.domain]) {
          byDomain[r.domain][1]++;
          if (r.ok) byDomain[r.domain][0]++;
        }
      });

      body.innerHTML = `
        <div class="quiz-question-box" style="max-width:620px; margin:0 auto; padding:1.75rem; text-align:center;">
          <div class="itpp-domain-badge ${passed ? 'management' : 'technology'}" style="margin-bottom:0.65rem;">
            ${passed ? 'ĐẠT CHUẨN 合格ライン (≥ 60%)' : 'CẦN CỦNG CỐ THÊM (< 60%)'}
          </div>
          <div style="font-size:1.35rem; font-weight:800;">Hoàn thành: ${escapeHtml(st.label)}</div>
          <div style="font-size:1.15rem; margin:0.6rem 0 1.15rem; color:var(--text-muted);">
            Đúng <strong style="color:var(--text);">${st.correct} / ${st.queue.length}</strong> câu (<strong style="color:var(--primary);">${pct}%</strong>)
          </div>

          <div style="display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:0.65rem; margin-bottom:1.25rem; text-align:center;">
            ${['strategy', 'management', 'technology'].map(d => {
              const [c, t] = byDomain[d];
              const dm = DOMAIN_META[d];
              return `
                <div style="background:var(--surface-elevated); border:1.5px solid var(--border); border-radius:10px; padding:0.65rem;">
                  <div style="font-size:0.72rem; font-weight:800; color:var(--text-muted);">${dm.shortVi}</div>
                  <div style="font-family:var(--font-mono); font-size:1rem; font-weight:800; margin-top:0.15rem;">${t ? `${c}/${t}` : '—'}</div>
                </div>
              `;
            }).join('')}
          </div>

          <div style="display:flex; justify-content:center; gap:0.7rem; flex-wrap:wrap;">
            ${wrongCount > 0 ? `<button class="btn" style="border:2px solid #DC2626; color:#DC2626; font-weight:700;" onclick="app.itppWorkspace._retrySessionWrong()">Ôn lại ${wrongCount} câu vừa sai</button>` : ''}
            <button class="btn btn-primary" onclick="app.itppWorkspace._exitExam()">Quay lại kho đề →</button>
          </div>
        </div>
      `;
    }
  }

  global.ITPPWorkspace = ITPPWorkspace;
})(window);
