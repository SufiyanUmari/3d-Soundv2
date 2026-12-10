// --- SYMMETRICAL AUDIO VISUALIZER, MULTI-COLOR PICKER & FAST DRAFT-TO-HD VIDEO RENDERER ---

let videoRatio = '16:9';
let videoQualityMode = 'std'; // 'fast' (360p 15fps) | 'std' (720p 24fps) | 'hq' (1080p 30fps)
let waveStyle = 'smooth';
let waveFlip = 'bottom';
let treblePosition = 'sides';
let waveRepeat = 1;
let bgImageObj = null;
let logoImageObj = null;
let pickingColorSlot = null;

let videoRenderCancelled = false;
let activeMediaRecorder = null;

// --- MULTI-WAY COLOR PICKER ---
const PRO_SWATCHES = ['#f59e0b', '#10b981', '#3b82f6', '#a855f7', '#ef4444', '#ec4899', '#38bdf8', '#ffffff'];

function initColorPickers() {
  [1, 2].forEach(slot => {
    const container = document.getElementById(`swatches${slot}`);
    PRO_SWATCHES.forEach(hex => {
      const dot = document.createElement('div');
      dot.className = 'swatch-dot';
      dot.style.backgroundColor = hex;
      dot.title = hex;
      dot.onclick = () => setColorSlot(slot, hex);
      container.appendChild(dot);
    });

    const picker = document.getElementById(`waveColor${slot}`);
    const hexInput = document.getElementById(`waveColor${slot}Hex`);

    picker.addEventListener('input', (e) => {
      hexInput.value = e.target.value.toUpperCase();
      if (!isPlaying && videoEngineEnabled) drawVisualizerPreviewStatic();
    });

    hexInput.addEventListener('input', (e) => {
      let v = e.target.value.trim();
      if (!v.startsWith('#')) v = '#' + v;
      if (/^#[0-9A-Fa-f]{6}$/.test(v)) {
        picker.value = v;
        if (!isPlaying && videoEngineEnabled) drawVisualizerPreviewStatic();
      }
    });
  });
}

function setColorSlot(slot, hex) {
  const picker = document.getElementById(`waveColor${slot}`);
  const hexInput = document.getElementById(`waveColor${slot}Hex`);
  if (picker) picker.value = hex;
  if (hexInput) hexInput.value = hex.toUpperCase();
  if (!isPlaying && videoEngineEnabled) drawVisualizerPreviewStatic();
}

async function activateColorPicker(slot) {
  if (window.EyeDropper) {
    try {
      const eyeDropper = new EyeDropper();
      const result = await eyeDropper.open();
      setColorSlot(slot, result.sRGBHex);
      return;
    } catch (e) {}
  }

  pickingColorSlot = slot;
  const canvas = document.getElementById('vizPreviewCanvas');
  const banner = document.getElementById('pickBanner');
  canvas.classList.add('picking-mode');
  banner.textContent = `💉 Tap anywhere on the preview image above to pick Color ${slot}!`;
  banner.classList.add('open');
}

document.getElementById('vizPreviewCanvas').addEventListener('click', (e) => {
  if (!pickingColorSlot) return;
  const canvas = e.currentTarget;
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  const x = Math.floor((e.clientX - rect.left) * scaleX);
  const y = Math.floor((e.clientY - rect.top) * scaleY);

  const ctx = canvas.getContext('2d');
  const pixel = ctx.getImageData(x, y, 1, 1).data;
  const hex = "#" + [pixel[0], pixel[1], pixel[2]].map(v => v.toString(16).padStart(2, '0')).join('');

  setColorSlot(pickingColorSlot, hex);
  pickingColorSlot = null;
  canvas.classList.remove('picking-mode');
  document.getElementById('pickBanner').classList.remove('open');
});

function setVideoRatio(ratio) {
  videoRatio = ratio;
  ['16:9', '9:16', '1:1'].forEach(r => {
    const id = 'ratio' + r.replace(':', '_');
    const el = document.getElementById(id);
    el.classList.toggle('active', ratio === r);
    el.classList.toggle('purple', ratio === r);
  });

  const canvas = document.getElementById('vizPreviewCanvas');
  if (ratio === '16:9') { canvas.width = 640; canvas.height = 360; }
  else if (ratio === '9:16') { canvas.width = 360; canvas.height = 640; }
  else { canvas.width = 480; canvas.height = 480; }

  updateEstimatesUI();
  if (videoEngineEnabled) drawVisualizerPreviewStatic();
}

function setVideoQualityPreset(qMode) {
  videoQualityMode = qMode;
  ['Fast', 'Std', 'Hq'].forEach(label => {
    const m = label.toLowerCase();
    const el = document.getElementById(`vidQual${label}`);
    el.classList.toggle('active', qMode === m);
    el.classList.toggle('purple', qMode === m);
  });
  updateEstimatesUI();
}

