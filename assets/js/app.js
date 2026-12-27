// ==================== STATE ====================
const STORAGE_KEY = 'kanaku_learned_v1';
const state = {
  script: 'hira',          // 'hira' | 'kata'
  tab: 'chart',            // 'chart' | 'write' | 'quiz'
  chartGroup: 'basic',     // 'basic' | 'dakuten'
  writeGroup: 'basic',     // 'basic' | 'dakuten'
  writeIndex: 0,
  showGuide: true,
  showStrokeOrder: true,
  strokeStep: -1,          // -1 = show all strokes, 0..n-1 = focus on single step
  isAnimatingStrokes: false,
  brushSize: 14,
  strokes: [],             // array of stroke arrays: [{x, y}] normalized 0..1
  currentStroke: null,
  isDrawing: false,
  modalCharObj: null,
  quizScope: 'basic',      // 'basic' | 'all' | 'custom'
  quizCustom: [],
  quizCustomOpen: false,
  quizCurrent: null,
  quizOptions: [],
  quizAnswered: false,
  quizScore: 0,
  quizTotal: 0,
  quizStreak: 0,
  headerCollapsed: false,
  learned: { hira: [], kata: [] }
};

try {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    const parsed = JSON.parse(saved);
    if (parsed && Array.isArray(parsed.hira) && Array.isArray(parsed.kata)) {
      state.learned = parsed;
    }
  }
} catch (e) {}

function saveLearned() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.learned));
  } catch (e) {}
}

function getAccentClass(prefix) {
  return state.script === 'hira' ? `${prefix}-hira` : `${prefix}-kata`;
}

function getChar(item) {
  return state.script === 'hira' ? item.hira : item.kata;
}

function isLearned(ch) {
  return state.learned[state.script].includes(ch);
}

function toggleLearned(ch) {
  const arr = state.learned[state.script];
  const idx = arr.indexOf(ch);
  if (idx >= 0) {
    arr.splice(idx, 1);
  } else {
    arr.push(ch);
  }
  saveLearned();
  updateProgress();
}

function getActiveWriteList() {
  return state.writeGroup === 'basic' ? BASIC_LIST : DAKUTEN_LIST;
}

// ==================== AUDIO ====================
let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2200);
}

function speakKana(text) {
  if (!('speechSynthesis' in window)) {
    showToast('Audio tidak didukung di browser ini.');
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'ja-JP';
    utter.rate = 0.85;
    window.speechSynthesis.speak(utter);
  } catch (e) {
    showToast('Tidak dapat memutar suara.');
  }
}

// ==================== UI SYNC ====================
function updateThemeAndHeader() {
  const isHira = state.script === 'hira';
  const badge = document.getElementById('brandBadge');
  badge.textContent = isHira ? 'あ' : 'ア';
  badge.className = `w-9 h-9 rounded-xl flex items-center justify-center font-jp font-bold text-lg text-white shadow-sm ${isHira ? 'bg-hira' : 'bg-kata'}`;
  const badgeMini = document.getElementById('brandBadgeMini');
  if (badgeMini) {
    badgeMini.textContent = isHira ? 'あ' : 'ア';
    badgeMini.className = `w-7 h-7 rounded-lg flex items-center justify-center font-jp font-bold text-sm text-white shadow-sm flex-shrink-0 ${isHira ? 'bg-hira' : 'bg-kata'}`;
  }

  const btnHira = document.getElementById('btnScriptHira');
  const btnKata = document.getElementById('btnScriptKata');
  btnHira.className = `px-3.5 py-1.5 rounded-lg text-sm font-semibold transition-all ${isHira ? 'bg-hira text-white shadow-sm' : 'text-muted hover:text-sumi'}`;
  btnKata.className = `px-3.5 py-1.5 rounded-lg text-sm font-semibold transition-all ${!isHira ? 'bg-kata text-white shadow-sm' : 'text-muted hover:text-sumi'}`;

  document.querySelectorAll('.tab-btn').forEach(btn => {
    const active = btn.dataset.tab === state.tab;
    btn.className = `tab-btn px-3.5 py-1.5 rounded-lg text-sm font-medium flex items-center gap-1.5 ${
      active
        ? (isHira ? 'bg-hira-soft text-hira' : 'bg-kata-soft text-kata')
        : 'text-muted hover:text-sumi hover:bg-washi'
    }`;
  });

  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) themeMeta.setAttribute('content', isHira ? '#C83E37' : '#2A5C8A');

  const collapsed = !!state.headerCollapsed;
  const headerContent = document.getElementById('headerContent');
  const collapsedBar = document.getElementById('headerCollapsedBar');
  if (headerContent) headerContent.classList.toggle('hidden', collapsed);
  if (collapsedBar) collapsedBar.classList.toggle('hidden', !collapsed);

  const btnToggle = document.getElementById('btnToggleNavbar');
  const btnShow = document.getElementById('btnShowNavbar');
  if (btnToggle) {
    btnToggle.setAttribute('aria-expanded', String(!collapsed));
    btnToggle.title = 'Sembunyikan navbar';
  }
  if (btnShow) {
    btnShow.setAttribute('aria-expanded', String(!collapsed));
    btnShow.title = 'Tampilkan navbar';
  }

  document.getElementById('viewChart').classList.toggle('hidden', state.tab !== 'chart');
  document.getElementById('viewWrite').classList.toggle('hidden', state.tab !== 'write');
  document.getElementById('viewQuiz').classList.toggle('hidden', state.tab !== 'quiz');

  updateProgress();
}

