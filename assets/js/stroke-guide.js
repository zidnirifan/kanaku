// ==================== STROKE ORDER GUIDE (AnimCJK + fallback KanjiVG) ====================
const strokeDataCache = new Map();
let strokeAnimRaf = null;
let strokeAnimTimer = null;
let activeStrokeFetchToken = 0;

function cancelStrokeAnimation() {
  if (strokeAnimRaf) {
    cancelAnimationFrame(strokeAnimRaf);
    strokeAnimRaf = null;
  }
  if (strokeAnimTimer) {
    clearTimeout(strokeAnimTimer);
    strokeAnimTimer = null;
  }
  state.isAnimatingStrokes = false;
  const lbl = document.getElementById('btnPlayStrokeAnimLabel');
  if (lbl) lbl.textContent = 'Putar Animasi';
}

function getAnimCjkUrl(ch) {
  return `https://cdn.jsdelivr.net/gh/parsimonhi/animCJK@master/svgsJaKana/${ch.codePointAt(0)}.svg`;
}

function parseAnimCjkDoc(doc) {
  const svgRoot = doc.querySelector('svg');
  if (!svgRoot) return null;
  const vb = (svgRoot.getAttribute('viewBox') || '0 0 1024 1024').trim().split(/[\s,]+/).map(Number);
  const size = vb.length === 4 && vb[2] > 0 ? vb[2] : 1024;

  const shapePaths = Array.from(doc.querySelectorAll('path[id]'));
  const medianPaths = Array.from(doc.querySelectorAll('path[clip-path]'));
  if (shapePaths.length === 0 || medianPaths.length === 0) return null;

  const shadowMap = new Map();
  const defsChildren = [];
  shapePaths.forEach(p => {
    const id = p.getAttribute('id') || '';
    const d = p.getAttribute('d') || '';
    if (!d) return;
    const m = id.match(/d(\d+)[a-z]?$/i);
    const num = m ? parseInt(m[1], 10) : shapePaths.indexOf(p) + 1;
    if (!shadowMap.has(num)) shadowMap.set(num, []);
    shadowMap.get(num).push(p.outerHTML);
    defsChildren.push(p.outerHTML);
  });

  const clipPaths = Array.from(doc.querySelectorAll('defs > clipPath')).map(el => el.outerHTML);
  const defsHTML = defsChildren.concat(clipPaths).join('');

  const strokeMap = new Map();
  medianPaths.forEach((p, idx) => {
    const d = p.getAttribute('d') || '';
    const cp = p.getAttribute('clip-path') || '';
    if (!d) return;
    const m = cp.match(/c(\d+)[a-z]?\)?$/i);
    const num = m ? parseInt(m[1], 10) : idx + 1;
    if (!strokeMap.has(num)) strokeMap.set(num, []);
    strokeMap.get(num).push({ d, clipPath: cp });
  });

  const sortedNums = Array.from(strokeMap.keys()).sort((a, b) => a - b);
  const strokeGroups = sortedNums.map(n => strokeMap.get(n));
  const shadowsHTML = sortedNums.map(n => (shadowMap.get(n) || []).join(''));

  if (strokeGroups.length === 0) return null;
  return {
    source: 'animcjk',
    viewBoxSize: size,
    defsHTML,
    shadowsHTML,
    strokeGroups
  };
}

function getKanjiVgUrl(ch) {
  const hex = ch.codePointAt(0).toString(16).padStart(5, '0');
  return `https://cdn.jsdelivr.net/gh/KanjiVG/kanjivg@master/kanji/${hex}.svg`;
}