function getVideoQualityConfig() {
  if (videoQualityMode === 'fast') {
    // Super-Fast Draft (360p, 15fps, 800kbps)
    if (videoRatio === '16:9') return { id: 'fast', w: 640, h: 360, fps: 15, bitrate: 850_000, audioBitrate: 96000 };
    if (videoRatio === '9:16') return { id: 'fast', w: 360, h: 640, fps: 15, bitrate: 850_000, audioBitrate: 96000 };
    return { id: 'fast', w: 480, h: 480, fps: 15, bitrate: 850_000, audioBitrate: 96000 };
  }
  if (videoQualityMode === 'hq') {
    // Full HD (1080p, 30fps, 4.5Mbps)
    if (videoRatio === '16:9') return { id: 'hq', w: 1920, h: 1080, fps: 30, bitrate: 4_500_000, audioBitrate: 192000 };
    if (videoRatio === '9:16') return { id: 'hq', w: 1080, h: 1920, fps: 30, bitrate: 4_500_000, audioBitrate: 192000 };
    return { id: 'hq', w: 1080, h: 1080, fps: 30, bitrate: 4_500_000, audioBitrate: 192000 };
  }
  // Balanced Standard (720p, 24fps, 2.2Mbps)
  if (videoRatio === '16:9') return { id: 'std', w: 1280, h: 720, fps: 24, bitrate: 2_200_000, audioBitrate: 128000 };
  if (videoRatio === '9:16') return { id: 'std', w: 720, h: 1280, fps: 24, bitrate: 2_200_000, audioBitrate: 128000 };
  return { id: 'std', w: 720, h: 720, fps: 24, bitrate: 2_200_000, audioBitrate: 128000 };
}

function setWaveStyle(style) {
  waveStyle = style;
  ['smooth', 'bars', 'dual', 'circular', 'neon', 'peaks', 'particles'].forEach(s => {
    const el = document.getElementById(`style-${s}`);
    if (el) el.classList.toggle('active', style === s);
  });
  if (!isPlaying && videoEngineEnabled) drawVisualizerPreviewStatic();
}

function setWaveFlip(mode) {
  waveFlip = mode;
  ['flipBottom', 'flipTop', 'flipCenter'].forEach(id => {
    const isMatch = (id === 'flipBottom' && mode === 'bottom') ||
                    (id === 'flipTop' && mode === 'top') ||
                    (id === 'flipCenter' && mode === 'center');
    document.getElementById(id).classList.toggle('active', isMatch);
    document.getElementById(id).classList.toggle('gold', isMatch);
  });
  if (!isPlaying && videoEngineEnabled) drawVisualizerPreviewStatic();
}

function setTreblePosition(pos) {
  treblePosition = pos;
  document.getElementById('posTrebleSide').classList.toggle('active', pos === 'sides');
  document.getElementById('posTrebleCenter').classList.toggle('active', pos === 'center');
  if (!isPlaying && videoEngineEnabled) drawVisualizerPreviewStatic();
}

function setWaveRepeat(rep) {
  waveRepeat = rep;
  [1, 2, 3].forEach(n => {
    document.getElementById(`rep${n}`).classList.toggle('active', rep === n);
  });
  if (!isPlaying && videoEngineEnabled) drawVisualizerPreviewStatic();
}

document.getElementById('bgImageInput').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const img = new Image();
  img.onload = () => { bgImageObj = img; if (videoEngineEnabled) drawVisualizerPreviewStatic(); };
  img.src = URL.createObjectURL(file);
});

document.getElementById('logoImageInput').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const img = new Image();
  img.onload = () => { logoImageObj = img; if (videoEngineEnabled) drawVisualizerPreviewStatic(); };
  img.src = URL.createObjectURL(file);
});

document.getElementById('clearBgBtn').addEventListener('click', () => { bgImageObj = null; if (videoEngineEnabled) drawVisualizerPreviewStatic(); });
document.getElementById('clearLogoBtn').addEventListener('click', () => { logoImageObj = null; if (videoEngineEnabled) drawVisualizerPreviewStatic(); });

const vizInputIds = [
  'bgDim', 'bgBlur', 'logoSize', 'logoY', 'logoOpacity',
  'wavePosY', 'bandBlend',
  'bassHeight', 'bassGate', 'midHeight', 'midGate', 'trebleHeight', 'trebleGate',
  'waveSens', 'waveThickness', 'waveGlow', 'waveFillOpacity', 'waveSmoothness',
  'vizTitleText', 'vizArtistText', 'vizFontStyle', 'vizTitleColor'
];