function updateProgress() {
  const learnedCount = state.learned[state.script].filter(ch =>
    BASIC_LIST.some(i => getChar(i) === ch)
  ).length;
  const pct = Math.round((learnedCount / BASIC_LIST.length) * 100);
  document.getElementById('progressBar').style.width = `${pct}%`;
  document.getElementById('progressText').textContent = `${learnedCount}/${BASIC_LIST.length}`;
}

// ==================== CHART VIEW ====================
function renderChart() {
  const isHira = state.script === 'hira';
  const isBasic = state.chartGroup === 'basic';
  const rows = isBasic ? BASIC_ROWS : DAKUTEN_ROWS;

  document.getElementById('chartTitle').textContent =
    `Tabel ${isHira ? 'Hiragana' : 'Katakana'} ${isBasic ? 'Dasar' : 'Dakuten & Handakuten'}`;

  const btnBasic = document.getElementById('btnGroupBasic');
  const btnDakuten = document.getElementById('btnGroupDakuten');
  btnBasic.className = `px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
    isBasic ? (isHira ? 'bg-hira text-white' : 'bg-kata text-white') : 'text-muted hover:text-sumi'
  }`;
  btnDakuten.className = `px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
    !isBasic ? (isHira ? 'bg-hira text-white' : 'bg-kata text-white') : 'text-muted hover:text-sumi'
  }`;

  const container = document.getElementById('kanaGridContainer');
  container.innerHTML = '';

  // Column headers
  const headerRow = document.createElement('div');
  headerRow.className = 'grid grid-cols-6 gap-2 text-center text-[11px] font-semibold uppercase tracking-wider text-muted px-0.5';
  ['', 'a', 'i', 'u', 'e', 'o'].forEach(col => {
    const d = document.createElement('div');
    d.textContent = col;
    headerRow.appendChild(d);
  });
  container.appendChild(headerRow);

  rows.forEach(row => {
    const rowEl = document.createElement('div');
    rowEl.className = 'grid grid-cols-6 gap-2 items-stretch';

    const labelEl = document.createElement('div');
    labelEl.className = 'flex items-center justify-center text-xs font-semibold text-muted bg-washi/80 rounded-xl border border-line/70 px-1 text-center';
    labelEl.textContent = row.label;
    rowEl.appendChild(labelEl);

    row.items.forEach(raw => {
      if (!raw) {
        const empty = document.createElement('div');
        empty.className = 'rounded-xl';
        rowEl.appendChild(empty);
        return;
      }
      const item = {
        hira: raw[0], kata: raw[1], romaji: raw[2],
        exHira: raw[3], exHiraRomaji: raw[4], exHiraIndo: raw[5],
        exKata: raw[6], exKataRomaji: raw[7], exKataIndo: raw[8],
        tip: raw[9]
      };
      const ch = getChar(item);
      const learned = isLearned(ch);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `kana-card relative flex flex-col items-center justify-center py-3 sm:py-4 rounded-xl border bg-surface ${
        learned
          ? 'border-matcha/50 bg-matcha-soft/40'
          : 'border-line hover:border-sumi/30'
      }`;
      btn.innerHTML = `
        ${learned ? '<span class="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-matcha" title="Sudah hafal"></span>' : ''}
        <span class="font-jp text-2xl sm:text-3xl font-bold leading-none ${isHira ? 'text-hira' : 'text-kata'}">${ch}</span>
        <span class="text-xs font-medium text-muted mt-1.5">${item.romaji}</span>
      `;
      btn.addEventListener('click', () => openModal(item));
      rowEl.appendChild(btn);
    });

    container.appendChild(rowEl);
  });
}

// ==================== MODAL ====================
function openModal(item) {
  state.modalCharObj = item;
  const isHira = state.script === 'hira';
  const ch = getChar(item);
  const modalCharEl = document.getElementById('modalChar');
  modalCharEl.textContent = ch;
  modalCharEl.className = `font-jp text-7xl font-bold leading-none mb-2 ${isHira ? 'text-hira' : 'text-kata'}`;
  document.getElementById('modalRomaji').textContent = item.romaji;

  document.getElementById('modalExWord').textContent = isHira ? item.exHira : item.exKata;
  document.getElementById('modalExRomaji').textContent = isHira ? item.exHiraRomaji : item.exKataRomaji;
  document.getElementById('modalExMeaning').textContent = isHira ? item.exHiraIndo : item.exKataIndo;
  document.getElementById('modalNoteText').textContent = item.tip;

  const btnPractice = document.getElementById('btnModalPractice');
  btnPractice.className = `flex-1 px-3 py-2.5 rounded-xl text-xs font-semibold text-white hover:opacity-90 ${isHira ? 'bg-hira' : 'bg-kata'}`;

  updateModalLearnedBtn();
  document.getElementById('charModal').classList.remove('hidden');
  speakKana(ch);
}

