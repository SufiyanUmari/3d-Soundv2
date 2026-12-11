// --- DUAL-MODE ENGINE: TURBO NATIVE AFIR CONVOLUTION + STUDIO MASTER + INSTANT PREVIEW SAVER ---

const EQ_FREQS = [60, 170, 350, 1000, 3500, 8000, 14000];
const EQ_LABELS = ['60Hz', '170Hz', '350Hz', '1kHz', '3.5kHz', '8kHz', '14kHz'];
let eqGains = [0, 0, 0, 0, 0, 0, 0];
let gateCuts = [0, 0, 0, 0, 0, 0, 0];

let studioMode = 'audio';
let videoEngineEnabled = true;
let audioCtx = null;
let audioBuffer = null;
let hasEditedBuffer = false;
let sourceCachingPromise = null;
let lastPreviewWavBlob = null;
let undoBufferStack = [];
let baseAudioName = "Processed_Audio";
let isPlaying = false;
let isBypassed = false;
let startTime = 0;
let pauseOffset = 0;
let playStopAt = null;
let animFrameId = null;
let lastUiFrameTs = 0;
let playSessionId = 0;

let rev1Type = 'hall';
let rev2Type = 'plate';
let echoMode = 'pingpong';
let exportFormat = 'mp3_320';
let activeAudioPanel = 'reverb';
let activeVideoPanel = 'v-wave';
let activeAudioPresetName = null;
let activeVideoPresetName = null;

// Audacity Zoom & Touch Selection State
let trimEnabled = false;
let zoomFactor = 1.0;
let selStartRatio = 0.15;
let selEndRatio = 0.65;
let dragType = null;
let dragStartX = 0;
let initialStartRatio = 0;
let initialEndRatio = 0;

// Render Cancellation State
let renderCancelled = false;
let activeWorker = null;
let activeRenderTimer = null;

// Live Audio Nodes
let sourceNode = null;
let liveGraph = null;
let liveFreqData = new Uint8Array(128);

// --- SLIDER & STEPPER HELPER ---
function setSliderVal(id, val) {
  const el = document.getElementById(id);
  if (!el) return;
  const min = parseFloat(el.min);
  const max = parseFloat(el.max);
  const clamped = Math.max(min, Math.min(max, val));
  el.value = clamped;
  el.dispatchEvent(new Event('input'));
}

function stepSlider(id, delta) {
  const el = document.getElementById(id);
  if (!el) return;
  const cur = parseFloat(el.value);
  const next = Math.round((cur + delta) * 100) / 100;
  setSliderVal(id, next);
}

// --- SETTINGS MODAL ---
document.getElementById('openSettingsBtn').addEventListener('click', () => {
  const settings = getStudioSettings();
  document.getElementById('defaultArtistInput').value = settings.defaultArtist || "";
  document.getElementById('defaultTitleInput').value = settings.defaultTitle || "";

  const selAudio = document.getElementById('defaultPresetSelect');
  selAudio.innerHTML = `<option value="">-- None (Standard Flat) --</option>`;
  [...BUILTIN_AUDIO_PRESETS, ...getSavedAudioPresets()].forEach(p => {
    const opt = document.createElement('option');
    opt.value = p.name;
    opt.textContent = p.name;
    if (settings.defaultPreset === p.name) opt.selected = true;
    selAudio.appendChild(opt);
  });

  const selVideo = document.getElementById('defaultVideoPresetSelect');
  selVideo.innerHTML = `<option value="">-- None (Default Royal Gold) --</option>`;
  [...BUILTIN_VIDEO_PRESETS, ...getSavedVideoPresets()].forEach(p => {
    const opt = document.createElement('option');
    opt.value = p.name;
    opt.textContent = p.name;
    if (settings.defaultVideoPreset === p.name) opt.selected = true;
    selVideo.appendChild(opt);
  });

  document.getElementById('settingsModal').classList.add('open');
});

document.getElementById('closeSettingsBtn').addEventListener('click', () => {
  document.getElementById('settingsModal').classList.remove('open');
});

document.getElementById('saveSettingsBtn').addEventListener('click', () => {
  const artist = document.getElementById('defaultArtistInput').value.trim();
  const title = document.getElementById('defaultTitleInput').value.trim();
  const defAudio = document.getElementById('defaultPresetSelect').value;
  const defVideo = document.getElementById('defaultVideoPresetSelect').value;

  saveStudioSettings({
    defaultArtist: artist,
    defaultTitle: title,
    defaultPreset: defAudio,
    defaultVideoPreset: defVideo
  });

  document.getElementById('vizArtistText').value = artist;
  if (title) document.getElementById('vizTitleText').value = title;

  renderPresetsBar();
  if (!isPlaying && videoEngineEnabled) drawVisualizerPreviewStatic();
  document.getElementById('settingsModal').classList.remove('open');
});

// --- VIDEO MASTER ON/OFF POWER TOGGLE ---
function toggleVideoEnginePower(e) {
  if (e) e.stopPropagation();
  videoEngineEnabled = !videoEngineEnabled;
  const btn = document.getElementById('videoMasterToggleBtn');
  btn.textContent = videoEngineEnabled ? 'ON' : 'OFF';
  btn.classList.toggle('on', videoEngineEnabled);

  if (!videoEngineEnabled) {
    document.getElementById('stickyVideoStage').classList.remove('open');
    if (studioMode === 'video') switchStudioMode('audio');
  } else if (studioMode === 'video') {
    document.getElementById('stickyVideoStage').classList.add('open');
    drawVisualizerPreviewStatic();
  }
}

// --- 2-MODE STUDIO SWITCHER ---
function switchStudioMode(mode) {
  if (mode === 'video' && !videoEngineEnabled) {
    videoEngineEnabled = true;
    const btn = document.getElementById('videoMasterToggleBtn');
    btn.textContent = 'ON';
    btn.classList.add('on');
  }

  studioMode = mode;
  const btnAudio = document.getElementById('modeAudioBtn');
  const btnVideo = document.getElementById('modeVideoBtn');
  const dockAudio = document.getElementById('dock-group-audio');
  const dockVideo = document.getElementById('dock-group-video');
  const stickyVid = document.getElementById('stickyVideoStage');

  btnAudio.classList.toggle('active-audio', mode === 'audio');
  btnVideo.classList.toggle('active-video', mode === 'video');

  dockAudio.classList.toggle('open', mode === 'audio');
  dockVideo.classList.toggle('open', mode === 'video');
  stickyVid.classList.toggle('open', mode === 'video' && videoEngineEnabled);

  renderPresetsBar();
  updateEstimatesUI();

  if (mode === 'audio') {
    openPanelInCurrentMode(activeAudioPanel || 'reverb');
  } else {
    drawVisualizerPreviewStatic();
    openPanelInCurrentMode(activeVideoPanel || 'v-wave');
  }
}

function openPanelInCurrentMode(panelName) {
  document.querySelectorAll('.panel-card').forEach(c => c.classList.remove('open'));
  document.querySelectorAll('.dock-btn').forEach(b => b.classList.remove('active', 'purple-tab'));

  const card = document.getElementById(`panel-${panelName}`);
  const btn = document.getElementById(`dock-${panelName}`);
  if (card) card.classList.add('open');
  if (btn) {
    btn.classList.add('active');
    if (studioMode === 'video') btn.classList.add('purple-tab');
  }

  if (studioMode === 'audio') activeAudioPanel = panelName;
  else activeVideoPanel = panelName;
  updateEstimatesUI();
}

function togglePanel(panelName) { openPanelInCurrentMode(panelName); }

function updateDockIndicators() {
  document.getElementById('dock-eq').classList.toggle('effect-on', document.getElementById('eqToggle').checked);
  document.getElementById('dock-gate').classList.toggle('effect-on', document.getElementById('gateToggle').checked);
  document.getElementById('dock-reverb').classList.toggle('effect-on', document.getElementById('revToggle').checked);
  document.getElementById('dock-echo').classList.toggle('effect-on', document.getElementById('echoToggle').checked);
}

// --- INITIALIZE 7-BAND EQ ---
const eqGrid = document.getElementById('eqGrid');
EQ_FREQS.forEach((freq, idx) => {
  const band = document.createElement('div');
  band.className = 'eq-band';
  band.innerHTML = `
    <span class="eq-db" id="eqDb-${idx}">0dB</span>
    <button type="button" class="eq-step-btn" onclick="stepEqBand(${idx}, 0.5)">+</button>
    <div class="eq-slider-wrap">
      <input type="range" class="vertical-eq" id="eqSlider-${idx}" min="-12" max="12" step="0.5" value="0" data-idx="${idx}" />
    </div>
    <button type="button" class="eq-step-btn" onclick="stepEqBand(${idx}, -0.5)">−</button>
    <span class="eq-freq">${EQ_LABELS[idx]}</span>
  `;
  eqGrid.appendChild(band);
});

function updateEqBandValue(idx, rawVal) {
  const clamped = Math.max(-12, Math.min(12, Math.round(rawVal * 2) / 2));
  eqGains[idx] = clamped;
  const slider = document.getElementById(`eqSlider-${idx}`);
  if (slider) slider.value = clamped;
  document.getElementById(`eqDb-${idx}`).textContent = (clamped > 0 ? `+${clamped}` : clamped) + 'dB';
  if (liveGraph && liveGraph.eqNodes && liveGraph.eqNodes[idx]) {
    liveGraph.eqNodes[idx].gain.value = document.getElementById('eqToggle').checked && !isBypassed ? clamped : 0;
  }
}

function stepEqBand(idx, delta) { updateEqBandValue(idx, eqGains[idx] + delta); }

document.querySelectorAll('#eqGrid .vertical-eq').forEach(slider => {
  slider.addEventListener('input', (e) => {
    const idx = parseInt(e.target.dataset.idx);
    updateEqBandValue(idx, parseFloat(e.target.value));
  });
});

function applyEqCurve(type) {
  const curves = {
    flat:     [0, 0, 0, 0, 0, 0, 0],
    vocal:    [-3, -1, -2, 2, 4.5, 3, 2],
    soothing: [-2, 2, -1.5, 1, 2.5, 2, 1.5],
    crisp:    [-2, 0, -1.5, 1, 3.5, 5, 4]
  };
  (curves[type] || curves.flat).forEach((v, idx) => updateEqBandValue(idx, v));
}

// --- INITIALIZE 7-BAND NOISE GATE / CLEANER ---
const gateGrid = document.getElementById('gateGrid');
EQ_FREQS.forEach((freq, idx) => {
  const band = document.createElement('div');
  band.className = 'eq-band';
  band.innerHTML = `
    <span class="eq-db purple" id="gateDb-${idx}">0dB</span>
    <button type="button" class="eq-step-btn" onclick="stepGateBand(${idx}, 1)">+</button>
    <div class="eq-slider-wrap">
      <input type="range" class="vertical-eq purple-slider" id="gateSlider-${idx}" min="-24" max="0" step="1" value="0" data-idx="${idx}" />
    </div>
    <button type="button" class="eq-step-btn" onclick="stepGateBand(${idx}, -1)">−</button>
    <span class="eq-freq">${EQ_LABELS[idx]}</span>
  `;
  gateGrid.appendChild(band);
});

function updateGateBandValue(idx, rawVal) {
  const clamped = Math.max(-24, Math.min(0, Math.round(rawVal)));
  gateCuts[idx] = clamped;
  const slider = document.getElementById(`gateSlider-${idx}`);
  if (slider) slider.value = clamped;
  document.getElementById(`gateDb-${idx}`).textContent = clamped + 'dB';
  if (liveGraph && liveGraph.gateFilters && liveGraph.gateFilters[idx]) {
    const active = document.getElementById('gateToggle').checked && !isBypassed;
    liveGraph.gateFilters[idx].gain.value = active ? clamped : 0;
  }
}