async function fetchStrokeData(ch) {
  if (strokeDataCache.has(ch)) return strokeDataCache.get(ch);

  // 1. Primary: AnimCJK (svgsJaKana)
  try {
    const res = await fetch(getAnimCjkUrl(ch));
    if (res.ok) {
      const text = await res.text();
      const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
      const parsed = parseAnimCjkDoc(doc);
      if (parsed) {
        strokeDataCache.set(ch, parsed);
        return parsed;
      }
    }
  } catch (e) {}

  // 2. Fallback: KanjiVG (for any dakuten/char not in strokesvg)
  try {
    const res = await fetch(getKanjiVgUrl(ch));
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const text = await res.text();
    const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
    const pathEls = Array.from(doc.querySelectorAll('g[id^="kvg:StrokePaths_"] path, path[id*="-s"]'));
    const strokeGroups = [];
    const seen = new Set();
    pathEls.forEach(p => {
      const d = p.getAttribute('d');
      const id = p.getAttribute('id') || d;
      if (d && !seen.has(id)) {
        seen.add(id);
        strokeGroups.push([{ d, clipPath: '' }]);
      }
    });
    const numEls = Array.from(doc.querySelectorAll('g[id^="kvg:StrokeNumbers_"] text'));
    const numbers = numEls.map(t => {
      const tr = t.getAttribute('transform') || '';
      const m = tr.match(/matrix\([^)]*?([\d.-]+)[\s,]+([\d.-]+)\)/);
      return m ? { x: parseFloat(m[1]), y: parseFloat(m[2]) } : null;
    });
    if (strokeGroups.length > 0) {
      const data = {
        source: 'kanjivg',
        viewBoxSize: 109,
        defsHTML: '',
        shadowsHTML: [],
        strokeGroups,
        numbers
      };
      strokeDataCache.set(ch, data);
      return data;
    }
  } catch (e) {}

  return null;
}

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, String(v)));
  return el;
}

function computeArrowPoints(pathEl, frac = 0.45) {
  try {
    const len = pathEl.getTotalLength();
    if (!len || len < 4) return null;
    const delta = Math.max(1.5, len * 0.03);
    const p1 = pathEl.getPointAtLength(Math.max(0, len * frac - delta));
    const p2 = pathEl.getPointAtLength(Math.min(len, len * frac + delta));
    const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
    const mid = pathEl.getPointAtLength(len * frac);
    return { x: mid.x, y: mid.y, angle };
  } catch (e) {
    return null;
  }
}

function getAccentHex() {
  return state.script === 'hira' ? '#C83E37' : '#2A5C8A';
}

function getAccentSoftRgba(alpha) {
  return state.script === 'hira' ? `rgba(200, 62, 55, ${alpha})` : `rgba(42, 92, 138, ${alpha})`;
}

function updateStrokeHintSource(data) {
  const hint = document.getElementById('strokeHintText');
  if (!hint) return;
  if (!data) {
    hint.innerHTML = 'Ikuti bayangan huruf di atas garis bantu kotak. Koneksi internet diperlukan untuk panduan urutan goresan.';
  } else if (data.source === 'animcjk') {
    hint.innerHTML = 'Ikuti nomor urut <strong>1, 2, 3…</strong> atau putar animasi untuk melihat urutan menulis (data <strong>AnimCJK</strong>).';
  } else {
    hint.innerHTML = 'Ikuti nomor urut <strong>1, 2, 3…</strong> atau putar animasi untuk melihat urutan menulis (fallback KanjiVG).';
  }
}