function updateModalLearnedBtn() {
  if (!state.modalCharObj) return;
  const ch = getChar(state.modalCharObj);
  const learned = isLearned(ch);
  const btn = document.getElementById('btnModalLearned');
  if (learned) {
    btn.textContent = '✓ Sudah Hafal';
    btn.className = 'flex-1 px-3 py-2.5 rounded-xl text-xs font-semibold border border-matcha bg-matcha-soft text-matcha transition-all';
  } else {
    btn.textContent = 'Tandai Hafal';
    btn.className = 'flex-1 px-3 py-2.5 rounded-xl text-xs font-semibold border border-line bg-surface text-sumi hover:bg-washi transition-all';
  }
}

function closeModal() {
  document.getElementById('charModal').classList.add('hidden');
}

// ==================== WRITING CANVAS ====================
const canvas = document.getElementById('drawCanvas');
const ctx = canvas.getContext('2d');

function resizeCanvas() {
  const wrapper = document.getElementById('canvasWrapper');
  const rect = wrapper.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  renderCanvas();
}

function renderCanvas() {
  const wrapper = document.getElementById('canvasWrapper');
  const size = wrapper.getBoundingClientRect().width;
  if (size <= 0) return;

  ctx.clearRect(0, 0, size, size);

  // Grid lines (genkou youshi style)
  ctx.save();
  ctx.strokeStyle = '#E5E0D8';
  ctx.lineWidth = 1;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(size / 2, 0);
  ctx.lineTo(size / 2, size);
  ctx.moveTo(0, size / 2);
  ctx.lineTo(size, size / 2);
  ctx.stroke();

  ctx.strokeStyle = '#F0ECE4';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(size, size);
  ctx.moveTo(size, 0);
  ctx.lineTo(0, size);
  ctx.stroke();
  ctx.restore();

  // Guide character watermark (shown only when KanjiVG stroke overlay is off or unavailable, preventing double-layer mismatch)
  const list = getActiveWriteList();
  const currentItem = list[state.writeIndex] || list[0];
  const ch = getChar(currentItem);
  const hasSvgStrokes = state.showStrokeOrder && strokeDataCache.has(ch) && strokeDataCache.get(ch)?.strokeGroups?.length > 0;
  if (state.showGuide && !hasSvgStrokes) {
    ctx.save();
    ctx.font = `700 ${Math.round(size * 0.68)}px "Hiragino Kaku Gothic ProN", "Yu Gothic", "Meiryo", "Noto Sans JP", sans-serif`;
    ctx.fillStyle = state.script === 'hira' ? 'rgba(200, 62, 55, 0.15)' : 'rgba(42, 92, 138, 0.15)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ch, size / 2, size / 2 + size * 0.04);
    ctx.restore();
  }

  // Draw strokes
  ctx.save();
  ctx.strokeStyle = '#1F2937';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = state.brushSize * (size / 380);

  const allStrokes = state.currentStroke ? state.strokes.concat([state.currentStroke]) : state.strokes;
  allStrokes.forEach(stroke => {
    if (stroke.length === 0) return;
    ctx.beginPath();
    if (stroke.length === 1) {
      const p = stroke[0];
      ctx.fillStyle = '#1F2937';
      ctx.arc(p.x * size, p.y * size, ctx.lineWidth / 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.moveTo(stroke[0].x * size, stroke[0].y * size);
      for (let i = 1; i < stroke.length; i++) {
        ctx.lineTo(stroke[i].x * size, stroke[i].y * size);
      }
      ctx.stroke();
    }
  });
  ctx.restore();

  const strokeData = (typeof strokeDataCache !== 'undefined' && strokeDataCache.get(ch)) ? strokeDataCache.get(ch) : null;
  const totalStrokes = strokeData && Array.isArray(strokeData.strokeGroups) ? strokeData.strokeGroups.length : 0;
  const totalLabel = totalStrokes > 0 ? String(totalStrokes) : '…';
  document.getElementById('strokeBadge').textContent = `Goresan: ${state.strokes.length}/${totalLabel}`;
  document.getElementById('btnUndo').disabled = state.strokes.length === 0;
}

function getPointerPos(e) {
  const rect = canvas.getBoundingClientRect();
  const clientX = e.clientX;
  const clientY = e.clientY;
  return {
    x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
    y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height))
  };
}

canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  canvas.setPointerCapture(e.pointerId);
  state.isDrawing = true;
  state.currentStroke = [getPointerPos(e)];
  renderCanvas();
});

