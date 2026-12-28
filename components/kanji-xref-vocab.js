/**
 * Kanji Master Cross-Reference Hover/Jump & Expanded Vocabulary Popup
 * - Loads data/kanji-vocab-index.json lazily (20,083 verified compounds across N5-N1, BJT, BrSE, IT, ITPP)
 * - Adds "Xem thêm (+N từ ghép)" button + searchable/filterable modal to Flashcard & Kanji Detail Modal
 * - Annotates every other Kanji in examples with hover underline + compact meaning/On/Kun popover
 * - Click any Kanji to jump to its full study card (cross-level N5-N1) with a Return Trail back to study progress
 */
(function (global) {
  'use strict';

  const KANJI_RE = /[\u4e00-\u9fff]/g;

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function injectStyles() {
    if (document.getElementById('kanji-xref-style')) return;
    const style = document.createElement('style');
    style.id = 'kanji-xref-style';
    style.textContent = `
      .kanji-xref {
        display: inline;
        border-bottom: 1.5px dotted rgba(180, 83, 9, 0.45);
        border-radius: 2px;
        cursor: pointer;
        transition: background 0.12s ease, border-color 0.12s ease, color 0.12s ease;
      }
      .kanji-xref:hover {
        background: rgba(217, 119, 6, 0.14);
        border-bottom: 2px solid var(--accent, #D97706);
        color: var(--accent, #D97706);
      }
      html[data-theme="dark"] .kanji-xref {
        border-bottom-color: rgba(251, 191, 36, 0.42);
      }
      html[data-theme="dark"] .kanji-xref:hover {
        background: rgba(251, 191, 36, 0.18);
        border-bottom-color: #FBBF24;
        color: #FBBF24;
      }

      /* Floating compact hover popover */
      #kanji-hover-popover {
        position: fixed;
        z-index: 10050;
        width: 268px;
        max-width: calc(100vw - 20px);
        padding: 0.72rem 0.85rem;
        border-radius: 11px;
        border: 2px solid var(--manga-ink, #16161A);
        background: var(--surface, #fff);
        color: var(--text, #18181B);
        box-shadow: 5px 5px 0 rgba(22, 22, 26, 0.22);
        pointer-events: none;
        opacity: 0;
        transform: translateY(4px);
        transition: opacity 0.12s ease, transform 0.12s ease;
      }
      #kanji-hover-popover.visible {
        opacity: 1;
        transform: translateY(0);
      }
      html[data-theme="dark"] #kanji-hover-popover {
        border-color: rgba(245, 242, 235, 0.35);
        box-shadow: 5px 5px 0 rgba(0, 0, 0, 0.55);
      }
      .kxp-head {
        display: flex;
        align-items: center;
        gap: 0.55rem;
        margin-bottom: 0.35rem;
      }
      .kxp-char {
        font-family: 'Klee One', 'UD Digi Kyokasho N-R', var(--font-kanji);
        font-size: 2rem;
        line-height: 1;
        font-weight: 400;
      }
      .kxp-lvl {
        display: inline-block;
        font-family: var(--font-mono, monospace);
        font-size: 0.66rem;
        font-weight: 800;
        padding: 0.1rem 0.4rem;
        border-radius: 999px;
        background: var(--accent-soft, rgba(217, 119, 6, 0.14));
        color: var(--accent, #D97706);
        border: 1px solid currentColor;
      }
      .kxp-hv {
        font-size: 0.82rem;
        font-weight: 800;
        color: var(--accent, #D97706);
        letter-spacing: 0.03em;
      }
      .kxp-mean {
        font-size: 0.86rem;
        font-weight: 700;
        line-height: 1.35;
        margin-bottom: 0.3rem;
      }
      .kxp-read {
        font-family: var(--font-jp, 'Noto Sans JP', sans-serif);
        font-size: 0.76rem;
        color: var(--text-muted);
        line-height: 1.45;
      }
      .kxp-hint {
        margin-top: 0.35rem;
        padding-top: 0.3rem;
        border-top: 1px dashed var(--border);
        font-size: 0.7rem;
        color: var(--accent, #D97706);
        font-weight: 600;
      }

      /* "Xem thêm từ ghép" button */
      .kxv-more-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 0.4rem;
        width: 100%;
        margin-top: 0.65rem;
        padding: 0.5rem 0.85rem;
        border-radius: 9px;
        border: 1.5px dashed var(--accent, #D97706);
        background: var(--accent-soft, rgba(217, 119, 6, 0.08));
        color: var(--accent, #D97706);
        font-size: 0.82rem;
        font-weight: 700;
        cursor: pointer;
        transition: all 0.14s ease;
      }
      .kxv-more-btn:hover {
        background: var(--accent, #D97706);
        color: #fff;
        border-style: solid;
      }

      /* Return banner inside #kanji-modal when jumped from study/another kanji */
      .kxv-return-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.5rem;
        flex-wrap: wrap;
        margin-bottom: 0.85rem;
        padding: 0.5rem 0.7rem;
        border-radius: 9px;
        background: var(--accent-soft, rgba(217, 119, 6, 0.1));
        border: 1.5px solid var(--accent, #D97706);
      }
      .kxv-return-btn {
        display: inline-flex;
        align-items: center;
        gap: 0.35rem;
        padding: 0.32rem 0.7rem;
        border-radius: 7px;
        border: 1.5px solid var(--accent, #D97706);
        background: var(--accent, #D97706);
        color: #fff;
        font-size: 0.8rem;
        font-weight: 700;
        cursor: pointer;
      }
      .kxv-return-btn:hover { opacity: 0.92; }

      /* Expanded vocab modal list */
      .kxv-pills {
        display: flex;
        gap: 0.35rem;
        flex-wrap: wrap;
        margin-bottom: 0.65rem;
      }
      .kxv-pill {
        padding: 0.24rem 0.62rem;
        border-radius: 999px;
        border: 1.5px solid var(--border);
        background: var(--surface);
        color: var(--text-muted);
        font-size: 0.74rem;
        font-weight: 700;
        cursor: pointer;
      }
      .kxv-pill.active {
        background: var(--accent, #D97706);
        border-color: var(--accent, #D97706);
        color: #fff;
      }
      .kxv-list {
        max-height: 52vh;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 0.45rem;
        padding-right: 0.2rem;
      }
      .kxv-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.6rem;
        padding: 0.55rem 0.7rem;
        border-radius: 9px;
        border: 1px solid var(--border);
        background: var(--bg-soft, rgba(0, 0, 0, 0.02));
      }
      .kxv-tag {
        display: inline-block;
        font-family: var(--font-mono, monospace);
        font-size: 0.65rem;
        font-weight: 800;
        padding: 0.08rem 0.38rem;
        border-radius: 5px;
        background: var(--surface);
        border: 1px solid var(--border);
        color: var(--text-muted);
        margin-left: 0.35rem;
        vertical-align: middle;
      }
    `;
    document.head.appendChild(style);
  }

  class KanjiXrefVocab {
    constructor() {
      this.index = null;
      this.loadingPromise = null;
      this.kanjiLookup = null; // char -> { obj, level }
      this.trail = [];         // return stack when jumping via click
      this.moreState = null;   // { char, items, tag, query }
      this.activeModalKanji = null; // currently displayed kanji in #kanji-modal
      this._hoverEl = null;
      this._init();
    }

    _init() {
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => this._setupDom(), { once: true });
      } else {
        this._setupDom();
      }
    }

    _setupDom() {
      injectStyles();
      this._ensurePopover();
      this._ensureMoreModal();
      this._bindDelegatedEvents();
      this.ensureIndexLoaded();
    }

    _ensureLookup() {
      if (this.kanjiLookup) return this.kanjiLookup;
      const map = new Map();
      const byLvl = global.KANJI_DATA_BY_LEVEL || {};
      // Prefer N5 -> N1 order so lower JLPT level badge is shown if ever duplicated
      for (const lvl of ['N5', 'N4', 'N3', 'N2', 'N1']) {
        const list = byLvl[lvl] || [];
        for (const k of list) {
          if (k && k.kanji && !map.has(k.kanji)) {
            map.set(k.kanji, { obj: k, level: lvl });
          }
        }
      }
      if (map.size > 0) this.kanjiLookup = map;
      return map;
    }

    findKanji(ch) {
      return this._ensureLookup().get(ch) || null;
    }

    async ensureIndexLoaded() {
      if (this.index) return this.index;
      if (this.loadingPromise) return this.loadingPromise;
      this.loadingPromise = fetch('/data/kanji-vocab-index.json?v=1')
        .then(r => (r.ok ? r.json() : {}))
        .then(data => {
          this.index = data || {};
          this.refreshMoreButtons();
          return this.index;
        })
        .catch(() => {
          this.index = {};
          return this.index;
        });
      return this.loadingPromise;
    }

    getExpandedWords(kanjiChar, primaryExamples) {
      const raw = (this.index && this.index[kanjiChar]) || [];
      const seen = new Set();
      const merged = [];
      // Put book primary examples first so the modal shows complete picture, or mark them
      (primaryExamples || []).forEach(ex => {
        const w = (ex.word || ex.w || '').trim();
        const r = (ex.reading || ex.r || '').trim();
        const m = (ex.meaning || ex.m || '').trim();
        if (w && !seen.has(w)) {
          seen.add(w);
          merged.push({ word: w, reading: r, meaning: m, tag: 'Sách', isPrimary: true });
        }
      });
      raw.forEach(item => {
        const [w, r, m, tag] = item;
        if (w && !seen.has(w)) {
          seen.add(w);
          merged.push({ word: w, reading: r || '', meaning: m || '', tag: tag || 'JLPT', isPrimary: false });
        }
      });
      return merged;
    }

    getExtraCount(kanjiChar, primaryExamples) {
      const all = this.getExpandedWords(kanjiChar, primaryExamples);
      return all.filter(x => !x.isPrimary).length;
    }

    annotateText(text, currentKanjiChar) {
      const safe = esc(text);
      const lookup = this._ensureLookup();
      return safe.replace(KANJI_RE, (ch) => {
        if (ch === currentKanjiChar) return ch;
        if (!lookup.has(ch)) return ch;
        return `<span class="kanji-xref" data-kchar="${ch}">${ch}</span>`;
      });
    }

    renderMoreButtonHtml(kanjiChar, primaryExamples, containerId) {
      const extra = this.getExtraCount(kanjiChar, primaryExamples);
      if (!this.index) {
        return `<button type="button" class="kxv-more-btn" data-kxv-btn="${esc(kanjiChar)}" onclick="event.stopPropagation(); kanjiXref.openMoreModal('${esc(kanjiChar)}')">📚 Xem thêm từ ghép mở rộng...</button>`;
      }
      if (extra <= 0) return '';
      return `<button type="button" class="kxv-more-btn" data-kxv-btn="${esc(kanjiChar)}" onclick="event.stopPropagation(); kanjiXref.openMoreModal('${esc(kanjiChar)}')">📚 Xem thêm từ ghép mở rộng (+${extra} từ · N5–N1, BJT, IT)</button>`;
    }

    refreshMoreButtons() {
      document.querySelectorAll('[data-kxv-btn]').forEach(btn => {
        const ch = btn.getAttribute('data-kxv-btn');
        const info = this.findKanji(ch);
        const extra = this.getExtraCount(ch, info ? info.obj.examples : []);
        if (extra > 0) {
          btn.textContent = `📚 Xem thêm từ ghép mở rộng (+${extra} từ · N5–N1, BJT, IT)`;
          btn.style.display = 'inline-flex';
        } else {
          btn.style.display = 'none';
        }
      });
    }

    _ensurePopover() {
      if (document.getElementById('kanji-hover-popover')) return;
      const el = document.createElement('div');
      el.id = 'kanji-hover-popover';
      document.body.appendChild(el);
    }

    _ensureMoreModal() {
      if (document.getElementById('kanji-more-vocab-modal')) return;
      const ov = document.createElement('div');
      ov.className = 'modal-overlay';
      ov.id = 'kanji-more-vocab-modal';
      ov.onclick = (e) => { if (e.target === ov) this.closeMoreModal(); };
      ov.innerHTML = `
        <div class="modal-card" style="max-width:600px;">
          <button class="modal-close" onclick="kanjiXref.closeMoreModal()">✕</button>
          <div id="kxv-more-body"></div>
        </div>
      `;
      document.body.appendChild(ov);
    }

    _bindDelegatedEvents() {
      document.addEventListener('mouseover', (e) => {
        const target = e.target && e.target.closest ? e.target.closest('.kanji-xref') : null;
        if (!target) return;
        this._hoverEl = target;
        this._showPopover(target);
      });

      document.addEventListener('mouseout', (e) => {
        const target = e.target && e.target.closest ? e.target.closest('.kanji-xref') : null;
        if (!target) return;
        this._hoverEl = null;
        this._hidePopover();
      });

      document.addEventListener('scroll', () => this._hidePopover(), true);

      document.addEventListener('click', (e) => {
        const target = e.target && e.target.closest ? e.target.closest('.kanji-xref') : null;
        if (!target) return;
        e.preventDefault();
        e.stopPropagation();
        this._hidePopover();
        const ch = target.getAttribute('data-kchar');
        if (ch) this.jumpToKanji(ch);
      }, true);
    }

    _showPopover(el) {
      const ch = el.getAttribute('data-kchar');
      const info = this.findKanji(ch);
      const pop = document.getElementById('kanji-hover-popover');
      if (!info || !pop) return;
      const k = info.obj;
      const onStr = (k.on && k.on.length) ? k.on.join('・') : '—';
      const kunStr = (k.kun && k.kun.length) ? k.kun.join('・') : '—';

      pop.innerHTML = `
        <div class="kxp-head">
          <span class="kxp-char">${esc(k.kanji)}</span>
          <div>
            <div style="display:flex; align-items:center; gap:0.35rem;">
              <span class="kxp-lvl">${esc(info.level)}</span>
              ${k.hv ? `<span class="kxp-hv">[${esc(k.hv)}]</span>` : ''}
            </div>
            <div style="font-size:0.7rem; color:var(--text-muted); margin-top:0.12rem;">${k.strokeCount || '?'} nét · ${esc(k.chapterName || '')}</div>
          </div>
        </div>
        <div class="kxp-mean">${esc(k.meaning || '')}</div>
        <div class="kxp-read"><strong>音:</strong> ${esc(onStr)}<br><strong>訓:</strong> ${esc(kunStr)}</div>
        <div class="kxp-hint">Bấm để mở trang học chữ này →</div>
      `;

      pop.classList.add('visible');
      const rect = el.getBoundingClientRect();
      const pw = pop.offsetWidth || 268;
      const ph = pop.offsetHeight || 130;
      let left = rect.left + rect.width / 2 - pw / 2;
      left = Math.max(10, Math.min(window.innerWidth - pw - 10, left));
      let top = rect.top - ph - 10;
      if (top < 10) top = rect.bottom + 10;
      pop.style.left = `${Math.round(left)}px`;
      pop.style.top = `${Math.round(top)}px`;
    }

    _hidePopover() {
      const pop = document.getElementById('kanji-hover-popover');
      if (pop) pop.classList.remove('visible');
    }

    async openMoreModal(kanjiChar) {
      await this.ensureIndexLoaded();
      const info = this.findKanji(kanjiChar);
      const primary = info ? info.obj.examples : [];
      const items = this.getExpandedWords(kanjiChar, primary);
      this.moreState = { char: kanjiChar, info, items, tag: 'all', query: '' };
      this._renderMoreModal();
      const ov = document.getElementById('kanji-more-vocab-modal');
      if (ov) ov.classList.add('active');
      if (global.app && global.app.syncModalScrollLock) global.app.syncModalScrollLock();
    }

    closeMoreModal() {
      const ov = document.getElementById('kanji-more-vocab-modal');
      if (ov) ov.classList.remove('active');
      if (global.app && global.app.syncModalScrollLock) global.app.syncModalScrollLock();
    }

    setMoreTag(tag) {
      if (!this.moreState) return;
      this.moreState.tag = tag;
      this._renderMoreModal();
    }

    setMoreQuery(q) {
      if (!this.moreState) return;
      this.moreState.query = q || '';
      this._renderMoreModal();
    }

    _renderMoreModal() {
      const st = this.moreState;
      const body = document.getElementById('kxv-more-body');
      if (!st || !body) return;
      const k = st.info ? st.info.obj : { kanji: st.char, hv: '', meaning: '' };
      const tags = Array.from(new Set(st.items.map(x => x.tag)));
      const qLower = st.query.trim().toLowerCase();
      const filtered = st.items.filter(x => {
        if (st.tag !== 'all' && x.tag !== st.tag) return false;
        if (!qLower) return true;
        return x.word.includes(st.query.trim()) || x.reading.includes(st.query.trim()) || x.meaning.toLowerCase().includes(qLower);
      });

      body.innerHTML = `
        <div style="display:flex; align-items:center; gap:0.7rem; margin-bottom:0.8rem;">
          <span style="font-family:'Klee One', var(--font-kanji); font-size:2.6rem; line-height:1;">${esc(st.char)}</span>
          <div>
            <div style="display:flex; align-items:center; gap:0.45rem; flex-wrap:wrap;">
              <strong style="font-size:1.05rem;">Kho từ ghép mở rộng (${st.items.length} từ)</strong>
              ${k.hv ? `<span class="kxp-hv">[${esc(k.hv)}]</span>` : ''}
            </div>
            <div style="font-size:0.82rem; color:var(--text-muted);">${esc(k.meaning || '')} · Rê chuột / bấm chữ Kanji khác để tra nhanh</div>
          </div>
        </div>

        <div class="kxv-pills">
          <button type="button" class="kxv-pill ${st.tag === 'all' ? 'active' : ''}" onclick="kanjiXref.setMoreTag('all')">Tất cả (${st.items.length})</button>
          ${tags.map(t => {
            const cnt = st.items.filter(x => x.tag === t).length;
            return `<button type="button" class="kxv-pill ${st.tag === t ? 'active' : ''}" onclick="kanjiXref.setMoreTag('${esc(t)}')">${esc(t)} (${cnt})</button>`;
          }).join('')}
        </div>

        <input type="text" class="search-input" value="${esc(st.query)}" placeholder="Lọc nhanh từ ghép, cách đọc, nghĩa..." oninput="kanjiXref.setMoreQuery(this.value)" style="width:100%; margin-bottom:0.65rem;">

        <div class="kxv-list">
          ${filtered.length === 0 ? '<div style="text-align:center; padding:1.5rem; color:var(--text-muted);">Không có từ phù hợp.</div>' : filtered.map(x => {
            const speakSafe = esc(x.word).replace(/'/g, "\\'");
            return `
              <div class="kxv-row">
                <div style="min-width:0;">
                  <div style="font-family:var(--font-jp); font-size:1.06rem; font-weight:700;">
                    <ruby>${this.annotateText(x.word, st.char)}<rt>${esc(x.reading)}</rt></ruby>
                    <span class="kxv-tag">${esc(x.tag)}</span>
                  </div>
                  <div style="font-size:0.83rem; color:var(--text-muted); margin-top:0.15rem;">${esc(x.meaning)}</div>
                </div>
                <button type="button" class="icon-btn" title="Phát âm" onclick="app.speakText('${speakSafe}')" style="width:1.85rem;height:1.85rem;flex-shrink:0;">🔊</button>
              </div>
            `;
          }).join('')}
        </div>
      `;
    }

    jumpToKanji(char) {
      const target = this.findKanji(char);
      if (!target || !global.app) return;

      // Record return point on trail stack
      const moreOpen = document.getElementById('kanji-more-vocab-modal')?.classList.contains('active');
      const modalOpen = document.getElementById('kanji-modal')?.classList.contains('active');

      if (moreOpen) {
        this.closeMoreModal();
      }

      if (modalOpen && this.activeModalKanji) {
        this.trail.push({ type: 'kanji', char: this.activeModalKanji.obj.kanji, info: this.activeModalKanji });
      } else if (global.app.currentView === 'study' && global.app.db?.session?.active) {
        const curChar = document.getElementById('card-kanji-char')?.textContent || '';
        this.trail.push({ type: 'study', label: curChar ? `tiến trình học (${curChar})` : 'tiến trình học' });
      } else if (moreOpen && this.moreState?.char) {
        const srcInfo = this.findKanji(this.moreState.char);
        if (srcInfo) this.trail.push({ type: 'kanji', char: this.moreState.char, info: srcInfo });
      }

      this.openKanjiCardModal(target);
    }

    goBack() {
      if (!this.trail.length) {
        this.activeModalKanji = null;
        if (global.app) global.app.closeKanjiModal();
        return;
      }
      const prev = this.trail.pop();
      if (prev.type === 'kanji' && prev.info) {
        this.openKanjiCardModal(prev.info);
      } else {
        // Back to active study session (exact flashcard & flip state preserved!)
        this.activeModalKanji = null;
        if (global.app) global.app.closeKanjiModal();
      }
    }

    clearTrail() {
      this.trail = [];
      this.activeModalKanji = null;
    }

    openKanjiCardModal(info) {
      if (!info || !info.obj || !global.app) return;
      this.activeModalKanji = info;
      const k = info.obj;
      const lvl = info.level;
      const app = global.app;
      const isSameLevel = lvl === app.currentLevel;
      const rec = isSameLevel ? (app.db.cards[String(k.id)] || { status: 'new' }) : { status: 'new' };
      const statusMap = { new: 'Mới', learning: 'Đang học', mastered: 'Đã thuộc' };
      const statusLabel = isSameLevel ? (statusMap[rec.status] || rec.status) : `JLPT ${lvl}`;
      const isBm = isSameLevel && (app.db.bookmarks || []).includes(k.id);

      const backTarget = this.trail.length ? this.trail[this.trail.length - 1] : null;
      const backBarHtml = backTarget ? `
        <div class="kxv-return-bar">
          <button type="button" class="kxv-return-btn" onclick="kanjiXref.goBack()">
            ← Quay lại ${backTarget.type === 'kanji' ? `chữ ${esc(backTarget.char)}` : esc(backTarget.label)}
          </button>
          <span style="font-size:0.75rem; color:var(--text-muted);">Tiến trình học của bạn vẫn được giữ nguyên</span>
        </div>
      ` : '';

      const modalContent = document.getElementById('modal-content');
      modalContent.innerHTML = `
        ${backBarHtml}
        <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:1rem;">
          <div>
            <div style="display:flex; align-items:baseline; gap:0.75rem;">
              <div style="font-family:'Klee One', 'UD Digi Kyokasho N-R', var(--font-kanji); font-weight:400; font-size:4.5rem; line-height:1; color:var(--text);">${esc(k.kanji)}</div>
              <div style="font-size:1.4rem; font-weight:700; color:var(--accent); letter-spacing:0.05em;">[${esc(k.hv || '')}]</div>
            </div>
            <div style="font-size:0.85rem; color:var(--text-muted); margin-top:0.25rem;">JLPT ${esc(lvl)} · ${k.chapter}章 ${esc(k.chapterName)} · ${esc(k.section)} · Trang ${k.page}</div>
          </div>
          <div style="text-align:right;">
            <span class="card-badge">${k.strokeCount} nét</span>
            <div style="margin-top:0.5rem; font-size:0.85rem; font-weight:600; color:var(--accent);">${esc(statusLabel)}</div>
          </div>
        </div>

        <div style="font-size:1.15rem; font-weight:600; color:var(--accent); margin-bottom:1rem;">${esc(k.meaning)}</div>

        ${k.radicals ? `
        <div class="radicals-block" style="margin-bottom:1.1rem;">
          <div class="label">🧩 Bộ thủ & Chiết tự ghi nhớ</div>
          <div class="value">${esc(k.radicals)}</div>
        </div>
        ` : ''}

        <div class="readings-block">
          <div class="reading-item">
            <div class="label">Âm On</div>
            <div class="value">${k.on && k.on.length ? esc(k.on.join(', ')) : '—'}</div>
          </div>
          <div class="reading-item">
            <div class="label">Âm Kun</div>
            <div class="value">${k.kun && k.kun.length ? esc(k.kun.join(', ')) : '—'}</div>
          </div>
        </div>

        <div class="section-title">
          <span>Từ ghép & Ví dụ trong sách</span>
          <button class="icon-btn" title="Phát âm" onclick="app.speakText('${esc(k.kanji)}')" style="width:1.5rem;height:1.5rem;font-size:0.75rem;">🔊</button>
        </div>
        <div class="examples-list" style="margin-bottom:0.75rem;">
          ${(k.examples || []).map(ex => {
            const word = ex.word || ex.w || '';
            const reading = ex.reading || ex.r || '';
            const meaning = ex.meaning || ex.m || '';
            return `
              <div class="example-row">
                <span class="example-word"><ruby>${this.annotateText(word, k.kanji)}<rt>${esc(reading)}</rt></ruby></span>
                <span class="example-meaning">${esc(meaning)}</span>
              </div>
            `;
          }).join('')}
        </div>

        <div style="margin-bottom:1.15rem;">
          ${this.renderMoreButtonHtml(k.kanji, k.examples)}
        </div>

        <div style="display:flex; gap:0.5rem; flex-wrap:wrap;">
          ${isSameLevel ? `
            <button class="btn btn-sm" onclick="app.toggleBookmark(${k.id}); kanjiXref.openKanjiCardModal(kanjiXref.activeModalKanji); app.renderBrowseGrid();" style="flex:1;">
              ${isBm ? '★ Đã đánh dấu' : '🔖 Đánh dấu'}
            </button>
            <button class="btn btn-sm btn-primary" onclick="kanjiXref.clearTrail(); app.closeKanjiModal(); app.startSession('flashcard', 'chapter', ${k.chapter}, false);" style="flex:1;">
              Học chương ${k.chapter} →
            </button>
          ` : `
            <button class="btn btn-sm btn-primary" onclick="kanjiXref.clearTrail(); app.closeKanjiModal(); app.switchLevel('${esc(lvl)}'); setTimeout(() => app.startSession('flashcard', 'chapter', ${k.chapter}, false), 250);" style="flex:1;">
              Chuyển sang ${esc(lvl)} &amp; Học chương ${k.chapter} →
            </button>
          `}
        </div>
      `;

      const modalCard = document.querySelector('#kanji-modal .modal-card');
      if (modalCard) modalCard.scrollTop = 0;
      document.getElementById('kanji-modal').classList.add('active');
      app.syncModalScrollLock();
    }
  }

  global.kanjiXref = new KanjiXrefVocab();
})(window);