function stepGateBand(idx, delta) { updateGateBandValue(idx, gateCuts[idx] + delta); }

document.querySelectorAll('#gateGrid .vertical-eq').forEach(slider => {
  slider.addEventListener('input', (e) => {
    const idx = parseInt(e.target.dataset.idx);
    updateGateBandValue(idx, parseFloat(e.target.value));
  });
});

function applyGatePreset(type) {
  const map = {
    gentle: [-10, -6, 0, 0, 0, -6, -8],
    fan:    [-22, -16, -6, 0, 0, -4, -6],
    hiss:   [0, 0, 0, 0, -4, -14, -20],
    reset:  [0, 0, 0, 0, 0, 0, 0]
  };
  (map[type] || map.reset).forEach((v, idx) => updateGateBandValue(idx, v));
  const autoMap = { gentle: -62, fan: -56, hiss: -60, reset: -80 };
  setSliderVal('autoGateThresh', autoMap[type] ?? -80);

  document.getElementById('gateToggle').checked = (type !== 'reset');
  updateDockIndicators();
  if (isPlaying) playAudio();
}

// --- PRE-RENDER ESTIMATED TIME & FILE SIZE CALCULATOR ---
function formatDurationShort(sec) {
  if (sec < 1) return "~1s";
  const s = Math.ceil(sec);
  if (s < 60) return `~${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `~${m}m ${rem}s`;
}

function formatBytesMB(bytes) {
  const mb = bytes / (1024 * 1024);
  return mb < 1 ? `${Math.round(bytes / 1024)} KB` : `${mb.toFixed(1)} MB`;
}

function updateEstimatesUI() {
  if (!audioBuffer) return;
  const range = getTargetRange();
  const dur = range.durationSec;

  let audioBytes = 0;
  const estTurboSec = Math.max(2, dur * 0.045 + 1.0);
  const estMasterSec = Math.max(3, dur * 0.16 + 1.5);
  if (exportFormat === 'wav') {
    audioBytes = dur * 44100 * 4;
  } else {
    const kbpsMap = { mp3_32: 32, mp3_64: 64, mp3_128: 128, mp3_320: 320 };
    const kbps = kbpsMap[exportFormat] || 320;
    audioBytes = (dur * kbps * 1000) / 8;
  }

  const audioPill = document.getElementById('audioEstPill');
  if (audioPill) {
    audioPill.innerHTML = `
      <span>⚡ Turbo: <strong>${formatDurationShort(estTurboSec)}</strong> • 💎 Master: <strong>${formatDurationShort(estMasterSec)}</strong></span>
      <span>📦 Size: <strong>${formatBytesMB(audioBytes)}</strong></span>
    `;
  }

  const qCfg = getVideoQualityConfig();
  const videoBytes = (dur * (qCfg.bitrate + qCfg.audioBitrate)) / 8;
  const speedMult = qCfg.id === 'fast' ? 0.14 : (qCfg.id === 'std' ? 0.35 : 0.65);
  const estVideoSec = dur * speedMult + 1.5;

  const videoPill = document.getElementById('videoEstPill');
  if (videoPill) {
    videoPill.innerHTML = `
      <span>⏳ Est. Fast Render: <strong>${formatDurationShort(estVideoSec)}</strong></span>
      <span>📦 Est. MP4 Size: <strong>${formatBytesMB(videoBytes)}</strong></span>
    `;
  }
}

// --- CACHE UPLOADED FILE IN ANDROID NATIVE STORAGE ---
async function cacheOriginalFileInNative(file) {
  if (!window.AndroidNativeSaver || typeof window.AndroidNativeSaver.beginStream !== 'function') return;
  try {
    const ext = (file.name.split('.').pop() || 'audio').replace(/[^a-zA-Z0-9]/g, '');
    window.AndroidNativeSaver.beginStream(`source_input.${ext}`);
    const chunkSize = 2097152; // 2 MB chunks
    let offset = 0;
    while (offset < file.size) {
      const slice = file.slice(offset, offset + chunkSize);
      const b64 = await blobToBase64(slice);
      window.AndroidNativeSaver.writeChunk(b64);
      offset += chunkSize;
    }
    window.AndroidNativeSaver.finishSourceCache();
  } catch (e) {
    console.warn("Native source cache warning:", e);
  }
}

// --- INJECT DUAL RENDER BUTTONS (TURBO NATIVE + STUDIO MASTER) ---
function setupDualRenderButtons() {
  const masterBtn = document.getElementById('fullRenderBtn');
  if (!masterBtn || document.getElementById('turboNativeRenderBtn')) return;

  masterBtn.style.background = 'linear-gradient(135deg, #3b82f6, #1d4ed8)';
  masterBtn.textContent = '💎 Studio Master Render (Exact WebAudio)';

  const turboBtn = document.createElement('button');
  turboBtn.id = 'turboNativeRenderBtn';
  turboBtn.type = 'button';
  turboBtn.className = 'btn';
  turboBtn.style.cssText = 'width:100%; margin-bottom:8px; background:linear-gradient(135deg, #f59e0b, #d97706); color:#fff; font-weight:800; padding:12px 14px; border-radius:12px; border:none; cursor:pointer; box-shadow:0 4px 14px rgba(245,158,11,0.35);';
  turboBtn.textContent = '⚡ Turbo Native Render (Fast C++ AFIR)';
  turboBtn.addEventListener('click', runTurboNativeAfirExport);

  masterBtn.parentNode.insertBefore(turboBtn, masterBtn);
}

// --- FILE UPLOAD & AUDACITY ZOOMABLE WAVEFORM ---
document.getElementById('uploadBtn').addEventListener('click', () => {
  document.getElementById('audioFileInput').click();
});

document.getElementById('audioFileInput').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  baseAudioName = file.name.replace(/\.[^/.]+$/, "");
  hasEditedBuffer = false;
  lastPreviewWavBlob = null;
  hideSavePreviewButton();
  setupDualRenderButtons();

  sourceCachingPromise = cacheOriginalFileInNative(file);

  const settings = getStudioSettings();
  document.getElementById('audioExportFileName').value = `${baseAudioName}_Studio3D`;
  document.getElementById('videoExportFileName').value = `${baseAudioName}_Visualizer`;
  if (!settings.defaultTitle) {
    document.getElementById('vizTitleText').value = baseAudioName;
  }

  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'playback' });
  }
  if (audioCtx.state === 'suspended') await audioCtx.resume();

  stopAudio();
  undoBufferStack = [];
  updateUndoButton();
  document.getElementById('emptyState').innerHTML = `<h3>لوڈ ہو رہا ہے...</h3><p>${file.name}</p>`;

  const arrayBuffer = await file.arrayBuffer();
  audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);

  document.getElementById('emptyState').style.display = 'none';
  document.getElementById('durTime').textContent = formatTime(audioBuffer.duration);
  pauseOffset = 0;
  zoomFactor = 1.0;
  applyZoomUI();
  updatePlayheadUI();
  updateSelectionUI();
  updateEstimatesUI();
  if (videoEngineEnabled) drawVisualizerPreviewStatic();

  openPanelInCurrentMode(studioMode === 'audio' ? activeAudioPanel : activeVideoPanel);
});

function applyZoomUI() {
  const box = document.getElementById('waveformBox');
  box.style.width = (zoomFactor * 100) + '%';
  document.getElementById('zoomLevelLabel').textContent = Math.round(zoomFactor * 100) + '%';
  if (audioBuffer) drawWaveform(audioBuffer);
}

function drawWaveform(buffer) {
  const canvas = document.getElementById('waveformCanvas');
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  if (rect.width === 0) return;
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  ctx.scale(dpr, dpr);

  const data = buffer.getChannelData(0);
  const step = Math.max(1, Math.ceil(data.length / rect.width));
  const amp = rect.height / 2;

  ctx.clearRect(0, 0, rect.width, rect.height);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(0, amp, rect.width, 1);

  ctx.fillStyle = '#3b82f6';
  for (let i = 0; i < rect.width; i++) {
    let min = 1.0, max = -1.0;
    const startIdx = Math.floor((i / rect.width) * data.length);
    for (let j = 0; j < step && (startIdx + j) < data.length; j++) {
      const datum = data[startIdx + j];
      if (datum < min) min = datum;
      if (datum > max) max = datum;
    }
    const barHeight = Math.max(2, (max - min) * amp * 0.92);
    ctx.fillRect(i, amp - barHeight / 2, 1.5, barHeight);
  }
}

// --- AUDACITY-STYLE EDITING & TRIMMING TOOLS ---
const waveformScrollWrap = document.getElementById('waveformScrollWrap');
const waveformBox = document.getElementById('waveformBox');
const selectionOverlay = document.getElementById('selectionOverlay');
const selHandleLeft = document.getElementById('selHandleLeft');
const selHandleRight = document.getElementById('selHandleRight');

document.getElementById('trimToggleBtn').addEventListener('click', (e) => {
  trimEnabled = !trimEnabled;
  e.target.classList.toggle('active', trimEnabled);
  selectionOverlay.classList.toggle('active', trimEnabled);
  document.getElementById('audacityToolbar').classList.toggle('open', trimEnabled);

  const turboBtn = document.getElementById('turboNativeRenderBtn');
  const audioBtn = document.getElementById('fullRenderBtn');
  const previewFullBtn = document.getElementById('previewFullBtn');
  const fastVidBtn = document.getElementById('fastVideoRenderBtn');
  const liveVidBtn = document.getElementById('liveVideoRecordBtn');
  const audioBadge = document.getElementById('audioTrimBadge');
  const videoBadge = document.getElementById('videoTrimBadge');

  if (trimEnabled) {
    if (turboBtn) turboBtn.textContent = "⚡ Turbo Render Selected (Fast C++ AFIR)";
    audioBtn.textContent = "💎 Studio Master Render Selected";
    previewFullBtn.textContent = "🎧 Preview Selected Part";
    fastVidBtn.textContent = "✂️ Fast Render Selected Video (MP4)";
    liveVidBtn.textContent = "🔴 Record Selected Video (Real-Time)";
    audioBadge.textContent = "Selected Part";
    videoBadge.textContent = "Selected Part";
    updateSelectionUI();
  } else {
    if (turboBtn) turboBtn.textContent = "⚡ Turbo Native Render (Fast C++ AFIR)";
    audioBtn.textContent = "💎 Studio Master Render (Exact WebAudio)";
    previewFullBtn.textContent = "🎧 Preview Full Audio";
    fastVidBtn.textContent = "⚡ Fast Offline Video Render (MP4 + Audio)";
    liveVidBtn.textContent = "🔴 Real-Time Video Capture (Universal)";
    audioBadge.textContent = "Full Audio";
    videoBadge.textContent = "Full Audio";
  }
  updateEstimatesUI();
});

document.getElementById('zoomInBtn').addEventListener('click', () => {
  zoomFactor = Math.min(16, zoomFactor * 1.6);
  applyZoomUI();
  waveformScrollWrap.scrollLeft = selStartRatio * waveformBox.getBoundingClientRect().width - 30;
});

document.getElementById('zoomOutBtn').addEventListener('click', () => {
  zoomFactor = Math.max(1, zoomFactor / 1.6);
  applyZoomUI();
});

document.getElementById('zoomResetBtn').addEventListener('click', () => {
  zoomFactor = 1.0;
  applyZoomUI();
  waveformScrollWrap.scrollLeft = 0;
});

document.getElementById('zoomSelBtn').addEventListener('click', () => {
  const span = Math.max(0.03, selEndRatio - selStartRatio);
  zoomFactor = Math.min(16, Math.max(1, 0.85 / span));
  applyZoomUI();
  waveformScrollWrap.scrollLeft = Math.max(0, (selStartRatio - 0.05) * waveformBox.getBoundingClientRect().width);
});

function pushUndoState() {
  if (!audioBuffer) return;
  if (undoBufferStack.length >= 8) undoBufferStack.shift();
  undoBufferStack.push(audioBuffer);
  updateUndoButton();
}

function updateUndoButton() {
  document.getElementById('undoEditBtn').disabled = undoBufferStack.length === 0;
}

function cloneAudioBuffer(buf) {
  const copy = audioCtx.createBuffer(buf.numberOfChannels, buf.length, buf.sampleRate);
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    copy.getChannelData(ch).set(buf.getChannelData(ch));
  }
  return copy;
}

function commitEditedBuffer(newBuf) {
  pauseAudio();
  audioBuffer = newBuf;
  hasEditedBuffer = true;
  document.getElementById('durTime').textContent = formatTime(audioBuffer.duration);
  pauseOffset = Math.min(pauseOffset, audioBuffer.duration);
  updatePlayheadUI();
  updateSelectionUI();
  updateEstimatesUI();
  drawWaveform(audioBuffer);
}

document.getElementById('trimKeepBtn').addEventListener('click', () => {
  if (!audioBuffer) return;
  const startSample = Math.floor(selStartRatio * audioBuffer.length);
  const endSample = Math.floor(selEndRatio * audioBuffer.length);
  const newLen = Math.max(100, endSample - startSample);
  if (newLen >= audioBuffer.length - 10) return;

  pushUndoState();
  const newBuf = audioCtx.createBuffer(audioBuffer.numberOfChannels, newLen, audioBuffer.sampleRate);
  for (let ch = 0; ch < audioBuffer.numberOfChannels; ch++) {
    newBuf.getChannelData(ch).set(audioBuffer.getChannelData(ch).subarray(startSample, endSample));
  }

  selStartRatio = 0;
  selEndRatio = 1;
  pauseOffset = 0;
  commitEditedBuffer(newBuf);
});

document.getElementById('cutDeleteBtn').addEventListener('click', () => {
  if (!audioBuffer) return;
  const startSample = Math.floor(selStartRatio * audioBuffer.length);
  const endSample = Math.floor(selEndRatio * audioBuffer.length);
  const cutLen = endSample - startSample;
  const newLen = audioBuffer.length - cutLen;
  if (cutLen <= 0 || newLen < 100) return alert("Poora audio delete nahi kar sakte.");

  pushUndoState();
  const newBuf = audioCtx.createBuffer(audioBuffer.numberOfChannels, newLen, audioBuffer.sampleRate);
  for (let ch = 0; ch < audioBuffer.numberOfChannels; ch++) {
    const oldData = audioBuffer.getChannelData(ch);
    const newData = newBuf.getChannelData(ch);
    newData.set(oldData.subarray(0, startSample), 0);
    newData.set(oldData.subarray(endSample), startSample);
  }

  const newCursorRatio = Math.min(0.95, startSample / newLen);
  selStartRatio = newCursorRatio;
  selEndRatio = Math.min(1, newCursorRatio + 0.05);
  pauseOffset = selStartRatio * newBuf.duration;
  commitEditedBuffer(newBuf);
});

document.getElementById('reduceVolBtn').addEventListener('click', () => {
  if (!audioBuffer) return;
  document.getElementById('reduceVolModal').classList.add('open');
});

document.getElementById('closeReduceModalBtn').addEventListener('click', () => {
  document.getElementById('reduceVolModal').classList.remove('open');
});

document.getElementById('selGainPct').addEventListener('input', (e) => {
  document.getElementById('selGainPctVal').textContent = e.target.value + '%';
});

document.getElementById('applyReduceVolBtn').addEventListener('click', () => {
  if (!audioBuffer) return;
  const gainMult = parseFloat(document.getElementById('selGainPct').value) / 100;
  const startSample = Math.floor(selStartRatio * audioBuffer.length);
  const endSample = Math.floor(selEndRatio * audioBuffer.length);
  const span = endSample - startSample;
  if (span <= 0) return;

  pushUndoState();
  const newBuf = cloneAudioBuffer(audioBuffer);
  const rampSamples = Math.min(Math.floor(span / 3), Math.floor(audioBuffer.sampleRate * 0.015));

  for (let ch = 0; ch < newBuf.numberOfChannels; ch++) {
    const data = newBuf.getChannelData(ch);
    for (let i = startSample; i < endSample; i++) {
      let env = 1.0;
      const distStart = i - startSample;
      const distEnd = endSample - 1 - i;
      if (distStart < rampSamples) env = distStart / rampSamples;
      else if (distEnd < rampSamples) env = distEnd / rampSamples;

      const appliedGain = 1.0 + (gainMult - 1.0) * env;
      data[i] = Math.max(-1, Math.min(1, data[i] * appliedGain));
    }
  }

  document.getElementById('reduceVolModal').classList.remove('open');
  commitEditedBuffer(newBuf);
});

document.getElementById('silenceBtn').addEventListener('click', () => {
  if (!audioBuffer) return;
  const startSample = Math.floor(selStartRatio * audioBuffer.length);
  const endSample = Math.floor(selEndRatio * audioBuffer.length);
  if (endSample <= startSample) return;

  pushUndoState();
  const newBuf = cloneAudioBuffer(audioBuffer);
  for (let ch = 0; ch < newBuf.numberOfChannels; ch++) {
    newBuf.getChannelData(ch).fill(0, startSample, endSample);
  }
  commitEditedBuffer(newBuf);
});

document.getElementById('fadeInBtn').addEventListener('click', () => {
  if (!audioBuffer) return;
  const startSample = Math.floor(selStartRatio * audioBuffer.length);
  const endSample = Math.floor(selEndRatio * audioBuffer.length);
  const span = endSample - startSample;
  if (span <= 10) return;

  pushUndoState();
  const newBuf = cloneAudioBuffer(audioBuffer);
  for (let ch = 0; ch < newBuf.numberOfChannels; ch++) {
    const data = newBuf.getChannelData(ch);
    for (let i = 0; i < span; i++) {
      data[startSample + i] *= (i / span);
    }
  }
  commitEditedBuffer(newBuf);
});

document.getElementById('fadeOutBtn').addEventListener('click', () => {
  if (!audioBuffer) return;
  const startSample = Math.floor(selStartRatio * audioBuffer.length);
  const endSample = Math.floor(selEndRatio * audioBuffer.length);
  const span = endSample - startSample;
  if (span <= 10) return;

  pushUndoState();
  const newBuf = cloneAudioBuffer(audioBuffer);
  for (let ch = 0; ch < newBuf.numberOfChannels; ch++) {
    const data = newBuf.getChannelData(ch);
    for (let i = 0; i < span; i++) {
      data[startSample + i] *= (1 - i / span);
    }
  }
  commitEditedBuffer(newBuf);
});

document.getElementById('undoEditBtn').addEventListener('click', () => {
  if (undoBufferStack.length === 0) return;
  const prevBuf = undoBufferStack.pop();
  updateUndoButton();
  selStartRatio = 0.1;
  selEndRatio = 0.9;
  commitEditedBuffer(prevBuf);
});

document.getElementById('playSelectionBtn').addEventListener('click', () => {
  if (!audioBuffer) return;
  const startSec = selStartRatio * audioBuffer.duration;
  const endSec = selEndRatio * audioBuffer.duration;
  pauseOffset = startSec;
  playAudio(endSec);
});

function updateSelectionUI() {
  selectionOverlay.style.left = (selStartRatio * 100) + '%';
  selectionOverlay.style.width = ((selEndRatio - selStartRatio) * 100) + '%';

  if (audioBuffer) {
    const sSec = selStartRatio * audioBuffer.duration;
    const eSec = selEndRatio * audioBuffer.duration;
    document.getElementById('selStartLabel').textContent = formatTimePrecise(sSec);
    document.getElementById('selEndLabel').textContent = formatTimePrecise(eSec);
    document.getElementById('selDurLabel').textContent = formatTimePrecise(Math.max(0, eSec - sSec));
    updateEstimatesUI();
  }
}

function getClientX(e) {
  return e.touches && e.touches.length > 0 ? e.touches[0].clientX : e.clientX;
}

function startDrag(type, e) {
  if (!trimEnabled) return;
  e.stopPropagation();
  dragType = type;
  dragStartX = getClientX(e);
  initialStartRatio = selStartRatio;
  initialEndRatio = selEndRatio;
}

selHandleLeft.addEventListener('mousedown', (e) => startDrag('left', e));
selHandleLeft.addEventListener('touchstart', (e) => startDrag('left', e), { passive: true });
selHandleRight.addEventListener('mousedown', (e) => startDrag('right', e));
selHandleRight.addEventListener('touchstart', (e) => startDrag('right', e), { passive: true });

selectionOverlay.addEventListener('mousedown', (e) => { if (e.target === selectionOverlay) startDrag('move', e); });
selectionOverlay.addEventListener('touchstart', (e) => { if (e.target === selectionOverlay) startDrag('move', e); }, { passive: true });

function onDragMove(e) {
  if (!dragType) return;
  const rect = waveformBox.getBoundingClientRect();
  const deltaRatio = (getClientX(e) - dragStartX) / rect.width;
  const minGap = 0.005 / zoomFactor;

  if (dragType === 'left') {
    selStartRatio = Math.max(0, Math.min(selEndRatio - minGap, initialStartRatio + deltaRatio));
  } else if (dragType === 'right') {
    selEndRatio = Math.min(1, Math.max(selStartRatio + minGap, initialEndRatio + deltaRatio));
  } else if (dragType === 'move') {
    const span = initialEndRatio - initialStartRatio;
    let newStart = Math.max(0, Math.min(1 - span, initialStartRatio + deltaRatio));
    selStartRatio = newStart;
    selEndRatio = newStart + span;
  }
  updateSelectionUI();
}

function endDrag() {
  if (dragType && audioBuffer) {
    pauseOffset = selStartRatio * audioBuffer.duration;
    updatePlayheadUI();
  }
  dragType = null;
}

window.addEventListener('mousemove', onDragMove);
window.addEventListener('touchmove', onDragMove, { passive: true });
window.addEventListener('mouseup', endDrag);
window.addEventListener('touchend', endDrag);

waveformBox.addEventListener('click', (e) => {
  if (!audioBuffer || dragType) return;
  const rect = e.currentTarget.getBoundingClientRect();
  const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
  pauseOffset = ratio * audioBuffer.duration;
  updatePlayheadUI();
  if (isPlaying) playAudio();
});

// --- MULTI-ALGORITHM IMPULSE GENERATOR ---
const impulseCache = new Map();

function createCustomSpaceImpulse(ctx, duration, hallWidthPct = 85, spaceType = 'hall', diffusionPct = 85) {
  const key = `${ctx.sampleRate}_${duration.toFixed(1)}_${hallWidthPct}_${spaceType}_${diffusionPct}`;
  if (impulseCache.has(key)) {
    return impulseCache.get(key);
  }

  const sampleRate = ctx.sampleRate;
  const length = Math.max(100, Math.floor(sampleRate * duration));
  const impulse = ctx.createBuffer(2, length, sampleRate);
  const leftData = impulse.getChannelData(0);
  const rightData = impulse.getChannelData(1);
  const width = Math.max(0, Math.min(1, hallWidthPct / 100));
  const density = Math.max(0.2, diffusionPct / 100);

  const decayRate = spaceType === 'room' ? 3.4 : (spaceType === 'cathedral' ? 1.8 : (spaceType === 'plate' ? 2.1 : 2.4));

  for (let i = 0; i < length; i++) {
    const n = i / length;
    const env = Math.pow(1 - n, decayRate);
    const grainGate = (density < 0.8 && Math.random() > density) ? 0.25 : 1.0;

    let noiseL = (Math.random() * 2 - 1) * env * grainGate;
    let noiseR = (Math.random() * 2 - 1) * env * grainGate;

    if (spaceType === 'shimmer') {
      const mod = 1.0 + 0.35 * Math.sin(i * 0.19) + 0.25 * Math.cos(i * 0.38);
      noiseL *= mod;
      noiseR *= mod;
    } else if (spaceType === 'spring') {
      const chirp = Math.sin(i * 0.08 * (1 - n * 0.5));
      noiseL = (noiseL * 0.65) + (chirp * env * 0.35);
      noiseR = (noiseR * 0.65) - (chirp * env * 0.35);
    }

    const mid = (noiseL + noiseR) * 0.5;
    const side = (noiseL - noiseR) * 0.5 * width;
    leftData[i] = mid + side;
    rightData[i] = mid - side;
  }

  if (impulseCache.size > 16) impulseCache.clear();
  impulseCache.set(key, impulse);
  return impulse;
}

function setRev1Type(type, skipRestart = false) {
  rev1Type = type;
  document.getElementById('rev1TypeHall').classList.toggle('active', type === 'hall');
  document.getElementById('rev1TypeRoom').classList.toggle('active', type === 'room');
  document.getElementById('rev1TypeCathedral').classList.toggle('active', type === 'cathedral');
  if (!skipRestart) rebuildLiveHallImpulse();
}

function setRev2Type(type, skipRestart = false) {
  rev2Type = type;
  ['Plate', 'Shimmer', 'Spring'].forEach(label => {
    const t = label.toLowerCase();
    const el = document.getElementById(`rev2Type${label}`);
    el.classList.toggle('active', type === t);
    el.classList.toggle('purple', type === t);
  });
  if (!skipRestart) rebuildLiveHallImpulse();
}

// --- CLEANUP PREVIOUS AUDIO NODES ---
function cleanupLiveAudio() {
  if (sourceNode) {
    try {
      sourceNode.onended = null;
      sourceNode.stop();
      sourceNode.disconnect();
    } catch (e) {}
    sourceNode = null;
  }
  if (liveGraph && liveGraph.allNodes) {
    liveGraph.allNodes.forEach(node => {
      try { node.disconnect(); } catch (e) {}
    });
  }
  liveGraph = null;
}

// --- ZERO-STUTTER STUDIO AUDIO GRAPH ---
function buildAudioGraph(ctx, inputNode, destinationNode, isOffline = false) {
  const allNodes = [];
  const track = (node) => { allNodes.push(node); return node; };

  // 1. 7-Band Noise Cleaner Filters
  const gateActive = document.getElementById('gateToggle').checked && !isBypassed;
  const hasGateCuts = gateCuts.some(v => v !== 0);
  let lastStage = inputNode;
  let gateFilters = null;

  if (gateActive && hasGateCuts) {
    gateFilters = EQ_FREQS.map((freq, idx) => {
      const f = track(ctx.createBiquadFilter());
      f.type = idx === 0 ? 'lowshelf' : (idx === EQ_FREQS.length - 1 ? 'highshelf' : 'peaking');
      f.frequency.value = freq;
      f.Q.value = 1.6;
      f.gain.value = gateCuts[idx];
      return f;
    });
    for (let i = 0; i < gateFilters.length - 1; i++) gateFilters[i].connect(gateFilters[i + 1]);
    lastStage.connect(gateFilters[0]);
    lastStage = gateFilters[gateFilters.length - 1];
  }

  // 2. 7-Band EQ
  const eqActive = document.getElementById('eqToggle').checked && !isBypassed;
  let eqNodes = null;
  if (eqActive) {
    eqNodes = EQ_FREQS.map((freq, idx) => {
      const filter = track(ctx.createBiquadFilter());
      filter.type = idx === 0 ? 'lowshelf' : (idx === EQ_FREQS.length - 1 ? 'highshelf' : 'peaking');
      filter.frequency.value = freq;
      filter.Q.value = 1.4;
      filter.gain.value = eqGains[idx];
      return filter;
    });
    for (let i = 0; i < eqNodes.length - 1; i++) eqNodes[i].connect(eqNodes[i + 1]);
    lastStage.connect(eqNodes[0]);
    lastStage = eqNodes[eqNodes.length - 1];
  }

  // 3. Vocal Compressor
  const compressor = track(ctx.createDynamicsCompressor());
  const compAmt = eqActive ? parseFloat(document.getElementById('compAmount').value) / 100 : 0;
  compressor.threshold.value = -24 * compAmt;
  compressor.knee.value = 12;
  compressor.ratio.value = 1 + (compAmt * 5);
  compressor.attack.value = 0.005;
  compressor.release.value = 0.15;
  lastStage.connect(compressor);

  // 4. 3D Spatial Stereo Width
  const revMasterActive = document.getElementById('revToggle').checked && !isBypassed;
  const widthFactor = revMasterActive ? parseFloat(document.getElementById('spatialWidth').value) / 100 : 1.0;

  const splitter = track(ctx.createChannelSplitter(2));
  const merger = track(ctx.createChannelMerger(2));
  compressor.connect(splitter);

  const midGain = track(ctx.createGain());
  midGain.gain.value = 0.5;
  const sideGain = track(ctx.createGain());
  sideGain.gain.value = 0.5 * widthFactor;
  const invR = track(ctx.createGain());
  invR.gain.value = -1;

  splitter.connect(midGain, 0);
  splitter.connect(midGain, 1);
  splitter.connect(sideGain, 0);
  splitter.connect(invR, 1);
  invR.connect(sideGain);

  const invSide = track(ctx.createGain());
  invSide.gain.value = -1;
  sideGain.connect(invSide);

  midGain.connect(merger, 0, 0);
  sideGain.connect(merger, 0, 0);
  midGain.connect(merger, 0, 1);
  invSide.connect(merger, 0, 1);

  const dryGain = track(ctx.createGain());
  dryGain.gain.value = 1.0;
  merger.connect(dryGain);

  const masterGain = track(ctx.createGain());
  masterGain.gain.value = parseFloat(document.getElementById('masterGain').value);
  dryGain.connect(masterGain);

  // 5. BANDLAB MULTI-LAYER REVERB RACK
  const rev1On = revMasterActive && document.getElementById('rev1Toggle').checked && parseFloat(document.getElementById('revMix').value) > 0;
  const rev2On = revMasterActive && document.getElementById('rev2Toggle').checked && parseFloat(document.getElementById('rev2Mix').value) > 0;
  const earlyVal = parseFloat(document.getElementById('earlyRef').value);

  let preDelay = null, convolver1 = null, rev1Gain = null, convolver2 = null, rev2Gain = null, shimmerBoost = null, earlyGain = null, revBus = null, revLowCut = null, revTargetFilter = null, revHighCut = null;

  if (revMasterActive && (rev1On || rev2On || earlyVal > 0)) {
    preDelay = track(ctx.createDelay(0.5));
    preDelay.delayTime.value = parseFloat(document.getElementById('revPredelay').value) / 1000;
    merger.connect(preDelay);

    const hallWidthPct = parseFloat(document.getElementById('hallWidth').value);
    const diffusionPct = parseFloat(document.getElementById('revDiffusion').value);

    revBus = track(ctx.createGain());
    const duckAmt = parseFloat(document.getElementById('revDucking').value) / 100;
    revBus.gain.value = 1.0 - (duckAmt * 0.35);

    if (rev1On) {
      convolver1 = track(ctx.createConvolver());
      const decay1Sec = parseFloat(document.getElementById('revDecay').value);
      convolver1.buffer = createCustomSpaceImpulse(ctx, decay1Sec, hallWidthPct, rev1Type, diffusionPct);
      rev1Gain = track(ctx.createGain());
      rev1Gain.gain.value = (parseFloat(document.getElementById('revMix').value) / 100) * 1.35;
      preDelay.connect(convolver1);
      convolver1.connect(rev1Gain);
      rev1Gain.connect(revBus);
    }

    if (rev2On) {
      convolver2 = track(ctx.createConvolver());
      const decay2Sec = parseFloat(document.getElementById('rev2Decay').value);
      convolver2.buffer = createCustomSpaceImpulse(ctx, decay2Sec, hallWidthPct, rev2Type, diffusionPct);
      shimmerBoost = track(ctx.createBiquadFilter());
      shimmerBoost.type = 'highshelf';
      shimmerBoost.frequency.value = 3800;
      shimmerBoost.gain.value = rev2Type === 'shimmer' ? 7.5 : 0;
      rev2Gain = track(ctx.createGain());
      rev2Gain.gain.value = (parseFloat(document.getElementById('rev2Mix').value) / 100) * 1.25;
      preDelay.connect(convolver2);
      convolver2.connect(shimmerBoost);
      shimmerBoost.connect(rev2Gain);
      rev2Gain.connect(revBus);
    }

    if (earlyVal > 0) {
      const earlyDelay = track(ctx.createDelay(0.1));
      earlyDelay.delayTime.value = 0.018;
      earlyGain = track(ctx.createGain());
      earlyGain.gain.value = (earlyVal / 100) * 0.45;
      merger.connect(earlyDelay);
      earlyDelay.connect(earlyGain);
      earlyGain.connect(revBus);
    }

    revLowCut = track(ctx.createBiquadFilter());
    revLowCut.type = 'highpass';
    revLowCut.frequency.value = parseFloat(document.getElementById('revLowCut').value);

    revTargetFilter = track(ctx.createBiquadFilter());
    revTargetFilter.type = 'peaking';
    revTargetFilter.frequency.value = parseFloat(document.getElementById('revTargetFreq').value);
    revTargetFilter.Q.value = 1.2;
    revTargetFilter.gain.value = parseFloat(document.getElementById('revTargetGain').value);

    revHighCut = track(ctx.createBiquadFilter());
    revHighCut.type = 'lowpass';
    revHighCut.frequency.value = parseFloat(document.getElementById('revHighCut').value);

    revBus.connect(revLowCut);
    revLowCut.connect(revTargetFilter);
    revTargetFilter.connect(revHighCut);
    revHighCut.connect(masterGain);
  }

  // 6. Echo + Dedicated Frequency Target
  const echoActive = document.getElementById('echoToggle').checked && !isBypassed && parseFloat(document.getElementById('echoMix').value) > 0;
  let delayL = null, delayR = null, fbL = null, fbR = null, echoLowCut = null, echoTargetFilter = null, echoHighCut = null, echoWet = null;

  if (echoActive) {
    const delayTimeSec = parseFloat(document.getElementById('echoTime').value) / 1000;
    const feedbackVal = parseFloat(document.getElementById('echoFeedback').value) / 100;
    const echoMixVal = parseFloat(document.getElementById('echoMix').value) / 100;

    echoLowCut = track(ctx.createBiquadFilter());
    echoLowCut.type = 'highpass';
    echoLowCut.frequency.value = parseFloat(document.getElementById('echoLowCut').value);

    echoTargetFilter = track(ctx.createBiquadFilter());
    echoTargetFilter.type = 'peaking';
    echoTargetFilter.frequency.value = parseFloat(document.getElementById('echoTargetFreq').value);
    echoTargetFilter.Q.value = 1.2;
    echoTargetFilter.gain.value = parseFloat(document.getElementById('echoTargetGain').value);

    echoHighCut = track(ctx.createBiquadFilter());
    echoHighCut.type = 'lowpass';
    echoHighCut.frequency.value = parseFloat(document.getElementById('echoTone').value);

    echoWet = track(ctx.createGain());
    echoWet.gain.value = echoMixVal;

    delayL = track(ctx.createDelay(2.0));
    delayR = track(ctx.createDelay(2.0));
    delayL.delayTime.value = delayTimeSec;
    delayR.delayTime.value = delayTimeSec;

    fbL = track(ctx.createGain());
    fbR = track(ctx.createGain());
    fbL.gain.value = feedbackVal;
    fbR.gain.value = feedbackVal;

    const echoMerger = track(ctx.createChannelMerger(2));

    merger.connect(echoLowCut);
    echoLowCut.connect(echoTargetFilter);
    echoTargetFilter.connect(echoHighCut);

    if (echoMode === 'pingpong') {
      echoHighCut.connect(delayL);
      delayL.connect(echoMerger, 0, 0);
      delayL.connect(fbL);
      fbL.connect(delayR);

      delayR.connect(echoMerger, 0, 1);
      delayR.connect(fbR);
      fbR.connect(delayL);
    } else {
      echoHighCut.connect(delayL);
      echoHighCut.connect(delayR);
      delayL.connect(fbL);
      fbL.connect(delayL);
      delayR.connect(fbR);
      fbR.connect(delayR);
      delayL.connect(echoMerger, 0, 0);
      delayR.connect(echoMerger, 0, 1);
    }

    echoMerger.connect(echoWet);
    echoWet.connect(masterGain);
  }

  // 7. Master Limiter & Destination
  const limiterOn = document.getElementById('limiterToggle').checked && !isBypassed;
  const limiter = track(ctx.createDynamicsCompressor());
  limiter.threshold.value = limiterOn ? -1.0 : 0.0;
  limiter.knee.value = 0;
  limiter.ratio.value = limiterOn ? 20 : 1;
  limiter.attack.value = 0.001;
  limiter.release.value = 0.05;

  masterGain.connect(limiter);

  let analyser = null;
  if (!isOffline && studioMode === 'video' && videoEngineEnabled) {
    analyser = track(ctx.createAnalyser());
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.82;
    limiter.connect(analyser);
    analyser.connect(destinationNode);
  } else {
    limiter.connect(destinationNode);
  }

  return {
    allNodes,
    gateFilters,
    eqNodes, compressor, sideGain, preDelay,
    convolver1, rev1Gain, convolver2, rev2Gain, shimmerBoost, earlyGain, revBus,
    revLowCut, revTargetFilter, revHighCut,
    delayL, delayR, fbL, fbR,
    echoLowCut, echoTargetFilter, echoHighCut, echoWet,
    masterGain, analyser, limiter
  };
}

// --- AUTO-SILENCE GATE + AUTO-NORMALIZE FOR RENDERED BUFFER ---
function postProcessRenderedBuffer(buffer) {
  const gateActive = document.getElementById('gateToggle').checked && !isBypassed;
  const gateThreshDb = parseFloat(document.getElementById('autoGateThresh').value);

  if (gateActive && gateThreshDb > -80) {
    const threshLin = Math.pow(10, gateThreshDb / 20);
    const sr = buffer.sampleRate;
    const attackStep = 1 / (sr * 0.005);
    const releaseStep = 1 / (sr * 0.09);

    for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
      const data = buffer.getChannelData(ch);
      let env = 0;
      let gateGain = 1;
      for (let i = 0; i < data.length; i++) {
        const abs = Math.abs(data[i]);
        env = abs > env ? (0.95 * env + 0.05 * abs) : (0.9992 * env + 0.0008 * abs);
        if (env >= threshLin) {
          gateGain = Math.min(1, gateGain + attackStep);
        } else {
          gateGain = Math.max(0.03, gateGain - releaseStep);
        }
        data[i] *= gateGain;
      }
    }
  }

  if (document.getElementById('autoNormalizeToggle').checked && !isBypassed) {
    const targetDb = parseFloat(document.getElementById('normTargetDb').value);
    const targetLinear = Math.pow(10, targetDb / 20);

    let peak = 0;
    for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < data.length; i++) {
        const abs = Math.abs(data[i]);
        if (abs > peak) peak = abs;
      }
    }

    if (peak > 0.0001) {
      const gainFactor = targetLinear / peak;
      for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
        const data = buffer.getChannelData(ch);
        for (let i = 0; i < data.length; i++) {
          data[i] = Math.max(-1, Math.min(1, data[i] * gainFactor));
        }
      }
    }
  }
  return buffer;
}

// --- 100% RELIABLE ZERO-STUTTER TRANSPORT CONTROLS ---
async function playAudio(stopAtSec = null, extraDest = null) {
  if (!audioBuffer) return;

  try {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'playback' });
    }
    if (audioCtx.state !== 'running') {
      await audioCtx.resume();
    }
  } catch (err) {
    console.warn("AudioContext resume retry:", err);
  }

  const currentSession = ++playSessionId;
  cleanupLiveAudio();

  const newSource = audioCtx.createBufferSource();
  newSource.buffer = audioBuffer;
  sourceNode = newSource;

  liveGraph = buildAudioGraph(audioCtx, newSource, audioCtx.destination, false);
  if (extraDest) liveGraph.limiter.connect(extraDest);

  if (pauseOffset >= audioBuffer.duration - 0.04 || pauseOffset < 0) {
    pauseOffset = 0;
  }

  playStopAt = stopAtSec;
  startTime = audioCtx.currentTime - pauseOffset;

  if (stopAtSec !== null && stopAtSec > pauseOffset) {
    newSource.start(0, pauseOffset, stopAtSec - pauseOffset);
  } else {
    newSource.start(0, pauseOffset);
  }

  isPlaying = true;
  document.getElementById('playPauseBtn').textContent = '⏸';

  newSource.onended = () => {
    if (currentSession !== playSessionId || !isPlaying) return;
    const cur = audioCtx.currentTime - startTime;
    if (playStopAt !== null && cur >= playStopAt - 0.06) {
      pauseAudio();
      pauseOffset = selStartRatio * audioBuffer.duration;
      updatePlayheadUI();
    } else if (cur >= audioBuffer.duration - 0.06) {
      stopAudio();
    }
  };

  cancelAnimationFrame(animFrameId);
  lastUiFrameTs = 0;
  trackProgress();
}

function pauseAudio() {
  playSessionId++;
  if (isPlaying && audioCtx) {
    pauseOffset = Math.min(audioBuffer ? audioBuffer.duration : 0, Math.max(0, audioCtx.currentTime - startTime));
  }
  cleanupLiveAudio();
  isPlaying = false;
  playStopAt = null;
  document.getElementById('playPauseBtn').textContent = '▶';
  cancelAnimationFrame(animFrameId);
  if (typeof activeMediaRecorder !== 'undefined' && activeMediaRecorder && activeMediaRecorder.state === 'recording') {
    activeMediaRecorder.stop();
  }
}

function stopAudio() {
  playSessionId++;
  cleanupLiveAudio();
  isPlaying = false;
  playStopAt = null;
  pauseOffset = 0;
  document.getElementById('playPauseBtn').textContent = '▶';
  cancelAnimationFrame(animFrameId);
  updatePlayheadUI();
  if (videoEngineEnabled) drawVisualizerPreviewStatic();
  if (typeof activeMediaRecorder !== 'undefined' && activeMediaRecorder && activeMediaRecorder.state === 'recording') {
    activeMediaRecorder.stop();
  }
}

function trackProgress(nowTs = 0) {
  if (!isPlaying) return;
  if (nowTs - lastUiFrameTs >= 38) {
    lastUiFrameTs = nowTs;
    pauseOffset = audioCtx.currentTime - startTime;
    updatePlayheadUI();

    if (studioMode === 'video' && videoEngineEnabled && liveGraph && liveGraph.analyser) {
      liveGraph.analyser.getByteFrequencyData(liveFreqData);
      const canvas = document.getElementById('vizPreviewCanvas');
      renderVisualizerFrame(canvas.getContext('2d'), canvas.width, canvas.height, liveFreqData, audioCtx.currentTime);
    }
  }
  animFrameId = requestAnimationFrame(trackProgress);
}

function updatePlayheadUI() {
  if (!audioBuffer) return;
  const pct = Math.min(100, (pauseOffset / audioBuffer.duration) * 100);
  document.getElementById('playhead').style.left = pct + '%';
  document.getElementById('curTime').textContent = formatTime(pauseOffset);
}

document.getElementById('playPauseBtn').addEventListener('click', () => {
  if (!audioBuffer) return;
  if (isPlaying) pauseAudio();
  else playAudio();
});

document.getElementById('stopBtn').addEventListener('click', stopAudio);

document.getElementById('bypassBtn').addEventListener('click', (e) => {
  isBypassed = !isBypassed;
  e.target.classList.toggle('active', isBypassed);
  e.target.textContent = isBypassed ? 'A/B Off' : 'A/B';
  if (isPlaying) playAudio();
});

// --- LIVE SLIDER LISTENERS ---
function bindLiveParam(id, valId, suffix, callback, formatFn = null) {
  document.getElementById(id).addEventListener('input', (e) => {
    const v = parseFloat(e.target.value);
    if (valId) document.getElementById(valId).textContent = formatFn ? formatFn(v) : (v + suffix);
    if (liveGraph && !isBypassed) callback(v);
  });
}

bindLiveParam('masterGain', 'masterGainVal', '%', v => {
  if (liveGraph) liveGraph.masterGain.gain.value = v;
}, v => Math.round(v * 100) + '%');

bindLiveParam('normTargetDb', 'normTargetDbVal', ' dB', () => {}, v => {
  const pct = Math.round(Math.pow(10, v / 20) * 100);
  return `${v.toFixed(1)} dB (${pct}%)`;
});

document.getElementById('autoNormalizeToggle').addEventListener('change', (e) => {
  document.getElementById('normTargetGroup').style.opacity = e.target.checked ? '1' : '0.45';
});

document.getElementById('limiterToggle').addEventListener('change', (e) => {
  const isOn = e.target.checked;
  document.getElementById('limiterStatusText').textContent = isOn ? 'ON' : 'OFF';
  if (liveGraph) {
    liveGraph.limiter.threshold.value = isOn ? -1.0 : 0.0;
    liveGraph.limiter.ratio.value = isOn ? 20 : 1;
  }
});

bindLiveParam('compAmount', 'compVal', '%', v => {
  const amt = v / 100;
  liveGraph.compressor.threshold.value = -24 * amt;
  liveGraph.compressor.ratio.value = 1 + (amt * 5);
});

bindLiveParam('autoGateThresh', 'autoGateThreshVal', ' dB', () => {}, v => v <= -80 ? 'Off (-80 dB)' : `${v} dB`);

bindLiveParam('spatialWidth', 'widthVal', '%', v => { liveGraph.sideGain.gain.value = 0.5 * (v / 100); });
bindLiveParam('revPredelay', 'predelayVal', 'ms', v => { if (liveGraph.preDelay) liveGraph.preDelay.delayTime.value = v / 1000; });
bindLiveParam('earlyRef', 'earlyRefVal', '%', v => {
  const active = document.getElementById('revToggle').checked;
  if (liveGraph.earlyGain) liveGraph.earlyGain.gain.value = active ? (v / 100) * 0.45 : 0;
  else if (isPlaying) playAudio();
});
bindLiveParam('revDucking', 'revDuckingVal', '%', v => {
  if (liveGraph.revBus) liveGraph.revBus.gain.value = 1.0 - ((v / 100) * 0.35);
});

bindLiveParam('revMix', 'revMixVal', '%', v => {
  const active = document.getElementById('revToggle').checked && document.getElementById('rev1Toggle').checked;
  if (liveGraph.rev1Gain) liveGraph.rev1Gain.gain.value = active ? (v / 100) * 1.35 : 0;
  else if (isPlaying && v > 0) playAudio();
});

bindLiveParam('rev2Mix', 'rev2MixVal', '%', v => {
  const active = document.getElementById('revToggle').checked && document.getElementById('rev2Toggle').checked;
  if (liveGraph.rev2Gain) liveGraph.rev2Gain.gain.value = active ? (v / 100) * 1.25 : 0;
  else if (isPlaying && v > 0) playAudio();
});

bindLiveParam('revTargetFreq', 'revTargetFreqVal', ' Hz', v => { if (liveGraph.revTargetFilter) liveGraph.revTargetFilter.frequency.value = v; });
bindLiveParam('revTargetGain', 'revTargetGainVal', ' dB', v => { if (liveGraph.revTargetFilter) liveGraph.revTargetFilter.gain.value = v; }, v => (v > 0 ? `+${v.toFixed(1)}` : v.toFixed(1)) + ' dB');
bindLiveParam('revLowCut', 'revLowCutVal', ' Hz', v => { if (liveGraph.revLowCut) liveGraph.revLowCut.frequency.value = v; });
bindLiveParam('revHighCut', 'revHighCutVal', ' Hz', v => { if (liveGraph.revHighCut) liveGraph.revHighCut.frequency.value = v; });

function rebuildLiveHallImpulse() {
  const decay1 = parseFloat(document.getElementById('revDecay').value);
  const decay2 = parseFloat(document.getElementById('rev2Decay').value);
  const hallW = parseFloat(document.getElementById('hallWidth').value);
  const diff = parseFloat(document.getElementById('revDiffusion').value);

  document.getElementById('decayVal').textContent = decay1.toFixed(1) + 's';
  document.getElementById('rev2DecayVal').textContent = decay2.toFixed(1) + 's';
  document.getElementById('hallWidthVal').textContent = hallW + '%';
  document.getElementById('revDiffusionVal').textContent = diff + '%';

  if (liveGraph && audioCtx) {
    if (liveGraph.convolver1) liveGraph.convolver1.buffer = createCustomSpaceImpulse(audioCtx, decay1, hallW, rev1Type, diff);
    if (liveGraph.convolver2) liveGraph.convolver2.buffer = createCustomSpaceImpulse(audioCtx, decay2, hallW, rev2Type, diff);
    if (liveGraph.shimmerBoost) liveGraph.shimmerBoost.gain.value = rev2Type === 'shimmer' ? 7.5 : 0;
  }
}

['revDecay', 'rev2Decay', 'hallWidth', 'revDiffusion'].forEach(id => {
  document.getElementById(id).addEventListener('input', () => {
    document.getElementById('decayVal').textContent = parseFloat(document.getElementById('revDecay').value).toFixed(1) + 's';
    document.getElementById('rev2DecayVal').textContent = parseFloat(document.getElementById('rev2Decay').value).toFixed(1) + 's';
    document.getElementById('hallWidthVal').textContent = document.getElementById('hallWidth').value + '%';
    document.getElementById('revDiffusionVal').textContent = document.getElementById('revDiffusion').value + '%';
  });
  document.getElementById(id).addEventListener('change', rebuildLiveHallImpulse);
});

bindLiveParam('echoTime', 'delayTimeVal', 'ms', v => {
  if (liveGraph.delayL) liveGraph.delayL.delayTime.value = v / 1000;
  if (liveGraph.delayR) liveGraph.delayR.delayTime.value = v / 1000;
});
bindLiveParam('echoFeedback', 'feedbackVal', '%', v => {
  if (liveGraph.fbL) liveGraph.fbL.gain.value = v / 100;
  if (liveGraph.fbR) liveGraph.fbR.gain.value = v / 100;
});
bindLiveParam('echoTargetFreq', 'echoTargetFreqVal', ' Hz', v => { if (liveGraph.echoTargetFilter) liveGraph.echoTargetFilter.frequency.value = v; });
bindLiveParam('echoTargetGain', 'echoTargetGainVal', ' dB', v => { if (liveGraph.echoTargetFilter) liveGraph.echoTargetFilter.gain.value = v; }, v => (v > 0 ? `+${v.toFixed(1)}` : v.toFixed(1)) + ' dB');
bindLiveParam('echoLowCut', 'echoLowCutVal', ' Hz', v => { if (liveGraph.echoLowCut) liveGraph.echoLowCut.frequency.value = v; });
bindLiveParam('echoTone', 'echoToneVal', ' Hz', v => { if (liveGraph.echoHighCut) liveGraph.echoHighCut.frequency.value = v; });
bindLiveParam('echoMix', 'echoMixVal', '%', v => {
  if (liveGraph.echoWet) liveGraph.echoWet.gain.value = document.getElementById('echoToggle').checked ? (v / 100) : 0;
  else if (isPlaying && v > 0) playAudio();
});

['eqToggle', 'gateToggle', 'revToggle', 'rev1Toggle', 'rev2Toggle', 'echoToggle'].forEach(id => {
  document.getElementById(id).addEventListener('change', () => {
    updateDockIndicators();
    if (isPlaying) playAudio();
  });
});

function setEchoMode(mode) {
  echoMode = mode;
  document.getElementById('modePingPong').classList.toggle('active', mode === 'pingpong');
  document.getElementById('modeClassic').classList.toggle('active', mode === 'classic');
  if (isPlaying) playAudio();
}

function setExportFormat(fmt) {
  exportFormat = fmt;
  ['fmtMp332', 'fmtMp364', 'fmtMp3Std', 'fmtMp3High', 'fmtWav'].forEach(id => {
    document.getElementById(id).classList.remove('active');
  });
  const map = { mp3_32: 'fmtMp332', mp3_64: 'fmtMp364', mp3_128: 'fmtMp3Std', mp3_320: 'fmtMp3High', wav: 'fmtWav' };
  if (map[fmt]) document.getElementById(map[fmt]).classList.add('active');
  updateEstimatesUI();
}

function getTargetRange() {
  if (trimEnabled) {
    const s = selStartRatio * audioBuffer.duration;
    const e = selEndRatio * audioBuffer.duration;
    return { startSec: s, durationSec: Math.max(0.3, e - s), isTrimmed: true };
  }
  return { startSec: 0, durationSec: audioBuffer.duration, isTrimmed: false };
}

function sanitizeFileName(raw, fallback) {
  const clean = (raw || "").trim().replace(/[\/:*?"<>|]/g, "_");
  return clean || fallback;
}

// --- INSTANT "SAVE READY PREVIEW" BUTTON ---
function showSavePreviewButton() {
  let btn = document.getElementById('saveReadyPreviewBtn');
  if (!btn) {
    const player = document.getElementById('previewAudioPlayer');
    btn = document.createElement('button');
    btn.id = 'saveReadyPreviewBtn';
    btn.type = 'button';
    btn.className = 'btn';
    btn.style.cssText = 'width:100%; margin-top:6px; background:linear-gradient(135deg,#10b981,#059669); color:#fff; font-weight:700; padding:9px 12px; border-radius:10px; border:none; cursor:pointer;';
    btn.textContent = '💾 Save Ready Preview to Folder (Instant)';
    btn.addEventListener('click', async () => {
      if (!lastPreviewWavBlob) return alert("Pehle koi preview render karein.");
      const outBase = sanitizeFileName(document.getElementById('audioExportFileName').value, `${baseAudioName}_Preview`);
      const kbpsMap = { mp3_32: 32, mp3_64: 64, mp3_128: 128, mp3_320: 320 };
      const kbps = kbpsMap[exportFormat] || 320;
      const isWav = (exportFormat === 'wav');
      const targetName = isWav ? `${outBase}_Preview.wav` : `${outBase}_Preview.mp3`;
      const mimeType = isWav ? 'audio/wav' : 'audio/mpeg';

      if (window.AndroidNativeSaver && typeof window.AndroidNativeSaver.finishAndSave === 'function') {
        btn.textContent = '⏳ Saving Ready Preview...';
        btn.disabled = true;
        await streamWavToNativeFFmpeg(lastPreviewWavBlob, targetName, isWav ? 'wav' : 'mp3', kbps, mimeType);
        btn.textContent = '💾 Save Ready Preview to Folder (Instant)';
        btn.disabled = false;
      } else {
        await triggerDownload(lastPreviewWavBlob, `${outBase}_Preview.wav`);
      }
    });
    player.parentNode.insertBefore(btn, player.nextSibling);
  }
  btn.style.display = 'block';
}

function hideSavePreviewButton() {
  const btn = document.getElementById('saveReadyPreviewBtn');
  if (btn) btn.style.display = 'none';
}

// --- SYNTHESIZE COMBINED IMPULSE WAV FOR TURBO NATIVE AFIR CONVOLUTION ---
async function buildCombinedImpulseWavBlob() {
  const revMasterActive = document.getElementById('revToggle').checked && !isBypassed;
  if (!revMasterActive) return { blob: null, wetGain: 0 };

  const rev1On = document.getElementById('rev1Toggle').checked && parseFloat(document.getElementById('revMix').value) > 0;
  const rev2On = document.getElementById('rev2Toggle').checked && parseFloat(document.getElementById('rev2Mix').value) > 0;
  const earlyVal = parseFloat(document.getElementById('earlyRef').value);
  if (!rev1On && !rev2On && earlyVal <= 0) return { blob: null, wetGain: 0 };

  const sr = 44100;
  const decay1 = parseFloat(document.getElementById('revDecay').value);
  const decay2 = parseFloat(document.getElementById('rev2Decay').value);
  const preDelaySec = parseFloat(document.getElementById('revPredelay').value) / 1000;
  const maxDur = Math.min(3.5, Math.max(rev1On ? decay1 : 0.3, rev2On ? decay2 : 0.3) + preDelaySec + 0.15);
  const totalFrames = Math.ceil(maxDur * sr);

  const irCtx = new OfflineAudioContext(2, totalFrames, sr);
  const impulseInput = irCtx.createBufferSource();
  const dirac = irCtx.createBuffer(2, 4, sr);
  dirac.getChannelData(0)[0] = 1.0;
  dirac.getChannelData(1)[0] = 1.0;
  impulseInput.buffer = dirac;

  const hallWidthPct = parseFloat(document.getElementById('hallWidth').value);
  const diffusionPct = parseFloat(document.getElementById('revDiffusion').value);

  const preDelay = irCtx.createDelay(0.5);
  preDelay.delayTime.value = preDelaySec;
  impulseInput.connect(preDelay);

  const revBus = irCtx.createGain();
  const duckAmt = parseFloat(document.getElementById('revDucking').value) / 100;
  revBus.gain.value = 1.0 - (duckAmt * 0.35);

  if (rev1On) {
    const c1 = irCtx.createConvolver();
    c1.buffer = createCustomSpaceImpulse(irCtx, decay1, hallWidthPct, rev1Type, diffusionPct);
    const g1 = irCtx.createGain();
    g1.gain.value = (parseFloat(document.getElementById('revMix').value) / 100) * 1.35;
    preDelay.connect(c1);
    c1.connect(g1);
    g1.connect(revBus);
  }

  if (rev2On) {
    const c2 = irCtx.createConvolver();
    c2.buffer = createCustomSpaceImpulse(irCtx, decay2, hallWidthPct, rev2Type, diffusionPct);
    const shimmer = irCtx.createBiquadFilter();
    shimmer.type = 'highshelf';
    shimmer.frequency.value = 3800;
    shimmer.gain.value = rev2Type === 'shimmer' ? 7.5 : 0;
    const g2 = irCtx.createGain();
    g2.gain.value = (parseFloat(document.getElementById('rev2Mix').value) / 100) * 1.25;
    preDelay.connect(c2);
    c2.connect(shimmer);
    shimmer.connect(g2);
    g2.connect(revBus);
  }

  if (earlyVal > 0) {
    const ed = irCtx.createDelay(0.1);
    ed.delayTime.value = 0.018;
    const eg = irCtx.createGain();
    eg.gain.value = (earlyVal / 100) * 0.45;
    impulseInput.connect(ed);
    ed.connect(eg);
    eg.connect(revBus);
  }

  const lowCut = irCtx.createBiquadFilter();
  lowCut.type = 'highpass';
  lowCut.frequency.value = parseFloat(document.getElementById('revLowCut').value);

  const targetFilter = irCtx.createBiquadFilter();
  targetFilter.type = 'peaking';
  targetFilter.frequency.value = parseFloat(document.getElementById('revTargetFreq').value);
  targetFilter.Q.value = 1.2;
  targetFilter.gain.value = parseFloat(document.getElementById('revTargetGain').value);

  const highCut = irCtx.createBiquadFilter();
  highCut.type = 'lowpass';
  highCut.frequency.value = parseFloat(document.getElementById('revHighCut').value);

  revBus.connect(lowCut);
  lowCut.connect(targetFilter);
  targetFilter.connect(highCut);
  highCut.connect(irCtx.destination);

  impulseInput.start(0);
  const irRendered = await irCtx.startRendering();
  return { blob: audioBufferToWavBlob(irRendered), wetGain: 1.0 };
}

// --- BUILD PRE & POST FFMPEG FILTERS FOR TURBO NATIVE AFIR ---
function buildTurboNativeFilterParts() {
  if (isBypassed) return { preFilter: "", postFilter: "" };
  const pre = [];
  const post = [];

  // 1. Noise Cleaner
  if (document.getElementById('gateToggle').checked) {
    const autoThresh = parseFloat(document.getElementById('autoGateThresh').value);
    if (autoThresh > -80) {
      const nr = Math.min(35, Math.max(6, Math.round((autoThresh + 80) * 0.8)));
      pre.push(`afftdn=nr=${nr}:nf=-50`);
    }
    EQ_FREQS.forEach((freq, idx) => {
      if (gateCuts[idx] !== 0) pre.push(`equalizer=f=${freq}:t=q:w=1.6:g=${gateCuts[idx]}`);
    });
  }

  // 2. 7-Band EQ + Compressor
  if (document.getElementById('eqToggle').checked) {
    EQ_FREQS.forEach((freq, idx) => {
      if (eqGains[idx] !== 0) pre.push(`equalizer=f=${freq}:t=q:w=1.4:g=${eqGains[idx]}`);
    });
    const compAmt = parseFloat(document.getElementById('compAmount').value) / 100;
    if (compAmt > 0.05) {
      const ratio = (1 + compAmt * 5).toFixed(2);
      const thresh = Math.max(-24, Math.round(-24 * compAmt));
      pre.push(`acompressor=threshold=${thresh}dB:ratio=${ratio}:attack=5:release=150`);
    }
  }

  // 3. Stereo Width
  if (document.getElementById('revToggle').checked) {
    const widthPct = parseFloat(document.getElementById('spatialWidth').value);
    if (widthPct !== 100) {
      pre.push(`extrastereo=m=${(widthPct / 100).toFixed(2)}`);
    }
  }

  // 4. Echo Delay (Post-Reverb Mix)
  const echoActive = document.getElementById('echoToggle').checked && parseFloat(document.getElementById('echoMix').value) > 0;
  if (echoActive) {
    const delayMs = Math.max(40, Math.round(parseFloat(document.getElementById('echoTime').value)));
    const fb = Math.min(0.85, parseFloat(document.getElementById('echoFeedback').value) / 100);
    const wet = Math.min(0.85, (parseFloat(document.getElementById('echoMix').value) / 100) * 0.85);
    const tap1 = wet;
    const tap2 = wet * fb;
    const tap3 = wet * fb * fb;
    post.push(`aecho=0.9:0.88:${delayMs}|${delayMs * 2}|${delayMs * 3}:${tap1.toFixed(2)}|${tap2.toFixed(2)}|${tap3.toFixed(2)}`);
  }

  // 5. Master Gain & Auto-Normalize / Limiter
  const mGain = parseFloat(document.getElementById('masterGain').value);
  if (mGain !== 1.0) post.push(`volume=${mGain.toFixed(2)}`);
  if (document.getElementById('autoNormalizeToggle').checked) {
    post.push(`dynaudnorm=f=150:g=15:p=0.92`);
  } else if (document.getElementById('limiterToggle').checked) {
    post.push(`alimiter=limit=0.95:attack=5:release=50`);
  }

  return { preFilter: pre.join(','), postFilter: post.join(',') };
}

// --- AUDIO RENDER UI STATE ---
function setRenderUIState(isRendering, pct = 0, text = "") {
  const wrap = document.getElementById('renderProgressWrap');
  const fill = document.getElementById('renderProgressFill');
  const status = document.getElementById('renderStatus');
  const cancelBtn = document.getElementById('cancelRenderBtn');

  const turboBtn = document.getElementById('turboNativeRenderBtn');
  if (turboBtn) turboBtn.disabled = isRendering;
  document.getElementById('previewShortBtn').disabled = isRendering;
  document.getElementById('previewFullBtn').disabled = isRendering;
  document.getElementById('fullRenderBtn').disabled = isRendering;

  if (isRendering) {
    wrap.style.display = 'block';
    cancelBtn.style.display = 'inline-flex';
    fill.style.width = pct + '%';
    status.textContent = text;
  } else {
    cancelBtn.style.display = 'none';
    if (activeRenderTimer) { clearInterval(activeRenderTimer); activeRenderTimer = null; }
    if (text) {
      wrap.style.display = 'block';
      fill.style.width = pct + '%';
      status.textContent = text;
    } else {
      wrap.style.display = 'none';
    }
  }
}

document.getElementById('cancelRenderBtn').addEventListener('click', () => {
  renderCancelled = true;
  if (activeWorker) { activeWorker.terminate(); activeWorker = null; }
  document.getElementById('previewBadge').textContent = "Cancelled";
  setRenderUIState(false, 0, "🛑 Audio rendering cancelled.");
});

async function renderOfflineSegment(startSec, durationSec) {
  const sampleRate = Math.min(44100, audioBuffer.sampleRate);
  const isFull = (startSec === 0 && durationSec >= audioBuffer.duration - 0.01);
  const tail = isFull ? 1.5 : 0.7;
  const totalFrames = Math.ceil((durationSec + tail) * sampleRate);

  const offlineCtx = new OfflineAudioContext(2, totalFrames, sampleRate);
  const offlineSource = offlineCtx.createBufferSource();
  offlineSource.buffer = audioBuffer;

  buildAudioGraph(offlineCtx, offlineSource, offlineCtx.destination, true);
  offlineSource.start(0, startSec, durationSec);

  const rendered = await offlineCtx.startRendering();
  return postProcessRenderedBuffer(rendered);
}

// --- PREVIEW BUTTONS ---
document.getElementById('previewShortBtn').addEventListener('click', async () => {
  if (!audioBuffer) return alert("پہلے کوئی آڈیو فائل اپ لوڈ کریں۔");
  const customSec = Math.max(3, parseFloat(document.getElementById('customPreviewSec').value) || 30);
  renderCancelled = false;
  const badge = document.getElementById('previewBadge');
  badge.textContent = `Rendering ${customSec}s...`;
  setRenderUIState(true, 40, `⚡ Rendering ${customSec}s preview...`);

  try {
    pauseAudio();
    const baseStart = trimEnabled ? (selStartRatio * audioBuffer.duration) : pauseOffset;
    const maxEnd = trimEnabled ? (selEndRatio * audioBuffer.duration) : audioBuffer.duration;
    const startPos = Math.min(baseStart, Math.max(0, maxEnd - 1));
    const clipDur = Math.min(customSec, Math.max(0.5, maxEnd - startPos));

    const renderedBuf = await renderOfflineSegment(startPos, clipDur);
    if (renderCancelled) return;

    const wavBlob = audioBufferToWavBlob(renderedBuf);
    lastPreviewWavBlob = wavBlob;
    const url = URL.createObjectURL(wavBlob);
    const player = document.getElementById('previewAudioPlayer');
    player.src = url;
    player.style.display = 'block';
    player.play();
    showSavePreviewButton();

    badge.textContent = `${Math.round(clipDur)}s Preview Ready`;
    setRenderUIState(false, 100, `✅ ${Math.round(clipDur)}s Preview Ready!`);
  } catch (err) {
    if (!renderCancelled) setRenderUIState(false, 0, "❌ Error: " + err.message);
  }
});

document.getElementById('previewFullBtn').addEventListener('click', async () => {
  if (!audioBuffer) return alert("پہلے کوئی آڈیو فائل اپ لوڈ کریں۔");
  const range = getTargetRange();
  renderCancelled = false;
  const badge = document.getElementById('previewBadge');
  badge.textContent = range.isTrimmed ? "Rendering Selection..." : "Rendering Full...";
  setRenderUIState(true, 35, `⚡ Rendering preview...`);

  try {
    pauseAudio();
    const renderedBuf = await renderOfflineSegment(range.startSec, range.durationSec);
    if (renderCancelled) return;

    const wavBlob = audioBufferToWavBlob(renderedBuf);
    lastPreviewWavBlob = wavBlob;
    const url = URL.createObjectURL(wavBlob);
    const player = document.getElementById('previewAudioPlayer');
    player.src = url;
    player.style.display = 'block';
    player.play();
    showSavePreviewButton();

    badge.textContent = `${range.isTrimmed ? 'Selected' : 'Full'} (${formatTime(range.durationSec)})`;
    setRenderUIState(false, 100, "✅ Preview Ready!");
  } catch (err) {
    if (!renderCancelled) setRenderUIState(false, 0, "❌ Error: " + err.message);
  }
});

// Fast Chunked Stream to Native C++ FFmpeg Engine (2MB Chunks)
async function streamWavToNativeFFmpeg(wavBlob, targetFileName, format, kbps, mimeType) {
  window.AndroidNativeSaver.beginStream("temp_render.wav");
  const chunkSize = 2097152;
  let offset = 0;
  while (offset < wavBlob.size) {
    if (renderCancelled) return;
    const slice = wavBlob.slice(offset, offset + chunkSize);
    const b64 = await blobToBase64(slice);
    window.AndroidNativeSaver.writeChunk(b64);
    offset += chunkSize;
  }
  window.AndroidNativeSaver.finishAndSave(targetFileName, format, kbps, mimeType);
}

// --- MODE 1: ⚡ TURBO NATIVE AFIR CONVOLUTION EXPORT (~10-18s FOR 5 MIN!) ---
async function runTurboNativeAfirExport() {
  if (!audioBuffer) return alert("پہلے کوئی آڈیو فائل اپ لوڈ کریں۔");
  if (hasEditedBuffer) {
    alert("Aapne waveform par Cut/Trim/Fade edit kiya hai—isliye Studio Master Render chala rahe hain taaki edits save hon.");
    document.getElementById('fullRenderBtn').click();
    return;
  }

  const range = getTargetRange();
  const outBase = sanitizeFileName(
    document.getElementById('audioExportFileName').value,
    range.isTrimmed ? `${baseAudioName}_TurboSelected` : `${baseAudioName}_Turbo3D`
  );

  renderCancelled = false;
  const renderStartTs = performance.now();
  const kbpsMap = { mp3_32: 32, mp3_64: 64, mp3_128: 128, mp3_320: 320 };
  const kbps = kbpsMap[exportFormat] || 320;
  const isWav = (exportFormat === 'wav');
  const targetName = isWav ? `${outBase}.wav` : `${outBase}.mp3`;
  const mimeType = isWav ? 'audio/wav' : 'audio/mpeg';

  pauseAudio();

  if (sourceCachingPromise) {
    setRenderUIState(true, 10, "⚡ Preparing Native Source...");
    await sourceCachingPromise;
  }

  const hasNativeAfir = !!(window.AndroidNativeSaver &&
    typeof window.AndroidNativeSaver.runTurboAfirRender === 'function' &&
    typeof window.AndroidNativeSaver.hasCachedSource === 'function' &&
    window.AndroidNativeSaver.hasCachedSource());

  if (!hasNativeAfir) {
    document.getElementById('fullRenderBtn').click();
    return;
  }

  try {
    setRenderUIState(true, 20, "⚡ Generating Custom 3D Impulse...");
    const irInfo = await buildCombinedImpulseWavBlob();
    if (renderCancelled) return;

    let irFileName = "";
    if (irInfo.blob) {
      irFileName = "studio_custom_ir.wav";
      const irBase64 = await blobToBase64(irInfo.blob);
      window.AndroidNativeSaver.writeNamedCacheFile(irFileName, irBase64);
    }

    let simPct = 30;
    const estTotal = Math.max(2, range.durationSec * 0.045 + 1.0);
    setRenderUIState(true, simPct, `⚡ Turbo Native AFIR Rendering (${formatDurationShort(estTotal)})...`);

    activeRenderTimer = setInterval(() => {
      if (renderCancelled) return;
      simPct = Math.min(92, simPct + 6);
      const elapsed = (performance.now() - renderStartTs) / 1000;
      setRenderUIState(true, simPct, `⚡ Turbo Native AFIR: ${simPct}% (${elapsed.toFixed(1)}s)...`);
    }, 500);

    window.onNativeRenderComplete = (success, msg) => {
      if (renderCancelled) return;
      const totalSec = ((performance.now() - renderStartTs) / 1000).toFixed(1);
      if (success) {
        setRenderUIState(false, 100, `✅ Turbo Render Ready in ${totalSec}s! Choose folder.`);
      } else {
        setRenderUIState(false, 0, `❌ Turbo FFmpeg Error: ${msg}`);
      }
    };

    const parts = buildTurboNativeFilterParts();
    const startStr = range.isTrimmed ? range.startSec.toFixed(2) : "";
    const durStr = range.isTrimmed ? range.durationSec.toFixed(2) : "";
    window.AndroidNativeSaver.runTurboAfirRender(
      startStr,
      durStr,
      parts.preFilter,
      irFileName,
      irInfo.wetGain.toFixed(2),
      "1.00",
      parts.postFilter,
      targetName,
      isWav ? 'wav' : 'mp3',
      kbps,
      mimeType
    );
  } catch (err) {
    if (!renderCancelled) setRenderUIState(false, 0, "❌ Turbo Error: " + err.message);
  }
}

// --- MODE 2: 💎 STUDIO MASTER RENDER (100% EXACT WEBAUDIO + NATIVE FFMPEG MP3) ---
document.getElementById('fullRenderBtn').addEventListener('click', async () => {
  if (!audioBuffer) return alert("پہلے کوئی آڈیو فائل اپ لوڈ کریں۔");
  const range = getTargetRange();
  const outBase = sanitizeFileName(
    document.getElementById('audioExportFileName').value,
    range.isTrimmed ? `${baseAudioName}_Selected` : `${baseAudioName}_Studio3D`
  );

  renderCancelled = false;
  const renderStartTs = performance.now();
  const kbpsMap = { mp3_32: 32, mp3_64: 64, mp3_128: 128, mp3_320: 320 };
  const kbps = kbpsMap[exportFormat] || 320;
  const isWav = (exportFormat === 'wav');
  const targetName = isWav ? `${outBase}.wav` : `${outBase}.mp3`;
  const mimeType = isWav ? 'audio/wav' : 'audio/mpeg';

  pauseAudio();
  setRenderUIState(true, 25, `💎 Rendering Studio Master Audio...`);

  try {
    const renderedBuf = await renderOfflineSegment(range.startSec, range.durationSec);
    if (renderCancelled) return;

    if (window.AndroidNativeSaver && typeof window.AndroidNativeSaver.finishAndSave === 'function') {
      setRenderUIState(true, 70, isWav ? "📦 Preparing WAV..." : `⚡ Native C++ FFmpeg MP3 (${kbps}kbps)...`);
      await new Promise(r => setTimeout(r, 15));
      const wavBlob = audioBufferToWavBlob(renderedBuf);
      await streamWavToNativeFFmpeg(wavBlob, targetName, isWav ? 'wav' : 'mp3', kbps, mimeType);
      const totalSec = ((performance.now() - renderStartTs) / 1000).toFixed(1);
      setRenderUIState(false, 100, `✅ Studio Master Ready in ${totalSec}s! Choose folder.`);
      return;
    }

    if (isWav) {
      const blob = audioBufferToWavBlob(renderedBuf);
      await triggerDownload(blob, targetName);
      setRenderUIState(false, 100, "✅ WAV Audio Ready!");
    } else {
      const mp3Blob = await encodeMp3Fast(renderedBuf, kbps, (pct) => {
        if (!renderCancelled) setRenderUIState(true, 45 + Math.round(pct * 0.52), `🚀 MP3 (${kbps}k): ${pct}%`);
      });
      if (renderCancelled) return;
      await triggerDownload(mp3Blob, targetName);
      const totalSec = ((performance.now() - renderStartTs) / 1000).toFixed(1);
      setRenderUIState(false, 100, `✅ MP3 (${kbps}kbps) Ready in ${totalSec}s!`);
    }
  } catch (err) {
    if (!renderCancelled) setRenderUIState(false, 0, "❌ Error: " + err.message);
  }
});

// --- WEB BROWSER MP3 & WAV HELPERS ---
function encodeMp3Fast(buffer, kbps, onProgress) {
  return new Promise((resolve, reject) => {
    if (typeof lamejs === 'undefined') {
      return reject(new Error("MP3 Encoder library not loaded. Use WAV."));
    }

    const left = buffer.getChannelData(0);
    const right = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : left;
    const sampleRate = buffer.sampleRate;

    const len = left.length;
    const leftInt = new Int16Array(len);
    const rightInt = new Int16Array(len);
    for (let i = 0; i < len; i++) {
      let l = Math.max(-1, Math.min(1, left[i]));
      let r = Math.max(-1, Math.min(1, right[i]));
      leftInt[i] = l < 0 ? l * 0x8000 : l * 0x7FFF;
      rightInt[i] = r < 0 ? r * 0x8000 : r * 0x7FFF;
    }

    const workerCode = `
      importScripts('https://cdn.jsdelivr.net/npm/lamejs@1.2.1/lame.min.js');
      self.onmessage = function(e) {
        const { left, right, sampleRate, kbps } = e.data;
        const mp3encoder = new lamejs.Mp3Encoder(2, sampleRate, kbps);
        const blockSize = 1152;
        const mp3Data = [];
        const total = left.length;
        let lastPct = -1;
        for (let i = 0; i < total; i += blockSize) {
          const leftChunk = left.subarray(i, i + blockSize);
          const rightChunk = right.subarray(i, i + blockSize);
          const mp3buf = mp3encoder.encodeBuffer(leftChunk, rightChunk);
          if (mp3buf.length > 0) mp3Data.push(mp3buf);
          const pct = Math.floor((i / total) * 100);
          if (pct !== lastPct && pct % 5 === 0) {
            lastPct = pct;
            self.postMessage({ type: 'progress', pct });
          }
        }
        const endBuf = mp3encoder.flush();
        if (endBuf.length > 0) mp3Data.push(endBuf);
        self.postMessage({ type: 'done', data: mp3Data });
      };
    `;

    const workerBlob = new Blob([workerCode], { type: 'application/javascript' });
    const worker = new Worker(URL.createObjectURL(workerBlob));
    activeWorker = worker;

    worker.onmessage = (e) => {
      if (renderCancelled) { worker.terminate(); activeWorker = null; return; }
      if (e.data.type === 'progress') {
        if (onProgress) onProgress(e.data.pct);
      } else if (e.data.type === 'done') {
        const blob = new Blob(e.data.data, { type: 'audio/mp3' });
        worker.terminate();
        activeWorker = null;
        resolve(blob);
      }
    };

    worker.onerror = (err) => { worker.terminate(); activeWorker = null; reject(err); };
    worker.postMessage({ left: leftInt, right: rightInt, sampleRate, kbps }, [leftInt.buffer, rightInt.buffer]);
  });
}

function audioBufferToWavBlob(buffer) {
  const numChannels = 2;
  const sampleRate = buffer.sampleRate;
  const left = buffer.getChannelData(0);
  const right = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : left;
  const length = left.length * numChannels * 2;
  const arrayBuffer = new ArrayBuffer(44 + length);
  const view = new DataView(arrayBuffer);

  const writeString = (offset, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + length, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * 2, true);
  view.setUint16(32, numChannels * 2, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, length, true);

  let offset = 44;
  for (let i = 0; i < left.length; i++) {
    let l = Math.max(-1, Math.min(1, left[i]));
    let r = Math.max(-1, Math.min(1, right[i]));
    view.setInt16(offset, l < 0 ? l * 0x8000 : l * 0x7FFF, true);
    view.setInt16(offset + 2, r < 0 ? r * 0x8000 : r * 0x7FFF, true);
    offset += 4;
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

// --- NATIVE ANDROID FOLDER PICKER + WEB BROWSER FALLBACK ---
function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = reader.result || "";
      const base64 = dataUrl.split(',')[1] || "";
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

async function triggerDownload(blob, filename) {
  if (window.AndroidNativeSaver && typeof window.AndroidNativeSaver.saveFile === 'function') {
    try {
      const base64Data = await blobToBase64(blob);
      const mimeType = blob.type || (filename.endsWith('.mp4') ? 'video/mp4' : (filename.endsWith('.wav') ? 'audio/wav' : 'audio/mpeg'));
      window.AndroidNativeSaver.saveFile(base64Data, filename, mimeType);
      return;
    } catch (err) {
      alert("❌ Native Save Error: " + err.message);
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

function formatTimePrecise(sec) {
  const m = Math.floor(sec / 60);
  const s = (sec % 60).toFixed(1);
  return `${m}:${parseFloat(s) < 10 ? '0' : ''}${s}`;
}

// Ensure dual buttons appear immediately on load
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', setupDualRenderButtons);
} else {
  setupDualRenderButtons();
}