canvas.addEventListener('pointermove', (e) => {
  if (!state.isDrawing || !state.currentStroke) return;
  e.preventDefault();
  state.currentStroke.push(getPointerPos(e));
  renderCanvas();
});

function finishStroke() {
  if (!state.isDrawing) return;
  state.isDrawing = false;
  if (state.currentStroke && state.currentStroke.length > 0) {
    state.strokes.push(state.currentStroke);
  }
  state.currentStroke = null;
  renderCanvas();
}

canvas.addEventListener('pointerup', finishStroke);
canvas.addEventListener('pointercancel', finishStroke);

function renderWriteView() {
  const isHira = state.script === 'hira';
  const list = getActiveWriteList();
  if (state.writeIndex >= list.length) state.writeIndex = 0;
  const item = list[state.writeIndex];
  const ch = getChar(item);

  const targetEl = document.getElementById('writeTargetChar');
  targetEl.textContent = ch;
  targetEl.className = `font-jp text-4xl font-bold leading-none ${isHira ? 'text-hira' : 'text-kata'}`;
  document.getElementById('writeTargetRomaji').textContent = item.romaji;
  document.getElementById('writeExampleText').textContent =
    isHira
      ? `Contoh: ${item.exHira} (${item.exHiraRomaji}) · ${item.exHiraIndo}`
      : `Contoh: ${item.exKata} (${item.exKataRomaji}) · ${item.exKataIndo}`;

  const guideLabel = document.getElementById('guideBtnLabel');
  if (guideLabel) guideLabel.textContent = 'Panduan';
  const guideBtn = document.getElementById('btnToggleGuide');
  if (guideBtn) {
    guideBtn.className = `px-3 py-2 rounded-xl text-xs sm:text-sm font-medium border flex items-center gap-1.5 transition-colors ${
      state.showGuide ? 'bg-hira text-white border-hira hover:opacity-90' : 'border-line bg-surface hover:bg-washi text-sumi'
    }`;
  }
  const strokeOrderBtn = document.getElementById('btnToggleStrokeOrder');
  if (strokeOrderBtn) {
    strokeOrderBtn.className = `px-3 py-2 rounded-xl text-xs sm:text-sm font-medium border flex items-center gap-1.5 transition-colors ${
      state.showStrokeOrder ? 'bg-hira text-white border-hira hover:opacity-90' : 'border-line bg-surface hover:bg-washi text-sumi'
    }`;
    strokeOrderBtn.innerHTML = '<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M5.25 8.25h13.5m-13.5 7.5h13.5m-10.5-10.5v13.5m7.5-13.5v13.5"/></svg><span class="hidden sm:inline">Urutan</span>';
  }

  const btnNext = document.getElementById('btnNextChar');
  btnNext.className = `px-3 py-1.5 rounded-xl text-xs font-semibold text-white hover:opacity-90 ${isHira ? 'bg-hira' : 'bg-kata'}`;

  const btnPlayAnim = document.getElementById('btnPlayStrokeAnim');
  if (btnPlayAnim) {
    btnPlayAnim.className = `px-3 py-1.5 rounded-lg text-xs font-semibold text-white hover:opacity-90 flex items-center gap-1.5 disabled:opacity-40 ${isHira ? 'bg-hira' : 'bg-kata'}`;
  }
  const panelIcon = document.getElementById('strokePanelIcon');
  if (panelIcon) {
    panelIcon.setAttribute('class', `w-4 h-4 ${isHira ? 'text-hira' : 'text-kata'}`);
  }

  // Learned toggle button
  const learned = isLearned(ch);
  const btnLearned = document.getElementById('btnToggleLearnedWrite');
  btnLearned.className = learned
    ? 'px-3 py-1.5 rounded-xl text-xs font-semibold border border-matcha bg-matcha-soft text-matcha transition-all flex items-center gap-1.5'
    : 'px-3 py-1.5 rounded-xl text-xs font-semibold border border-line bg-surface text-sumi hover:bg-washi transition-all flex items-center gap-1.5';
  btnLearned.querySelector('span').textContent = learned ? 'Sudah Hafal' : 'Tandai Hafal';

  // Brush buttons
  document.querySelectorAll('.brush-btn').forEach(btn => {
    const active = Number(btn.dataset.brush) === state.brushSize;
    btn.className = `brush-btn px-2.5 py-1 rounded-lg border text-xs font-medium transition-all ${
      active ? 'bg-sumi text-white border-sumi' : 'bg-surface text-muted border-line hover:text-sumi'
    }`;
  });

  // Group selector
  document.getElementById('writeGroupSelect').value = state.writeGroup;

  // Picker grid
  const picker = document.getElementById('writeCharPicker');
  picker.innerHTML = '';
  list.forEach((pItem, idx) => {
    const pCh = getChar(pItem);
    const active = idx === state.writeIndex;
    const pLearned = isLearned(pCh);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `relative flex flex-col items-center justify-center py-2 rounded-xl border text-center transition-all ${
      active
        ? (isHira ? 'border-hira bg-hira-soft text-hira' : 'border-kata bg-kata-soft text-kata')
        : (pLearned ? 'border-matcha/40 bg-matcha-soft/40 text-sumi' : 'border-line bg-washi/60 hover:bg-washi text-sumi')
    }`;
    b.innerHTML = `
      ${pLearned ? '<span class="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-matcha"></span>' : ''}
      <span class="font-jp text-lg font-bold leading-none">${pCh}</span>
      <span class="text-[10px] text-muted mt-0.5">${pItem.romaji}</span>
    `;
    b.addEventListener('click', () => {
      state.writeIndex = idx;
      state.strokes = [];
      state.strokeStep = -1;
      renderWriteView();
    });
    picker.appendChild(b);
  });

  resizeCanvas();
  loadAndRenderCurrentStrokeOrder();
}