function renderStrokeOrderOverlay(data, animateStepIndex = -1) {
  const overlay = document.getElementById('strokeOrderOverlay');
  if (!overlay) return;
  overlay.innerHTML = '';

  const stepInfo = document.getElementById('strokeStepInfo');
  const btnPlay = document.getElementById('btnPlayStrokeAnim');
  const btnPrev = document.getElementById('btnStepPrev');
  const btnAll = document.getElementById('btnStepAll');
  const btnNext = document.getElementById('btnStepNext');
  const btnToggle = document.getElementById('btnToggleStrokeOrder');
  const statusEl = document.getElementById('strokeOrderStatus');

  if (btnToggle) btnToggle.textContent = `Urutan: ${state.showStrokeOrder ? 'Nyala' : 'Mati'}`;
  updateStrokeHintSource(data);

  if (!data || !data.strokeGroups || data.strokeGroups.length === 0) {
    if (stepInfo) stepInfo.textContent = '(Offline / tidak tersedia)';
    if (btnPlay) btnPlay.disabled = true;
    if (btnPrev) btnPrev.disabled = true;
    if (btnAll) btnAll.disabled = true;
    if (btnNext) btnNext.disabled = true;
    if (statusEl) statusEl.classList.add('hidden');
    return;
  }

  const vb = data.viewBoxSize || 1024;
  const scale = vb / 109; // Scale markers relative to KanjiVG 109x109 baseline
  overlay.setAttribute('viewBox', `0 0 ${vb} ${vb}`);

  const total = data.strokeGroups.length;
  if (btnPlay) btnPlay.disabled = false;
  if (btnPrev) btnPrev.disabled = false;
  if (btnAll) btnAll.disabled = false;
  if (btnNext) btnNext.disabled = false;

  if (!state.showStrokeOrder && animateStepIndex === -1) {
    if (stepInfo) stepInfo.textContent = `(${total} goresan · disembunyikan)`;
    if (statusEl) statusEl.classList.add('hidden');
    return;
  }

  const focusIdx = animateStepIndex >= 0 ? animateStepIndex : state.strokeStep;
  if (stepInfo) {
    stepInfo.textContent = focusIdx >= 0
      ? `(Goresan ${focusIdx + 1} dari ${total})`
      : `(${total} goresan)`;
  }
  if (statusEl) statusEl.classList.add('hidden');

  const accent = getAccentHex();

  // Add defs if present (for strokesvg clip paths)
  if (data.defsHTML) {
    const defs = svgEl('defs');
    defs.innerHTML = data.defsHTML;
    overlay.appendChild(defs);
  }

  // Layer 1: shadows (Klee One exact glyph shapes) for strokesvg
  if (data.source === 'animcjk' && data.shadowsHTML.length > 0) {
    const shadowG = svgEl('g');
    data.shadowsHTML.forEach((html, idx) => {
      const isPast = focusIdx >= 0 && idx < focusIdx;
      const isActive = focusIdx === idx;
      const isAll = focusIdx === -1;
      const wrap = svgEl('g', {
        fill: isActive
          ? accent
          : isPast
            ? getAccentSoftRgba(0.36)
            : isAll
              ? getAccentSoftRgba(0.28)
              : 'rgba(107, 114, 128, 0.14)'
      });
      wrap.innerHTML = html.replace(/\sid="[^"]*"/g, '');
      shadowG.appendChild(wrap);
    });
    overlay.appendChild(shadowG);
  }

  // Layer 2: guide centerline paths (for KanjiVG directly visible; for strokesvg used to compute arrows & badges cleanly)
  const baseGroup = svgEl('g', { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  const markerGroup = svgEl('g');

  data.strokeGroups.forEach((group, idx) => {
    const isPast = focusIdx >= 0 && idx < focusIdx;
    const isActive = focusIdx === idx;
    const isAll = focusIdx === -1;

    group.forEach((seg, segIdx) => {
      const isVisibleLine = data.source === 'kanjivg';
      const pathEl = svgEl('path', {
        d: seg.d,
        stroke: isVisibleLine
          ? (isActive
            ? accent
            : isPast
              ? getAccentSoftRgba(0.38)
              : isAll
                ? getAccentSoftRgba(0.34)
                : 'rgba(107, 114, 128, 0.16)')
          : 'transparent',
        'stroke-width': isVisibleLine ? (isActive ? '4.8' : '4') : String(128),
        'data-stroke-idx': idx,
        'data-seg-idx': segIdx
      });
      baseGroup.appendChild(pathEl);
    });
  });

  overlay.appendChild(baseGroup);
  overlay.appendChild(markerGroup);

  // Compute direction arrows & numbered badges for visible strokes
  data.strokeGroups.forEach((group, idx) => {
    const isActive = focusIdx === idx;
    const isAll = focusIdx === -1;
    if (!isAll && !isActive) return;

    const segNodes = Array.from(baseGroup.querySelectorAll(`path[data-stroke-idx="${idx}"]`));
    if (segNodes.length === 0) return;
    const firstPath = segNodes[0];

    let firstLen = 0;
    let startPt = null;
    try {
      firstLen = firstPath.getTotalLength();
      startPt = firstPath.getPointAtLength(0);
    } catch (e) {}

    // Badge position: offset slightly perpendicular or use KanjiVG coordinates
    let numCoord = null;
    if (data.source === 'kanjivg' && data.numbers && data.numbers[idx]) {
      numCoord = { x: data.numbers[idx].x, y: data.numbers[idx].y - 3 };
    } else if (startPt) {
      // Push slightly inward-safe along the start point (offset slightly up-left so it doesn't sit dead-center on the tip)
      numCoord = { x: startPt.x - 1 * scale, y: startPt.y - 1 * scale };
      try {
        // For strokesvg, start linecap starts 64px before visible edge, so nudge slightly forward into the visible tip
        const nudge = Math.min(firstLen * 0.14, 7 * scale);
        const ptN = firstPath.getPointAtLength(nudge);
        numCoord = { x: ptN.x, y: ptN.y };
      } catch (e) {}
    }

    if (isActive && numCoord) {
      const pulse = svgEl('circle', {
        cx: numCoord.x.toFixed(1),
        cy: numCoord.y.toFixed(1),
        r: String(5.8 * scale),
        fill: accent,
        opacity: '0.32',
        class: 'stroke-start-pulse'
      });
      markerGroup.appendChild(pulse);
    }

    if (numCoord) {
      const pad = 7 * scale;
      const bx = Math.max(pad, Math.min(vb - pad, numCoord.x));
      const by = Math.max(pad, Math.min(vb - pad, numCoord.y));
      const badgeR = (isActive ? 5.6 : 4.6) * scale;
      const badge = svgEl('circle', {
        cx: bx.toFixed(1),
        cy: by.toFixed(1),
        r: String(badgeR),
        fill: isActive ? accent : '#FFFFFF',
        stroke: accent,
        'stroke-width': String((isActive ? 1.2 : 1) * scale)
      });
      const label = svgEl('text', {
        x: bx.toFixed(1),
        y: (by + 0.35 * scale).toFixed(1),
        'text-anchor': 'middle',
        'dominant-baseline': 'central',
        fill: isActive ? '#FFFFFF' : accent,
        'font-size': String((isActive ? 6.4 : 5.6) * scale),
        'font-weight': '700',
        'font-family': 'Inter, sans-serif'
      });
      label.textContent = String(idx + 1);
      markerGroup.appendChild(badge);
      markerGroup.appendChild(label);
    }
  });
}

async function loadAndRenderCurrentStrokeOrder() {
  cancelStrokeAnimation();
  const token = ++activeStrokeFetchToken;
  const list = getActiveWriteList();
  const item = list[state.writeIndex] || list[0];
  const ch = getChar(item);

  const stepInfo = document.getElementById('strokeStepInfo');
  if (stepInfo && !strokeDataCache.has(ch)) {
    stepInfo.textContent = '(Memuat...)';
  }

  const data = await fetchStrokeData(ch);
  if (token !== activeStrokeFetchToken) return;
  renderStrokeOrderOverlay(data, -1);
  renderCanvas();
}

async function playStrokeAnimation() {
  const list = getActiveWriteList();
  const item = list[state.writeIndex] || list[0];
  const ch = getChar(item);
  const data = await fetchStrokeData(ch);
  if (!data || !data.strokeGroups || data.strokeGroups.length === 0) {
    showToast('Urutan goresan belum tersedia untuk huruf ini.');
    return;
  }

  cancelStrokeAnimation();
  state.isAnimatingStrokes = true;
  const btnLbl = document.getElementById('btnPlayStrokeAnimLabel');
  if (btnLbl) btnLbl.textContent = 'Mengulang...';

  const overlay = document.getElementById('strokeOrderOverlay');
  const vb = data.viewBoxSize || 1024;
  const scale = vb / 109;
  overlay.setAttribute('viewBox', `0 0 ${vb} ${vb}`);

  const accent = getAccentHex();
  const total = data.strokeGroups.length;
  let idx = 0;

  function animateNextStroke() {
    if (!state.isAnimatingStrokes || idx >= total) {
      cancelStrokeAnimation();
      state.strokeStep = -1;
      renderStrokeOrderOverlay(data, -1);
      return;
    }

    const currentIdx = idx;
    overlay.innerHTML = '';

    if (data.defsHTML) {
      const defs = svgEl('defs');
      defs.innerHTML = data.defsHTML;
      overlay.appendChild(defs);
    }

    // Background shadow shapes
    if (data.source === 'animcjk' && data.shadowsHTML.length > 0) {
      const shadowG = svgEl('g');
      data.shadowsHTML.forEach((html, i) => {
        const wrap = svgEl('g', {
          fill: i < currentIdx
            ? getAccentSoftRgba(0.45)
            : 'rgba(107, 114, 128, 0.14)'
        });
        wrap.innerHTML = html.replace(/\sid="[^"]*"/g, '');
        shadowG.appendChild(wrap);
      });
      overlay.appendChild(shadowG);
    } else {
      const gBase = svgEl('g', { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
      data.strokeGroups.forEach((group, i) => {
        const strokeColor = i < currentIdx
          ? getAccentSoftRgba(0.45)
          : 'rgba(107, 114, 128, 0.14)';
        group.forEach(seg => {
          gBase.appendChild(svgEl('path', { d: seg.d, stroke: strokeColor, 'stroke-width': String(4.2 * scale) }));
        });
      });
      overlay.appendChild(gBase);
    }

    const stepInfo = document.getElementById('strokeStepInfo');
    if (stepInfo) stepInfo.textContent = `(Animasi ${currentIdx + 1}/${total})`;

    const segs = data.strokeGroups[currentIdx];
    const strokeLayer = svgEl('g', {
      fill: 'none',
      stroke: accent,
      'stroke-width': data.source === 'animcjk' ? '128' : String(5.2 * scale),
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round'
    });

    const pathEls = segs.map(seg => {
      const attrs = { d: seg.d };
      if (seg.clipPath) attrs['clip-path'] = seg.clipPath;
      const p = svgEl('path', attrs);
      strokeLayer.appendChild(p);
      return p;
    });
    overlay.appendChild(strokeLayer);

    const lengths = pathEls.map(p => {
      try { return p.getTotalLength(); } catch (e) { return 0; }
    });
    const totalLen = lengths.reduce((a, b) => a + b, 0);

    pathEls.forEach((p, i) => {
      p.setAttribute('stroke-dasharray', String(lengths[i] + 2));
      p.setAttribute('stroke-dashoffset', String(lengths[i] + 2));
    });

    const tipDot = svgEl('circle', {
      r: String(3.2 * scale),
      fill: '#FFFFFF',
      stroke: accent,
      'stroke-width': String(1.5 * scale)
    });
    overlay.appendChild(tipDot);

    // Number badge at start of active stroke
    try {
      const sp = pathEls[0].getPointAtLength(Math.min(lengths[0] * 0.14, 7 * scale));
      const pad = 7 * scale;
      const bx = Math.max(pad, Math.min(vb - pad, sp.x));
      const by = Math.max(pad, Math.min(vb - pad, sp.y));
      tipDot.setAttribute('cx', sp.x.toFixed(1));
      tipDot.setAttribute('cy', sp.y.toFixed(1));
      const b = svgEl('circle', { cx: bx.toFixed(1), cy: by.toFixed(1), r: String(5.2 * scale), fill: accent });
      const t = svgEl('text', {
        x: bx.toFixed(1),
        y: (by + 0.35 * scale).toFixed(1),
        'text-anchor': 'middle',
        'dominant-baseline': 'central',
        fill: '#FFFFFF',
        'font-size': String(6.2 * scale),
        'font-weight': '700',
        'font-family': 'Inter, sans-serif'
      });
      t.textContent = String(currentIdx + 1);
      overlay.appendChild(b);
      overlay.appendChild(t);
    } catch (e) {}

    const duration = Math.max(480, Math.min(1150, (totalLen / scale) * 10));
    const startTime = performance.now();

    function frame(now) {
      if (!state.isAnimatingStrokes) return;
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 2);
      let targetDist = totalLen * eased;

      for (let i = 0; i < pathEls.length; i++) {
        const len = lengths[i];
        if (targetDist >= len) {
          pathEls[i].setAttribute('stroke-dashoffset', '0');
          targetDist -= len;
          if (i === pathEls.length - 1) {
            try {
              const pt = pathEls[i].getPointAtLength(len);
              tipDot.setAttribute('cx', pt.x.toFixed(1));
              tipDot.setAttribute('cy', pt.y.toFixed(1));
            } catch (e) {}
          }
        } else {
          pathEls[i].setAttribute('stroke-dashoffset', String(Math.max(0, len - targetDist)));
          try {
            const pt = pathEls[i].getPointAtLength(targetDist);
            tipDot.setAttribute('cx', pt.x.toFixed(1));
            tipDot.setAttribute('cy', pt.y.toFixed(1));
          } catch (e) {}
          for (let j = i + 1; j < pathEls.length; j++) {
            pathEls[j].setAttribute('stroke-dashoffset', String(lengths[j] + 2));
          }
          break;
        }
      }

      if (progress < 1) {
        strokeAnimRaf = requestAnimationFrame(frame);
      } else {
        idx++;
        strokeAnimTimer = setTimeout(animateNextStroke, 260);
      }
    }
    strokeAnimRaf = requestAnimationFrame(frame);
  }

  animateNextStroke();
}