vizInputIds.forEach(id => {
  const el = document.getElementById(id);
  if (!el) return;
  const evtName = (el.tagName === 'SELECT') ? 'change' : 'input';
  el.addEventListener(evtName, (e) => {
    if (id === 'bgDim') document.getElementById('bgDimVal').textContent = e.target.value + '%';
    if (id === 'bgBlur') document.getElementById('bgBlurVal').textContent = e.target.value + 'px';
    if (id === 'logoSize') document.getElementById('logoSizeVal').textContent = e.target.value + '%';
    if (id === 'logoY') document.getElementById('logoYVal').textContent = e.target.value + '%';
    if (id === 'logoOpacity') document.getElementById('logoOpacityVal').textContent = e.target.value + '%';
    if (id === 'wavePosY') document.getElementById('wavePosYVal').textContent = e.target.value + '%';
    if (id === 'bandBlend') document.getElementById('bandBlendVal').textContent = e.target.value + '%';
    if (id === 'bassHeight') document.getElementById('bassHeightVal').textContent = e.target.value + '%';
    if (id === 'bassGate') document.getElementById('bassGateVal').textContent = e.target.value + '%';
    if (id === 'midHeight') document.getElementById('midHeightVal').textContent = e.target.value + '%';
    if (id === 'midGate') document.getElementById('midGateVal').textContent = e.target.value + '%';
    if (id === 'trebleHeight') document.getElementById('trebleHeightVal').textContent = e.target.value + '%';
    if (id === 'trebleGate') document.getElementById('trebleGateVal').textContent = e.target.value + '%';
    if (id === 'waveSens') document.getElementById('waveSensVal').textContent = e.target.value + '%';
    if (id === 'waveThickness') document.getElementById('waveThicknessVal').textContent = e.target.value + 'px';
    if (id === 'waveGlow') document.getElementById('waveGlowVal').textContent = e.target.value + 'px';
    if (id === 'waveFillOpacity') document.getElementById('waveFillOpacityVal').textContent = e.target.value + '%';
    if (id === 'waveSmoothness') document.getElementById('waveSmoothnessVal').textContent = e.target.value + '%';
    if (!isPlaying && videoEngineEnabled) drawVisualizerPreviewStatic();
  });
});

function drawVisualizerPreviewStatic() {
  if (!videoEngineEnabled) return;
  const canvas = document.getElementById('vizPreviewCanvas');
  const demoBins = new Uint8Array(64);
  for (let i = 0; i < 64; i++) {
    const val = i < 16 ? 175 : (i < 40 ? 135 : 155);
    demoBins[i] = Math.max(20, Math.round(val * (0.65 + 0.35 * Math.sin(i * 0.45))));
  }
  renderVisualizerFrame(canvas.getContext('2d'), canvas.width, canvas.height, demoBins, 1.2);
}

function getNumVal(id, fallback) {
  const raw = document.getElementById(id).value;
  const parsed = parseFloat(raw);
  return Number.isNaN(parsed) ? fallback : parsed;
}

function buildShapedHalfSpectrum(freqBins) {
  const baseLen = Math.min(48, freqBins.length);

  const bassGate = getNumVal('bassGate', 12) / 100;
  const midGate = getNumVal('midGate', 10) / 100;
  const trebleGate = getNumVal('trebleGate', 12) / 100;

  const bassMult = getNumVal('bassHeight', 100) / 100;
  const midMult = getNumVal('midHeight', 100) / 100;
  const trebleMult = getNumVal('trebleHeight', 100) / 100;

  const bandBlend = getNumVal('bandBlend', 80) / 100;
  const overallSens = getNumVal('waveSens', 120) / 100;
  const smoothFactor = getNumVal('waveSmoothness', 65) / 100;

  const sigma = 0.06 + bandBlend * 0.24;

  const weighted = new Float32Array(baseLen);
  for (let i = 0; i < baseLen; i++) {
    const pos = i / (baseLen - 1);

    const wBass = Math.exp(-Math.pow(pos - 0.12, 2) / (2 * sigma * sigma));
    const wMid = Math.exp(-Math.pow(pos - 0.50, 2) / (2 * sigma * sigma));
    const wTreble = Math.exp(-Math.pow(pos - 0.88, 2) / (2 * sigma * sigma));
    const wSum = wBass + wMid + wTreble || 1;

    const blendedMult = (wBass * bassMult + wMid * midMult + wTreble * trebleMult) / wSum;
    const blendedGate = (wBass * bassGate + wMid * midGate + wTreble * trebleGate) / wSum;

    const norm = freqBins[i] / 255;
    let gatedNorm = 0;
    if (norm > blendedGate) {
      gatedNorm = (norm - blendedGate) / Math.max(0.05, 1 - blendedGate);
    }

    weighted[i] = Math.min(1.5, gatedNorm * blendedMult * overallSens);
  }

  const passes = Math.round(smoothFactor * 3);
  for (let p = 0; p < passes; p++) {
    const temp = new Float32Array(baseLen);
    for (let i = 0; i < baseLen; i++) {
      const prev = weighted[Math.max(0, i - 1)];
      const next = weighted[Math.min(baseLen - 1, i + 1)];
      temp[i] = (prev + weighted[i] * 2 + next) / 4;
    }
    weighted.set(temp);
  }

  const orderedUnit = new Float32Array(baseLen);
  for (let i = 0; i < baseLen; i++) {
    orderedUnit[i] = (treblePosition === 'center') ? weighted[baseLen - 1 - i] : weighted[i];
  }

  if (waveRepeat <= 1) return orderedUnit;

  const repeated = new Float32Array(baseLen * waveRepeat);
  for (let r = 0; r < waveRepeat; r++) {
    for (let i = 0; i < baseLen; i++) {
      const srcIdx = (r % 2 === 1) ? (baseLen - 1 - i) : i;
      repeated[r * baseLen + i] = orderedUnit[srcIdx];
    }
  }
  return repeated;
}