// ==================== QUIZ VIEW ====================
function getQuizPool() {
  if (state.quizScope === 'all') return ALL_LIST;
  if (state.quizScope === 'custom') {
    const selected = new Set(state.quizCustom);
    return ALL_LIST.filter(item => selected.has(getChar(item)));
  }
  return BASIC_LIST;
}

function renderQuizCustomPicker() {
  const panel = document.getElementById('quizCustomPanel');
  const picker = document.getElementById('quizCustomPicker');
  const countEl = document.getElementById('quizCustomCount');
  const summary = document.getElementById('quizCustomSummary');
  const summaryCount = document.getElementById('quizCustomSummaryCount');
  const closeBtn = document.getElementById('btnQuizCustomClose');
  if (!panel || !picker) return;

  const isHira = state.script === 'hira';
  const isCustom = state.quizScope === 'custom';
  const showPanel = isCustom && state.quizCustomOpen;
  panel.classList.toggle('hidden', !showPanel);
  if (summary) summary.classList.toggle('hidden', !(isCustom && !showPanel));
  if (!isCustom) return;

  // Keep only chars that exist in current script
  const valid = new Set(ALL_LIST.map(getChar));
  state.quizCustom = state.quizCustom.filter(ch => valid.has(ch));

  picker.innerHTML = '';
  ALL_LIST.forEach(item => {
    const ch = getChar(item);
    const active = state.quizCustom.includes(ch);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `px-1.5 py-2 rounded-lg border text-sm font-jp font-semibold transition-colors ${
      active
        ? (isHira ? 'bg-hira-soft border-hira/40 text-hira' : 'bg-kata-soft border-kata/40 text-kata')
        : 'bg-surface border-line text-sumi hover:bg-line/30'
    }`;
    btn.textContent = ch;
    btn.title = `${ch} (${item.romaji})`;
    btn.addEventListener('click', () => {
      const idx = state.quizCustom.indexOf(ch);
      if (idx >= 0) state.quizCustom.splice(idx, 1);
      else state.quizCustom.push(ch);
      state.quizCurrent = null;
      renderQuiz();
    });
    picker.appendChild(btn);
  });

  if (countEl) countEl.textContent = `${state.quizCustom.length} huruf dipilih`;
  if (summaryCount) summaryCount.textContent = String(state.quizCustom.length);
  if (closeBtn) closeBtn.disabled = state.quizCustom.length < 4;
}

function nextQuizQuestion() {
  const pool = getQuizPool();
  if (pool.length === 0) {
    state.quizCurrent = null;
    state.quizOptions = [];
    state.quizAnswered = false;
    renderQuiz();
    return;
  }
  const target = pool[Math.floor(Math.random() * pool.length)];
  const usedRomaji = new Set([target.romaji]);
  const options = [target];

  // Prefer distractors from the custom selection when it has enough unique romaji
  const customPool = getQuizPool();
  const distractorPool = (state.quizScope === 'custom' && new Set(customPool.map(i => i.romaji)).size >= 4)
    ? customPool
    : ALL_LIST;
  let guard = 0;
  while (options.length < 4 && guard < 300) {
    guard++;
    const cand = distractorPool[Math.floor(Math.random() * distractorPool.length)];
    if (!usedRomaji.has(cand.romaji)) {
      usedRomaji.add(cand.romaji);
      options.push(cand);
    }
  }
  // Fallback: fill from all chars if still short
  guard = 0;
  while (options.length < 4 && guard < 50) {
    guard++;
    options.push(ALL_LIST[Math.floor(Math.random() * ALL_LIST.length)]);
  }

  // Shuffle
  for (let i = options.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [options[i], options[j]] = [options[j], options[i]];
  }

  state.quizCurrent = target;
  state.quizOptions = options;
  state.quizAnswered = false;
  renderQuiz();
}

function renderQuiz() {
  const isHira = state.script === 'hira';
  const scope = state.quizScope;
  const scopeBtnClass = (active) => `px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
    active ? (isHira ? 'bg-hira text-white' : 'bg-kata text-white') : 'text-muted hover:text-sumi'
  }`;

  document.getElementById('btnQuizScopeBasic').className = scopeBtnClass(scope === 'basic');
  document.getElementById('btnQuizScopeAll').className = scopeBtnClass(scope === 'all');
  const customBtn = document.getElementById('btnQuizScopeCustom');
  if (customBtn) customBtn.className = scopeBtnClass(scope === 'custom');

  renderQuizCustomPicker();

  document.getElementById('quizScore').textContent = `${state.quizScore}/${state.quizTotal}`;
  document.getElementById('quizStreak').textContent = `${state.quizStreak}`;

  if (scope === 'custom' && getQuizPool().length === 0) {
    const charEl = document.getElementById('quizChar');
    charEl.textContent = '？';
    charEl.className = `font-jp text-7xl sm:text-8xl font-bold leading-none select-none ${isHira ? 'text-hira' : 'text-kata'}`;
    const optionsEl = document.getElementById('quizOptions');
    optionsEl.innerHTML = '<div class="col-span-2 text-sm text-muted text-center py-4 border border-dashed border-line rounded-xl bg-washi/60">Pilih minimal 1 huruf dulu untuk mulai kuis custom.</div>';
    document.getElementById('quizFeedback').classList.add('hidden');
    return;
  }

  if (!state.quizCurrent) {
    nextQuizQuestion();
    return;
  }

  const charEl = document.getElementById('quizChar');
  charEl.textContent = getChar(state.quizCurrent);
  charEl.className = `font-jp text-7xl sm:text-8xl font-bold leading-none select-none ${isHira ? 'text-hira' : 'text-kata'}`;

  const optionsEl = document.getElementById('quizOptions');
  optionsEl.innerHTML = '';
  state.quizOptions.forEach((opt, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'quiz-opt-btn relative py-4 px-4 rounded-xl border-2 border-line bg-surface hover:border-sumi/40 text-lg font-bold text-sumi transition-all disabled:cursor-default';
    btn.innerHTML = `<span class="absolute top-1.5 left-2.5 text-[10px] font-medium text-muted">${idx + 1}</span>${opt.romaji}`;
    btn.dataset.romaji = opt.romaji;
    btn.addEventListener('click', () => handleQuizAnswer(opt.romaji));
    optionsEl.appendChild(btn);
  });

  document.getElementById('quizFeedback').classList.add('hidden');
}

function handleQuizAnswer(chosenRomaji) {
  if (state.quizAnswered || !state.quizCurrent) return;
  state.quizAnswered = true;
  state.quizTotal++;

  const correctRomaji = state.quizCurrent.romaji;
  const isCorrect = chosenRomaji === correctRomaji;

  if (isCorrect) {
    state.quizScore++;
    state.quizStreak++;
  } else {
    state.quizStreak = 0;
  }

  document.getElementById('quizScore').textContent = `${state.quizScore}/${state.quizTotal}`;
  document.getElementById('quizStreak').textContent = `${state.quizStreak}`;

  document.querySelectorAll('.quiz-opt-btn').forEach(btn => {
    btn.disabled = true;
    const r = btn.dataset.romaji;
    if (r === correctRomaji) {
      btn.className = 'quiz-opt-btn relative py-4 px-4 rounded-xl border-2 border-matcha bg-matcha-soft text-lg font-bold text-matcha';
    } else if (r === chosenRomaji && !isCorrect) {
      btn.className = 'quiz-opt-btn relative py-4 px-4 rounded-xl border-2 border-red-400 bg-red-50 text-lg font-bold text-red-700';
    } else {
      btn.className = 'quiz-opt-btn relative py-4 px-4 rounded-xl border-2 border-line bg-washi/60 text-lg font-bold text-muted opacity-60';
    }
  });

  const fb = document.getElementById('quizFeedback');
  const fbText = document.getElementById('quizFeedbackText');
  if (isCorrect) {
    fb.className = 'rounded-xl p-3.5 text-sm font-medium flex flex-wrap items-center justify-between gap-2 bg-matcha-soft text-matcha border border-matcha/30';
    fbText.textContent = `Benar! ${getChar(state.quizCurrent)} dibaca "${correctRomaji}".`;
  } else {
    fb.className = 'rounded-xl p-3.5 text-sm font-medium flex flex-wrap items-center justify-between gap-2 bg-red-50 text-red-800 border border-red-200';
    fbText.textContent = `Kurang tepat. ${getChar(state.quizCurrent)} dibaca "${correctRomaji}".`;
  }
  speakKana(getChar(state.quizCurrent));
}

// ==================== SWITCHERS & EVENTS ====================
function renderCurrentTab() {
  updateThemeAndHeader();
  if (state.tab === 'chart') renderChart();
  else if (state.tab === 'write') renderWriteView();
  else if (state.tab === 'quiz') renderQuiz();
}