function traceWaveCurveTo(ctx, pts) {
  if (pts.length === 0) return;
  const smoothFactor = getNumVal('waveSmoothness', 65) / 100;
  if (smoothFactor <= 0.1 || pts.length < 3) {
    for (let i = 0; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  } else {
    ctx.lineTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length - 1; i++) {
      const xc = (pts[i].x + pts[i + 1].x) / 2;
      const yc = (pts[i].y + pts[i + 1].y) / 2;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, xc, yc);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.x, last.y);
  }
}

function renderVisualizerFrame(ctx, w, h, freqBins, timeSec = 0) {
  ctx.save();
  ctx.clearRect(0, 0, w, h);

  const blurPx = getNumVal('bgBlur', 0);
  const dimPct = getNumVal('bgDim', 20) / 100;

  if (bgImageObj) {
    if (blurPx > 0) ctx.filter = `blur(${blurPx}px)`;
    const imgRatio = bgImageObj.width / bgImageObj.height;
    const canvasRatio = w / h;
    let drawW, drawH, offsetX, offsetY;
    if (imgRatio > canvasRatio) {
      drawH = h + blurPx * 2;
      drawW = drawH * imgRatio;
      offsetX = (w - drawW) / 2;
      offsetY = -blurPx;
    } else {
      drawW = w + blurPx * 2;
      drawH = drawW / imgRatio;
      offsetX = -blurPx;
      offsetY = (h - drawH) / 2;
    }
    ctx.drawImage(bgImageObj, offsetX, offsetY, drawW, drawH);
    ctx.filter = 'none';

    if (dimPct > 0) {
      ctx.fillStyle = `rgba(0, 0, 0, ${dimPct})`;
      ctx.fillRect(0, 0, w, h);
    }
  } else {
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.45, w * 0.05, w * 0.5, h * 0.5, Math.max(w, h) * 0.8);
    grad.addColorStop(0, '#1e2536');
    grad.addColorStop(1, '#090b10');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }

  const logoYRatio = getNumVal('logoY', 42) / 100;
  const logoSizeRatio = getNumVal('logoSize', 34) / 100;
  if (logoImageObj) {
    const opacityVal = getNumVal('logoOpacity', 100) / 100;
    const maxDim = Math.min(w, h) * logoSizeRatio;
    const scale = Math.min(maxDim / logoImageObj.width, maxDim / logoImageObj.height);
    const lw = logoImageObj.width * scale;
    const lh = logoImageObj.height * scale;

    ctx.save();
    ctx.globalAlpha = opacityVal;
    ctx.shadowColor = 'rgba(0,0,0,0.65)';
    ctx.shadowBlur = Math.round(w * 0.025);
    ctx.drawImage(logoImageObj, (w - lw) / 2, (h * logoYRatio) - (lh / 2), lw, lh);
    ctx.restore();
  }

  const titleStr = document.getElementById('vizTitleText').value.trim();
  const artistStr = document.getElementById('vizArtistText').value.trim();
  const wavePosYRatio = getNumVal('wavePosY', 100) / 100;

  if (titleStr || artistStr) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.9)';
    ctx.shadowBlur = 10;

    const fontChoice = document.getElementById('vizFontStyle').value;
    const fontFamily = fontChoice === 'serif'
      ? 'Georgia, "Times New Roman", serif'
      : (fontChoice === 'mono' ? '"Courier New", monospace' : '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif');
    const titleCol = document.getElementById('vizTitleColor').value || '#ffffff';

    const baseTextY = wavePosYRatio < 0.35 ? h * 0.84 : (wavePosYRatio < 0.65 ? h * 0.14 : h * 0.72);
    if (titleStr) {
      const titleSize = Math.max(15, Math.round(w * 0.036));
      ctx.font = `700 ${titleSize}px ${fontFamily}`;
      ctx.fillStyle = titleCol;
      ctx.fillText(titleStr, w / 2, baseTextY);
    }
    if (artistStr) {
      const artistSize = Math.max(12, Math.round(w * 0.024));
      ctx.font = `600 ${artistSize}px ${fontFamily}`;
      ctx.fillStyle = '#fbbf24';
      const artistY = titleStr ? baseTextY + Math.round(w * 0.034) : baseTextY;
      ctx.fillText(artistStr, w / 2, artistY);
    }
    ctx.restore();
  }

  const c1 = document.getElementById('waveColor1').value;
  const c2 = document.getElementById('waveColor2').value;
  const strokeW = getNumVal('waveThickness', 3);
  const glowBlur = getNumVal('waveGlow', 14);
  const fillAlpha = getNumVal('waveFillOpacity', 45) / 100;

  const halfSpectrum = buildShapedHalfSpectrum(freqBins);
  const numPoints = halfSpectrum.length;
  const halfW = w / 2;
  const baseY = h * wavePosYRatio;
  const maxWaveH = (waveFlip === 'center') ? (h * 0.16) : (h * 0.24);

  ctx.save();
  ctx.shadowColor = c1;
  ctx.shadowBlur = glowBlur;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (waveStyle === 'circular') {
    const cx = w / 2;
    const cy = h * logoYRatio;
    const baseRadius = Math.min(w, h) * (logoSizeRatio * 0.56 + 0.06);
    const maxPulse = Math.min(w, h) * 0.14;

    const totalRingPts = numPoints * 2;
    ctx.beginPath();
    for (let i = 0; i <= totalRingPts; i++) {
      const specIdx = i < numPoints ? i : (totalRingPts - 1 - Math.min(totalRingPts - 1, i));
      const angle = (i / totalRingPts) * Math.PI * 2 - Math.PI / 2;
      const r = baseRadius + halfSpectrum[specIdx] * maxPulse;
      const px = cx + Math.cos(angle) * r;
      const py = cy + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();

    if (fillAlpha > 0) {
      ctx.fillStyle = hexToRgba(c2, fillAlpha * 0.45);
      ctx.fill();
    }
    ctx.lineWidth = strokeW;
    ctx.strokeStyle = c1;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, baseRadius * 0.94, 0, Math.PI * 2);
    ctx.lineWidth = Math.max(1, strokeW * 0.5);
    ctx.strokeStyle = hexToRgba(c2, 0.7);
    ctx.stroke();

    ctx.restore();
    ctx.restore();
    return;
  }

  if (waveStyle === 'bars') {
    const barStep = halfW / numPoints;
    const barW = Math.max(1.5, barStep * 0.62);

    for (let i = 0; i < numPoints; i++) {
      const amp = Math.max(2, halfSpectrum[i] * maxWaveH);
      const offset = i * barStep;
      const xRight = halfW + offset + (barStep - barW) / 2;
      const xLeft = halfW - offset - barStep + (barStep - barW) / 2;

      if (waveFlip === 'bottom') {
        const g = ctx.createLinearGradient(0, baseY - amp, 0, baseY);
        g.addColorStop(0, c1); g.addColorStop(1, c2);
        ctx.fillStyle = g;
        ctx.fillRect(xRight, baseY - amp, barW, amp);
        ctx.fillRect(xLeft, baseY - amp, barW, amp);
      } else if (waveFlip === 'top') {
        const g = ctx.createLinearGradient(0, baseY, 0, baseY + amp);
        g.addColorStop(0, c2); g.addColorStop(1, c1);
        ctx.fillStyle = g;
        ctx.fillRect(xRight, baseY, barW, amp);
        ctx.fillRect(xLeft, baseY, barW, amp);
      } else {
        const g = ctx.createLinearGradient(0, baseY - amp, 0, baseY + amp);
        g.addColorStop(0, c1); g.addColorStop(0.5, c2); g.addColorStop(1, c1);
        ctx.fillStyle = g;
        ctx.fillRect(xRight, baseY - amp, barW, amp * 2);
        ctx.fillRect(xLeft, baseY - amp, barW, amp * 2);
      }
    }
    ctx.restore();
    ctx.restore();
    return;
  }

  const buildSymPoints = (scaleMult, anchorY, dir) => {
    const pts = [];
    const edgeLeftAmp = Math.max(2, halfSpectrum[numPoints - 1] * maxWaveH * scaleMult);
    pts.push({ x: 0, y: anchorY + dir * edgeLeftAmp, amp: edgeLeftAmp });

    for (let i = numPoints - 1; i >= 0; i--) {
      const x = halfW - ((i + 0.5) / numPoints) * halfW;
      const amp = Math.max(2, halfSpectrum[i] * maxWaveH * scaleMult);
      pts.push({ x, y: anchorY + dir * amp, amp });
    }
    for (let i = 0; i < numPoints; i++) {
      const x = halfW + ((i + 0.5) / numPoints) * halfW;
      const amp = Math.max(2, halfSpectrum[i] * maxWaveH * scaleMult);
      pts.push({ x, y: anchorY + dir * amp, amp });
    }

    const edgeRightAmp = Math.max(2, halfSpectrum[numPoints - 1] * maxWaveH * scaleMult);
    pts.push({ x: w, y: anchorY + dir * edgeRightAmp, amp: edgeRightAmp });
    return pts;
  };

  const drawSingleWaveLayer = (scaleMult, layerFillAlpha, strokeCol, lineW, closeToBase = true) => {
    if (waveFlip === 'center') {
      const topPts = buildSymPoints(scaleMult, baseY, -1);
      const botPts = buildSymPoints(scaleMult, baseY, 1).reverse();

      ctx.beginPath();
      ctx.moveTo(topPts[0].x, topPts[0].y);
      traceWaveCurveTo(ctx, topPts);

      if (closeToBase) {
        ctx.lineTo(w, baseY);
        ctx.lineTo(botPts[0].x, botPts[0].y);
        traceWaveCurveTo(ctx, botPts);
        ctx.lineTo(0, baseY);
        ctx.closePath();

        if (layerFillAlpha > 0) {
          const g = ctx.createLinearGradient(0, baseY - maxWaveH, 0, baseY + maxWaveH);
          g.addColorStop(0, hexToRgba(strokeCol, layerFillAlpha));
          g.addColorStop(0.5, hexToRgba(c2, layerFillAlpha * 0.25));
          g.addColorStop(1, hexToRgba(strokeCol, layerFillAlpha));
          ctx.fillStyle = g;
          ctx.fill();
        }
      }
      ctx.lineWidth = lineW;
      ctx.strokeStyle = strokeCol;
      ctx.stroke();

      if (!closeToBase) {
        ctx.beginPath();
        ctx.moveTo(botPts[0].x, botPts[0].y);
        traceWaveCurveTo(ctx, botPts);
        ctx.stroke();
      }
      return topPts;
    }

    const isDownward = (waveFlip === 'top');
    const dir = isDownward ? 1 : -1;
    const pts = buildSymPoints(scaleMult, baseY, dir);

    ctx.beginPath();
    if (closeToBase) {
      ctx.moveTo(0, baseY);
      traceWaveCurveTo(ctx, pts);
      ctx.lineTo(w, baseY);
      ctx.lineTo(0, baseY);
      ctx.closePath();

      if (layerFillAlpha > 0) {
        const waveGrad = isDownward
          ? ctx.createLinearGradient(0, baseY, 0, baseY + maxWaveH)
          : ctx.createLinearGradient(0, baseY - maxWaveH, 0, baseY);
        waveGrad.addColorStop(isDownward ? 1 : 0, hexToRgba(strokeCol, layerFillAlpha));
        waveGrad.addColorStop(isDownward ? 0 : 1, hexToRgba(c2, layerFillAlpha * 0.25));
        ctx.fillStyle = waveGrad;
        ctx.fill();
      }
    } else {
      ctx.moveTo(pts[0].x, pts[0].y);
      traceWaveCurveTo(ctx, pts);
    }

    ctx.lineWidth = lineW;
    ctx.strokeStyle = strokeCol;
    ctx.stroke();
    return pts;
  };

  if (waveStyle === 'neon') {
    drawSingleWaveLayer(1.0, 0, c2, strokeW + 2.5, false);
    drawSingleWaveLayer(0.96, 0, c1, Math.max(1.5, strokeW * 0.7), false);
  } else if (waveStyle === 'peaks') {
    drawSingleWaveLayer(1.22, fillAlpha * 0.45, c2, Math.max(1, strokeW * 0.6), true);
    drawSingleWaveLayer(0.95, fillAlpha * 0.75, c1, strokeW, true);
    drawSingleWaveLayer(0.65, fillAlpha * 0.95, '#ffffff', Math.max(1, strokeW * 0.5), true);
  } else if (waveStyle === 'dual') {
    drawSingleWaveLayer(1.15, fillAlpha * 0.5, c2, Math.max(1.5, strokeW * 0.75), true);
    drawSingleWaveLayer(0.90, fillAlpha, c1, strokeW, true);
  } else if (waveStyle === 'particles') {
    const pts = drawSingleWaveLayer(0.92, fillAlpha * 0.85, c1, strokeW, true);
    const isDownward = (waveFlip === 'top');
    const dir = isDownward ? 1 : -1;
    for (let i = 1; i < pts.length - 1; i += 2) {
      const p = pts[i];
      if (p.amp <= 3) continue;
      const floatDist = 8 + (p.amp * 0.35) + Math.sin(timeSec * 5 + i) * 5;
      const dotY = p.y + dir * floatDist;
      const radius = Math.max(1.8, (p.amp / maxWaveH) * 4.5);
      ctx.beginPath();
      ctx.arc(p.x, dotY, radius, 0, Math.PI * 2);
      ctx.fillStyle = (i % 4 === 1) ? c2 : c1;
      ctx.fill();
    }
  } else {
    drawSingleWaveLayer(1.0, fillAlpha, c1, strokeW, true);
  }

  ctx.restore();
  ctx.restore();
}