document.getElementById('btnScriptHira').addEventListener('click', () => {
  if (state.script === 'hira') return;
  cancelStrokeAnimation();
  state.script = 'hira';
  state.strokes = [];
  state.strokeStep = -1;
  state.quizCurrent = null;
  // keep custom selection but remap to current script chars
  state.quizCustom = state.quizCustom.map(ch => {
    const m = ALL_LIST.find(i => i.hira === ch || i.kata === ch);
    return m ? m.hira : ch;
  });
  renderCurrentTab();
});

document.getElementById('btnScriptKata').addEventListener('click', () => {
  if (state.script === 'kata') return;
  cancelStrokeAnimation();
  state.script = 'kata';
  state.strokes = [];
  state.strokeStep = -1;
  state.quizCurrent = null;
  // keep custom selection but remap to current script chars
  state.quizCustom = state.quizCustom.map(ch => {
    const m = ALL_LIST.find(i => i.hira === ch || i.kata === ch);
    return m ? m.kata : ch;
  });
  renderCurrentTab();
});

document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    if (btn.dataset.tab !== 'write') cancelStrokeAnimation();
    state.tab = btn.dataset.tab;
    renderCurrentTab();
  });
});

document.getElementById('btnGroupBasic').addEventListener('click', () => {
  state.chartGroup = 'basic';
  renderChart();
});
document.getElementById('btnGroupDakuten').addEventListener('click', () => {
  state.chartGroup = 'dakuten';
  renderChart();
});

// Modal events
document.getElementById('btnCloseModal').addEventListener('click', closeModal);
document.getElementById('charModal').addEventListener('click', (e) => {
  if (e.target.id === 'charModal') closeModal();
});
document.getElementById('btnModalAudio').addEventListener('click', () => {
  if (state.modalCharObj) speakKana(getChar(state.modalCharObj));
});
document.getElementById('btnModalLearned').addEventListener('click', () => {
  if (!state.modalCharObj) return;
  toggleLearned(getChar(state.modalCharObj));
  updateModalLearnedBtn();
  renderChart();
});
document.getElementById('btnModalPractice').addEventListener('click', () => {
  if (!state.modalCharObj) return;
  const targetRomaji = state.modalCharObj.romaji;
  const targetHira = state.modalCharObj.hira;
  const basicIdx = BASIC_LIST.findIndex(i => i.hira === targetHira);
  if (basicIdx >= 0) {
    state.writeGroup = 'basic';
    state.writeIndex = basicIdx;
  } else {
    const dakIdx = DAKUTEN_LIST.findIndex(i => i.hira === targetHira);
    state.writeGroup = 'dakuten';
    state.writeIndex = Math.max(0, dakIdx);
  }
  state.strokes = [];
  state.tab = 'write';
  closeModal();
  renderCurrentTab();
});

// Write view events
document.getElementById('btnWriteAudio').addEventListener('click', () => {
  const list = getActiveWriteList();
  speakKana(getChar(list[state.writeIndex]));
});
document.getElementById('btnToggleLearnedWrite').addEventListener('click', () => {
  const list = getActiveWriteList();
  const ch = getChar(list[state.writeIndex]);
  toggleLearned(ch);
  renderWriteView();
});
document.getElementById('btnUndo').addEventListener('click', () => {
  if (state.strokes.length > 0) {
    state.strokes.pop();
    renderCanvas();
  }
});
document.getElementById('btnClear').addEventListener('click', () => {
  state.strokes = [];
  renderCanvas();
});
document.getElementById('btnToggleGuide').addEventListener('click', () => {
  state.showGuide = !state.showGuide;
  renderWriteView();
});
document.querySelectorAll('.brush-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    state.brushSize = Number(btn.dataset.brush);
    renderWriteView();
  });
});
document.getElementById('writeGroupSelect').addEventListener('change', (e) => {
  state.writeGroup = e.target.value;
  state.writeIndex = 0;
  state.strokes = [];
  state.strokeStep = -1;
  renderWriteView();
});
document.getElementById('btnPrevChar').addEventListener('click', () => {
  const list = getActiveWriteList();
  state.writeIndex = (state.writeIndex - 1 + list.length) % list.length;
  state.strokes = [];
  state.strokeStep = -1;
  renderWriteView();
});
document.getElementById('btnNextChar').addEventListener('click', () => {
  const list = getActiveWriteList();
  state.writeIndex = (state.writeIndex + 1) % list.length;
  state.strokes = [];
  state.strokeStep = -1;
  renderWriteView();
});

// Stroke order guide controls
document.getElementById('btnToggleStrokeOrder').addEventListener('click', () => {
  cancelStrokeAnimation();
  state.showStrokeOrder = !state.showStrokeOrder;
  if (state.showStrokeOrder) state.strokeStep = -1;
  const list = getActiveWriteList();
  const ch = getChar(list[state.writeIndex]);
  renderStrokeOrderOverlay(strokeDataCache.get(ch) || null, -1);
  renderCanvas();
  // refresh toggle button active styling
  const strokeOrderBtn = document.getElementById('btnToggleStrokeOrder');
  if (strokeOrderBtn) {
    strokeOrderBtn.className = `px-3 py-2 rounded-xl text-xs sm:text-sm font-medium border flex items-center gap-1.5 transition-colors ${
      state.showStrokeOrder ? 'bg-hira text-white border-hira hover:opacity-90' : 'border-line bg-surface hover:bg-washi text-sumi'
    }`;
  }
});
document.getElementById('btnPlayStrokeAnim').addEventListener('click', () => {
  state.showStrokeOrder = true;
  playStrokeAnimation();
});
document.getElementById('btnStepPrev').addEventListener('click', () => {
  cancelStrokeAnimation();
  state.showStrokeOrder = true;
  const list = getActiveWriteList();
  const ch = getChar(list[state.writeIndex]);
  const data = strokeDataCache.get(ch);
  if (!data || !data.strokeGroups.length) return;
  if (state.strokeStep <= 0) state.strokeStep = data.strokeGroups.length - 1;
  else state.strokeStep--;
  renderStrokeOrderOverlay(data, -1);
});
document.getElementById('btnStepAll').addEventListener('click', () => {
  cancelStrokeAnimation();
  state.showStrokeOrder = true;
  state.strokeStep = -1;
  const list = getActiveWriteList();
  const ch = getChar(list[state.writeIndex]);
  renderStrokeOrderOverlay(strokeDataCache.get(ch) || null, -1);
});
document.getElementById('btnStepNext').addEventListener('click', () => {
  cancelStrokeAnimation();
  state.showStrokeOrder = true;
  const list = getActiveWriteList();
  const ch = getChar(list[state.writeIndex]);
  const data = strokeDataCache.get(ch);
  if (!data || !data.strokeGroups.length) return;
  if (state.strokeStep < 0 || state.strokeStep >= data.strokeGroups.length - 1) state.strokeStep = 0;
  else state.strokeStep++;
  renderStrokeOrderOverlay(data, -1);
});

// Header toggle
document.getElementById('btnToggleNavbar').addEventListener('click', () => {
  state.headerCollapsed = true;
  updateThemeAndHeader();
});
document.getElementById('btnShowNavbar').addEventListener('click', () => {
  state.headerCollapsed = false;
  updateThemeAndHeader();
});

// Quiz events
document.getElementById('btnQuizScopeBasic').addEventListener('click', () => {
  state.quizScope = 'basic';
  nextQuizQuestion();
});
document.getElementById('btnQuizScopeAll').addEventListener('click', () => {
  state.quizScope = 'all';
  nextQuizQuestion();
});
document.getElementById('btnQuizScopeCustom').addEventListener('click', () => {
  if (state.quizScope === 'custom') {
    state.quizCustomOpen = !state.quizCustomOpen;
  } else {
    state.quizScope = 'custom';
    state.quizCustomOpen = true;
  }
  state.quizCurrent = null;
  renderQuiz();
});
document.getElementById('btnQuizCustomSelectAll').addEventListener('click', () => {
  state.quizCustom = ALL_LIST.map(getChar);
  state.quizCurrent = null;
  renderQuiz();
});
document.getElementById('btnQuizCustomClear').addEventListener('click', () => {
  state.quizCustom = [];
  state.quizCurrent = null;
  renderQuiz();
});
document.getElementById('btnQuizCustomClose').addEventListener('click', () => {
  if (state.quizCustom.length < 4) return;
  state.quizCustomOpen = false;
  state.quizCurrent = null;
  renderQuiz();
});
document.getElementById('btnQuizCustomEdit').addEventListener('click', () => {
  state.quizCustomOpen = true;
  renderQuiz();
});
document.getElementById('btnQuizAudio').addEventListener('click', () => {
  if (state.quizCurrent) speakKana(getChar(state.quizCurrent));
});
document.getElementById('btnQuizNext').addEventListener('click', nextQuizQuestion);
document.getElementById('btnQuizReset').addEventListener('click', () => {
  state.quizScore = 0;
  state.quizTotal = 0;
  state.quizStreak = 0;
  nextQuizQuestion();
});

// Keyboard shortcuts for Quiz
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeModal();
  if (state.tab !== 'quiz') return;
  if (['1', '2', '3', '4'].includes(e.key) && !state.quizAnswered) {
    const idx = Number(e.key) - 1;
    if (state.quizOptions[idx]) handleQuizAnswer(state.quizOptions[idx].romaji);
  } else if (e.key === 'Enter' && state.quizAnswered) {
    nextQuizQuestion();
  }
});

window.addEventListener('resize', () => {
  if (state.tab === 'write') resizeCanvas();
});

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  // Service workers require http(s) or localhost; skip on file://
  if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./service-worker.js').catch((err) => {
      console.warn('Service worker registration failed:', err);
    });
  });
}

// Initial render
renderCurrentTab();
registerServiceWorker();