function hexToRgba(hex, alpha) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

// --- VIDEO RENDER PROGRESS & LIVE ETA ---
function setVideoUIState(isRendering, pct = 0, text = "") {
  const wrap = document.getElementById('videoProgressWrap');
  const fill = document.getElementById('videoProgressFill');
  const status = document.getElementById('videoRenderStatus');
  const cancelBtn = document.getElementById('cancelVideoBtn');

  document.getElementById('fastVideoRenderBtn').disabled = isRendering;
  document.getElementById('liveVideoRecordBtn').disabled = isRendering;

  if (isRendering) {
    wrap.style.display = 'block';
    cancelBtn.style.display = 'inline-flex';
    fill.style.width = pct + '%';
    status.textContent = text;
  } else {
    cancelBtn.style.display = 'none';
    if (text) {
      wrap.style.display = 'block';
      fill.style.width = pct + '%';
      status.textContent = text;
    } else {
      wrap.style.display = 'none';
    }
  }
}

document.getElementById('cancelVideoBtn').addEventListener('click', () => {
  videoRenderCancelled = true;
  if (activeMediaRecorder && activeMediaRecorder.state === 'recording') {
    activeMediaRecorder.stop();
  }
  pauseAudio();
  setVideoUIState(false, 0, "🛑 Video rendering stopped.");
});

function computeFrameSpectrum(leftData, rightData, sampleRate, timeSec, numBins = 48) {
  const bins = new Uint8Array(numBins);
  const windowSize = 384;
  const centerIdx = Math.floor(timeSec * sampleRate);
  const startIdx = Math.max(0, centerIdx - windowSize / 2);

  for (let b = 0; b < numBins; b++) {
    const freqStep = Math.max(1, Math.floor((b + 1) * 0.65));
    let sum = 0;
    let count = 0;
    for (let i = 0; i < windowSize && (startIdx + i + freqStep) < leftData.length; i += freqStep) {
      const s1 = (leftData[startIdx + i] + rightData[startIdx + i]) * 0.5;
      const s2 = (leftData[startIdx + i + freqStep] + rightData[startIdx + i + freqStep]) * 0.5;
      const diff = b < 12 ? Math.abs(s1) : Math.abs(s1 - s2);
      sum += diff;
      count++;
    }
    const avg = count > 0 ? (sum / count) : 0;
    const scaled = Math.min(255, Math.round(avg * (420 + b * 14)));
    bins[b] = scaled;
  }
  return bins;
}

// MODE A: FAST OFFLINE VIDEO RENDER (SUPPORTS SUPER-FAST 360p 15fps DRAFT!)
document.getElementById('fastVideoRenderBtn').addEventListener('click', async () => {
  if (!audioBuffer) return alert("پہلے کوئی آڈیو فائل اپ لوڈ کریں۔");

  if (typeof VideoEncoder === 'undefined' || typeof Mp4Muxer === 'undefined') {
    alert("Aapke browser mein Fast Offline VideoEncoder supported nahi hai. Neeche wale 'Real-Time Video Capture' button ka istemal karein!");
    return;
  }

  const range = getTargetRange();
  const qCfg = getVideoQualityConfig();
  const outVidBase = sanitizeFileName(
    document.getElementById('videoExportFileName').value,
    range.isTrimmed ? `${baseAudioName}_SelectedVideo` : `${baseAudioName}_Visualizer`
  );

  videoRenderCancelled = false;
  pauseAudio();
  const jobStartTs = performance.now();

  setVideoUIState(true, 8, `⚡ Step 1/2: Processing 3D Audio...`);

  try {
    const renderedAudio = await renderOfflineSegment(range.startSec, range.durationSec);
    if (videoRenderCancelled) return;

    const { w, h, fps, bitrate, audioBitrate } = qCfg;
    const totalDuration = renderedAudio.duration;
    const totalFrames = Math.ceil(totalDuration * fps);
    const sampleRate = renderedAudio.sampleRate;

    const offCanvas = document.createElement('canvas');
    offCanvas.width = w;
    offCanvas.height = h;
    const offCtx = offCanvas.getContext('2d');

    const muxer = new Mp4Muxer.Muxer({
      target: new Mp4Muxer.ArrayBufferTarget(),
      video: { codec: 'avc', width: w, height: h },
      audio: typeof AudioEncoder !== 'undefined' ? {
        codec: 'aac',
        numberOfChannels: 2,
        sampleRate: sampleRate
      } : undefined,
      fastStart: 'in-memory'
    });

    const videoEncoder = new VideoEncoder({
      output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
      error: (e) => console.error(e)
    });

    videoEncoder.configure({
      codec: 'avc1.42001f',
      width: w,
      height: h,
      bitrate: bitrate,
      framerate: fps
    });

    if (typeof AudioEncoder !== 'undefined') {
      setVideoUIState(true, 18, "🎵 Encoding Processed Audio Track...");
      const audioEncoder = new AudioEncoder({
        output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
        error: (e) => console.error(e)
      });
      audioEncoder.configure({
        codec: 'mp4a.40.2',
        numberOfChannels: 2,
        sampleRate: sampleRate,
        bitrate: audioBitrate
      });

      const left = renderedAudio.getChannelData(0);
      const right = renderedAudio.numberOfChannels > 1 ? renderedAudio.getChannelData(1) : left;
      const chunkSamples = 1024;

      for (let offset = 0; offset < left.length; offset += chunkSamples) {
        const len = Math.min(chunkSamples, left.length - offset);
        const buf = new Float32Array(len * 2);
        buf.set(left.subarray(offset, offset + len), 0);
        buf.set(right.subarray(offset, offset + len), len);

        const audioData = new AudioData({
          format: 'f32-planar',
          sampleRate: sampleRate,
          numberOfFrames: len,
          numberOfChannels: 2,
          timestamp: Math.round((offset / sampleRate) * 1_000_000),
          data: buf
        });
        audioEncoder.encode(audioData);
        audioData.close();
      }
      await audioEncoder.flush();
    }

    const leftData = renderedAudio.getChannelData(0);
    const rightData = renderedAudio.numberOfChannels > 1 ? renderedAudio.getChannelData(1) : leftData;
    const framesStartTs = performance.now();

    for (let f = 0; f < totalFrames; f++) {
      if (videoRenderCancelled) {
        videoEncoder.close();
        return;
      }

      const tSec = f / fps;
      const bins = computeFrameSpectrum(leftData, rightData, sampleRate, tSec, 48);
      renderVisualizerFrame(offCtx, w, h, bins, tSec);

      const frame = new VideoFrame(offCanvas, { timestamp: Math.round(tSec * 1_000_000) });
      videoEncoder.encode(frame, { keyFrame: f % (fps * 2) === 0 });
      frame.close();

      if (f % 8 === 0) {
        const framePct = (f / totalFrames) * 100;
        const totalPct = 20 + Math.round(framePct * 0.78);
        let etaStr = "";
        if (f >= 16) {
          const elapsedSec = (performance.now() - framesStartTs) / 1000;
          const remSec = (elapsedSec / f) * (totalFrames - f);
          etaStr = ` • ⏳ ${formatDurationShort(remSec)} left`;
        }
        setVideoUIState(true, totalPct, `🎬 ${w}x${h} (${Math.round(framePct)}%)${etaStr}`);
        await new Promise(r => setTimeout(r, 0));
      }
    }

    await videoEncoder.flush();
    muxer.finalize();

    const mp4Blob = new Blob([muxer.target.buffer], { type: 'video/mp4' });
    triggerDownload(mp4Blob, `${outVidBase}.mp4`);
    const totalElapsed = ((performance.now() - jobStartTs) / 1000).toFixed(1);
    setVideoUIState(false, 100, `✅ MP4 Video Ready in ${totalElapsed}s!`);
  } catch (err) {
    if (!videoRenderCancelled) {
      setVideoUIState(false, 0, "❌ Fast Render Error (Try Real-Time Capture below): " + err.message);
    }
  }
});

// MODE B: REAL-TIME LIVE VIDEO + PROCESSED AUDIO CAPTURE
document.getElementById('liveVideoRecordBtn').addEventListener('click', () => {
  if (!audioBuffer) return alert("پہلے کوئی آڈیو فائل اپ لوڈ کریں۔");

  const range = getTargetRange();
  const qCfg = getVideoQualityConfig();
  const outVidBase = sanitizeFileName(
    document.getElementById('videoExportFileName').value,
    range.isTrimmed ? `${baseAudioName}_SelectedLive` : `${baseAudioName}_VisualizerLive`
  );

  videoRenderCancelled = false;

  const canvas = document.getElementById('vizPreviewCanvas');
  const canvasStream = canvas.captureStream(qCfg.fps);
  const audioDest = audioCtx.createMediaStreamDestination();

  const combinedStream = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...audioDest.stream.getAudioTracks()
  ]);

  const chunks = [];
  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
    ? 'video/webm;codecs=vp9,opus'
    : 'video/webm';

  const recorder = new MediaRecorder(combinedStream, { mimeType, videoBitsPerSecond: qCfg.bitrate });
  activeMediaRecorder = recorder;

  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  recorder.onstop = () => {
    activeMediaRecorder = null;
    if (videoRenderCancelled) return;
    const blob = new Blob(chunks, { type: 'video/webm' });
    triggerDownload(blob, `${outVidBase}.webm`);
    setVideoUIState(false, 100, "✅ Video Recording Downloaded (.webm)!");
  };

  pauseOffset = range.startSec;
  const stopAt = range.isTrimmed ? (range.startSec + range.durationSec) : null;

  recorder.start(250);
  playAudio(stopAt, audioDest);
  setVideoUIState(true, 1, `🔴 Recording Live... ⏳ ${formatDurationShort(range.durationSec)} left`);

  const progressTimer = setInterval(() => {
    if (!isPlaying || videoRenderCancelled) {
      clearInterval(progressTimer);
      if (recorder.state === 'recording') recorder.stop();
      return;
    }
    const elapsed = Math.max(0, pauseOffset - range.startSec);
    const rem = Math.max(0, range.durationSec - elapsed);
    const pct = Math.min(99, Math.round((elapsed / range.durationSec) * 100));
    setVideoUIState(true, pct, `🔴 Recording: ${pct}% • ⏳ ${formatDurationShort(rem)} left`);
  }, 300);
});

// --- INITIALIZE ON STARTUP ---
(function initApp() {
  initColorPickers();
  const settings = getStudioSettings();
  if (settings.defaultArtist) {
    document.getElementById('vizArtistText').value = settings.defaultArtist;
  }
  if (settings.defaultTitle) {
    document.getElementById('vizTitleText').value = settings.defaultTitle;
  }

  if (settings.defaultPreset) {
    const foundAudio = [...BUILTIN_AUDIO_PRESETS, ...getSavedAudioPresets()].find(p => p.name === settings.defaultPreset);
    if (foundAudio) applyAudioPreset(foundAudio);
  }

  if (settings.defaultVideoPreset) {
    const foundVideo = [...BUILTIN_VIDEO_PRESETS, ...getSavedVideoPresets()].find(p => p.name === settings.defaultVideoPreset);
    if (foundVideo) applyVideoPreset(foundVideo);
  }

  renderPresetsBar();
  drawVisualizerPreviewStatic();
})();
