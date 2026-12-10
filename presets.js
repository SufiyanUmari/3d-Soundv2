// --- STUDIO SETTINGS & SEPARATE AUDIO / VIDEO PRESETS ---

function getStudioSettings() {
  try { return JSON.parse(localStorage.getItem('vocal3d_studio_settings') || '{}'); } catch (e) { return {}; }
}

function saveStudioSettings(obj) {
  localStorage.setItem('vocal3d_studio_settings', JSON.stringify(obj));
}

// --- BUILT-IN AUDIO PRESETS (INCLUDES BANDLAB DUAL REVERB RACK) ---
const BUILTIN_AUDIO_PRESETS = [
  {
    name: "✨ Soothing High Reverb",
    builtin: true,
    eqOn: true,
    eq: [-2, 1.5, -1.5, 1, 3, 2.5, 2],
    comp: 45,
    gateOn: false,
    gateCuts: [0, 0, 0, 0, 0, 0, 0],
    autoGateThresh: -80,
    revOn: true,
    rev1On: true,
    rev1Type: 'hall',
    revMix: 46,
    decay: 4.0,
    rev2On: true,
    rev2Type: 'plate',
    rev2Mix: 22,
    rev2Decay: 3.2,
    hallWidth: 95,
    spatialWidth: 165,
    predelay: 40,
    earlyRef: 35,
    revDiffusion: 90,
    revDucking: 25,
    revTargetFreq: 2400,
    revTargetGain: 3.5,
    revLowCut: 160,
    revHighCut: 4800,
    echoOn: true,
    echoMode: 'pingpong',
    echoTime: 380,
    echoFeedback: 32,
    echoTone: 2600,
    echoTargetFreq: 1800,
    echoTargetGain: 2.5,
    echoLowCut: 220,
    echoMix: 20
  },
  {
    name: "🕌 Grand 3D Hall + Shimmer",
    builtin: true,
    eqOn: true,
    eq: [-3, 0, -2, 1.5, 4, 3, 2.5],
    comp: 50,
    gateOn: true,
    gateCuts: [-8, -5, 0, 0, 0, -4, -6],
    autoGateThresh: -62,
    revOn: true,
    rev1On: true,
    rev1Type: 'cathedral',
    revMix: 52,
    decay: 4.8,
    rev2On: true,
    rev2Type: 'shimmer',
    rev2Mix: 28,
    rev2Decay: 5.2,
    hallWidth: 100,
    spatialWidth: 180,
    predelay: 50,
    earlyRef: 40,
    revDiffusion: 95,
    revDucking: 30,
    revTargetFreq: 2000,
    revTargetGain: 4.0,
    revLowCut: 180,
    revHighCut: 5200,
    echoOn: true,
    echoMode: 'pingpong',
    echoTime: 420,
    echoFeedback: 28,
    echoTone: 2800,
    echoTargetFreq: 1600,
    echoTargetGain: 2.0,
    echoLowCut: 250,
    echoMix: 18
  },
  {
    name: "🎙️ Velvet Vocal & Clean Gate",
    builtin: true,
    eqOn: true,
    eq: [-1.5, 2, -1, 1.5, 3.5, 2, 1.5],
    comp: 45,
    gateOn: true,
    gateCuts: [-14, -10, -4, 0, 0, -8, -12],
    autoGateThresh: -58,
    revOn: true,
    rev1On: true,
    rev1Type: 'room',
    revMix: 30,
    decay: 2.4,
    rev2On: true,
    rev2Type: 'plate',
    rev2Mix: 18,
    rev2Decay: 2.8,
    hallWidth: 80,
    spatialWidth: 145,
    predelay: 30,
    earlyRef: 45,
    revDiffusion: 85,
    revDucking: 20,
    revTargetFreq: 2600,
    revTargetGain: 2.5,
    revLowCut: 140,
    revHighCut: 5500,
    echoOn: false,
    echoMode: 'pingpong',
    echoTime: 320,
    echoFeedback: 25,
    echoTone: 3200,
    echoTargetFreq: 2000,
    echoTargetGain: 1.5,
    echoLowCut: 200,
    echoMix: 15
  },
  {
    name: "🌟 Golden Mehfil Echo",
    builtin: true,
    eqOn: true,
    eq: [-1, 2.5, -1, 1.5, 3.5, 3, 2],
    comp: 48,
    gateOn: false,
    gateCuts: [0, 0, 0, 0, 0, 0, 0],
    autoGateThresh: -80,
    revOn: true,
    rev1On: true,
    rev1Type: 'hall',
    revMix: 42,
    decay: 3.6,
    rev2On: true,
    rev2Type: 'shimmer',
    rev2Mix: 20,
    rev2Decay: 4.0,
    hallWidth: 92,
    spatialWidth: 155,
    predelay: 35,
    earlyRef: 30,
    revDiffusion: 85,
    revDucking: 20,
    revTargetFreq: 2500,
    revTargetGain: 3.0,
    revLowCut: 150,
    revHighCut: 5600,
    echoOn: true,
    echoMode: 'pingpong',
    echoTime: 360,
    echoFeedback: 26,
    echoTone: 3000,
    echoTargetFreq: 2100,
    echoTargetGain: 2.0,
    echoLowCut: 220,
    echoMix: 16
  },
  {
    name: "🎯 Studio Speech & Noise Gate",
    builtin: true,
    eqOn: true,
    eq: [-4, -1.5, -2.5, 2.5, 5, 3.5, 2],
    comp: 60,
    gateOn: true,
    gateCuts: [-20, -14, -6, 0, 0, -10, -16],
    autoGateThresh: -52,
    revOn: true,
    rev1On: true,
    rev1Type: 'room',
    revMix: 14,
    decay: 1.1,
    rev2On: false,
    rev2Type: 'plate',
    rev2Mix: 0,
    rev2Decay: 1.5,
    hallWidth: 45,
    spatialWidth: 115,
    predelay: 15,
    earlyRef: 50,
    revDiffusion: 75,
    revDucking: 35,
    revTargetFreq: 3000,
    revTargetGain: 1.5,
    revLowCut: 220,
    revHighCut: 6000,
    echoOn: false,
    echoMode: 'classic',
    echoTime: 240,
    echoFeedback: 15,
    echoTone: 3200,
    echoTargetFreq: 2000,
    echoTargetGain: 0,
    echoLowCut: 250,
    echoMix: 10
  }
];

// --- BUILT-IN VIDEO VISUALIZER PRESETS ---
const BUILTIN_VIDEO_PRESETS = [
  {
    name: "👑 Royal Gold Wave",
    builtin: true,
    waveStyle: 'smooth', wavePosY: 100, waveFlip: 'bottom', treblePosition: 'sides', waveRepeat: 1,
    waveColor1: '#f59e0b', waveColor2: '#3b82f6',
    waveThickness: 3, waveGlow: 16, waveFillOpacity: 50, waveSmoothness: 70,
    bandBlend: 85, bassHeight: 115, bassGate: 12, midHeight: 105, midGate: 10, trebleHeight: 95, trebleGate: 12, waveSens: 125
  },
  {
    name: "⭕ Halo Ring Spotlight",
    builtin: true,
    waveStyle: 'circular', wavePosY: 50, waveFlip: 'bottom', treblePosition: 'sides', waveRepeat: 1,
    waveColor1: '#fbbf24', waveColor2: '#a855f7',
    waveThickness: 3, waveGlow: 18, waveFillOpacity: 35, waveSmoothness: 65,
    bandBlend: 80, bassHeight: 120, bassGate: 10, midHeight: 115, midGate: 10, trebleHeight: 95, trebleGate: 12, waveSens: 120
  },
  {
    name: "🏔️ Emerald 3D Peaks",
    builtin: true,
    waveStyle: 'peaks', wavePosY: 100, waveFlip: 'bottom', treblePosition: 'sides', waveRepeat: 1,
    waveColor1: '#10b981', waveColor2: '#f59e0b',
    waveThickness: 2.5, waveGlow: 16, waveFillOpacity: 55, waveSmoothness: 75,
    bandBlend: 90, bassHeight: 130, bassGate: 12, midHeight: 110, midGate: 10, trebleHeight: 100, trebleGate: 12, waveSens: 130
  },
  {
    name: "🌟 Starlight Particles",
    builtin: true,
    waveStyle: 'particles', wavePosY: 96, waveFlip: 'bottom', treblePosition: 'sides', waveRepeat: 1,
    waveColor1: '#fbbf24', waveColor2: '#38bdf8',
    waveThickness: 2.5, waveGlow: 18, waveFillOpacity: 40, waveSmoothness: 70,
    bandBlend: 85, bassHeight: 115, bassGate: 12, midHeight: 110, midGate: 10, trebleHeight: 105, trebleGate: 12, waveSens: 125
  },
  {
    name: "⚡ Cyber Neon Center",
    builtin: true,
    waveStyle: 'neon', wavePosY: 50, waveFlip: 'center', treblePosition: 'center', waveRepeat: 2,
    waveColor1: '#38bdf8', waveColor2: '#a855f7',
    waveThickness: 3, waveGlow: 22, waveFillOpacity: 0, waveSmoothness: 60,
    bandBlend: 80, bassHeight: 105, bassGate: 14, midHeight: 120, midGate: 12, trebleHeight: 115, trebleGate: 14, waveSens: 135
  },
  {
    name: "📊 Studio Mirror Bars",
    builtin: true,
    waveStyle: 'bars', wavePosY: 50, waveFlip: 'center', treblePosition: 'sides', waveRepeat: 1,
    waveColor1: '#3b82f6', waveColor2: '#10b981',
    waveThickness: 3, waveGlow: 10, waveFillOpacity: 60, waveSmoothness: 40,
    bandBlend: 75, bassHeight: 105, bassGate: 15, midHeight: 125, midGate: 12, trebleHeight: 95, trebleGate: 15, waveSens: 120
  },
  {
    name: "⬇️ Ceiling Cascade (Flipped)",
    builtin: true,
    waveStyle: 'dual', wavePosY: 0, waveFlip: 'top', treblePosition: 'sides', waveRepeat: 1,
    waveColor1: '#f43f5e', waveColor2: '#f59e0b',
    waveThickness: 3, waveGlow: 16, waveFillOpacity: 45, waveSmoothness: 70,
    bandBlend: 85, bassHeight: 120, bassGate: 12, midHeight: 110, midGate: 10, trebleHeight: 100, trebleGate: 12, waveSens: 125
  },
  {
    name: "🤍 Minimal White Silk",
    builtin: true,
    waveStyle: 'neon', wavePosY: 85, waveFlip: 'bottom', treblePosition: 'sides', waveRepeat: 1,
    waveColor1: '#ffffff', waveColor2: '#94a3b8',
    waveThickness: 2.5, waveGlow: 12, waveFillOpacity: 15, waveSmoothness: 85,
    bandBlend: 95, bassHeight: 100, bassGate: 14, midHeight: 115, midGate: 12, trebleHeight: 90, trebleGate: 14, waveSens: 115
  }
];

function getSavedAudioPresets() {
  try { return JSON.parse(localStorage.getItem('vocal3d_audio_presets_v4') || '[]'); } catch (e) { return []; }
}

function getSavedVideoPresets() {
  try { return JSON.parse(localStorage.getItem('vocal3d_video_presets_v4') || '[]'); } catch (e) { return []; }
}

function renderPresetsBar() {
  const bar = document.getElementById('presetsBar');
  const settings = getStudioSettings();

  if (studioMode === 'audio') {
    const defAudio = settings.defaultPreset || "";
    bar.innerHTML = `
      <button class="save-preset-btn" onclick="saveCurrentAudioPreset()">+ Save Audio</button>
      <button class="device-preset-btn" onclick="exportAudioPresetsToDevice()" title="Export Audio Presets">💾 Export</button>
      <button class="device-preset-btn" onclick="document.getElementById('audioPresetImportInput').click()" title="Import Audio Presets">📂 Import</button>
    `;

    const list = [...BUILTIN_AUDIO_PRESETS, ...getSavedAudioPresets()];
    list.forEach((p) => {
      const chip = document.createElement('div');
      chip.className = 'preset-chip' + (activeAudioPresetName === p.name ? ' active-preset' : '');

      const isDef = (defAudio === p.name);
      const star = document.createElement('span');
      star.className = 'default-star' + (isDef ? ' is-default' : '');
      star.textContent = isDef ? '★' : '☆';
      star.onclick = (e) => {
        e.stopPropagation();
        const st = getStudioSettings();
        st.defaultPreset = isDef ? "" : p.name;
        saveStudioSettings(st);
        renderPresetsBar();
      };

      const lbl = document.createElement('span');
      lbl.textContent = p.name;
      chip.appendChild(star);
      chip.appendChild(lbl);

      chip.onclick = (e) => {
        if (e.target.classList.contains('del-preset') || e.target.classList.contains('default-star')) return;
        applyAudioPreset(p);
      };

      if (!p.builtin) {
        const del = document.createElement('span');
        del.className = 'del-preset';
        del.textContent = '×';
        del.onclick = (e) => { e.stopPropagation(); deleteUserAudioPreset(p.name); };
        chip.appendChild(del);
      }
      bar.appendChild(chip);
    });
  } else {
    const defVideo = settings.defaultVideoPreset || "";
    bar.innerHTML = `
      <button class="save-preset-btn" onclick="saveCurrentVideoPreset()">+ Save Video</button>
      <button class="device-preset-btn" onclick="exportVideoPresetsToDevice()" title="Export Video Presets">💾 Export</button>
      <button class="device-preset-btn" onclick="document.getElementById('videoPresetImportInput').click()" title="Import Video Presets">📂 Import</button>
    `;

    const list = [...BUILTIN_VIDEO_PRESETS, ...getSavedVideoPresets()];
    list.forEach((p) => {
      const chip = document.createElement('div');
      chip.className = 'preset-chip' + (activeVideoPresetName === p.name ? ' active-video-preset' : '');

      const isDef = (defVideo === p.name);
      const star = document.createElement('span');
      star.className = 'default-star' + (isDef ? ' is-default' : '');
      star.textContent = isDef ? '★' : '☆';
      star.onclick = (e) => {
        e.stopPropagation();
        const st = getStudioSettings();
        st.defaultVideoPreset = isDef ? "" : p.name;
        saveStudioSettings(st);
        renderPresetsBar();
      };

      const lbl = document.createElement('span');
      lbl.textContent = p.name;
      chip.appendChild(star);
      chip.appendChild(lbl);

      chip.onclick = (e) => {
        if (e.target.classList.contains('del-preset') || e.target.classList.contains('default-star')) return;
        applyVideoPreset(p);
      };

      if (!p.builtin) {
        const del = document.createElement('span');
        del.className = 'del-preset';
        del.textContent = '×';
        del.onclick = (e) => { e.stopPropagation(); deleteUserVideoPreset(p.name); };
        chip.appendChild(del);
      }
      bar.appendChild(chip);
    });
  }
}

function buildCurrentAudioPreset(cleanName) {
  return {
    name: cleanName,
    builtin: false,
    eqOn: document.getElementById('eqToggle').checked,
    eq: [...eqGains],
    comp: parseFloat(document.getElementById('compAmount').value),
    gateOn: document.getElementById('gateToggle').checked,
    gateCuts: [...gateCuts],
    autoGateThresh: parseFloat(document.getElementById('autoGateThresh').value),
    revOn: document.getElementById('revToggle').checked,
    rev1On: document.getElementById('rev1Toggle').checked,
    rev1Type: rev1Type,
    revMix: parseFloat(document.getElementById('revMix').value),
    decay: parseFloat(document.getElementById('revDecay').value),
    rev2On: document.getElementById('rev2Toggle').checked,
    rev2Type: rev2Type,
    rev2Mix: parseFloat(document.getElementById('rev2Mix').value),
    rev2Decay: parseFloat(document.getElementById('rev2Decay').value),
    hallWidth: parseFloat(document.getElementById('hallWidth').value),
    spatialWidth: parseFloat(document.getElementById('spatialWidth').value),
    predelay: parseFloat(document.getElementById('revPredelay').value),
    earlyRef: parseFloat(document.getElementById('earlyRef').value),
    revDiffusion: parseFloat(document.getElementById('revDiffusion').value),
    revDucking: parseFloat(document.getElementById('revDucking').value),
    revTargetFreq: parseFloat(document.getElementById('revTargetFreq').value),
    revTargetGain: parseFloat(document.getElementById('revTargetGain').value),
    revLowCut: parseFloat(document.getElementById('revLowCut').value),
    revHighCut: parseFloat(document.getElementById('revHighCut').value),
    echoOn: document.getElementById('echoToggle').checked,
    echoMode: echoMode,
    echoTime: parseFloat(document.getElementById('echoTime').value),
    echoFeedback: parseFloat(document.getElementById('echoFeedback').value),
    echoTone: parseFloat(document.getElementById('echoTone').value),
    echoTargetFreq: parseFloat(document.getElementById('echoTargetFreq').value),
    echoTargetGain: parseFloat(document.getElementById('echoTargetGain').value),
    echoLowCut: parseFloat(document.getElementById('echoLowCut').value),
    echoMix: parseFloat(document.getElementById('echoMix').value)
  };
}

function saveCurrentAudioPreset() {
  const name = prompt("Enter a name for this Audio Preset:");
  if (!name || !name.trim()) return;
  const cleanName = "⭐ " + name.trim();
  const existing = getSavedAudioPresets().filter(p => p.name !== cleanName);
  existing.push(buildCurrentAudioPreset(cleanName));
  localStorage.setItem('vocal3d_audio_presets_v4', JSON.stringify(existing));
  activeAudioPresetName = cleanName;
  renderPresetsBar();
}

function exportAudioPresetsToDevice() {
  let list = getSavedAudioPresets();
  if (list.length === 0) {
    if (!confirm("Koi custom Audio preset saved nahi hai. Kya current Audio settings ko export karna hai?")) return;
    list = [buildCurrentAudioPreset("⭐ Custom_Audio_Setting")];
  }
  const blob = new Blob([JSON.stringify({ type: "Vocal3D_Audio_Presets", presets: list }, null, 2)], { type: "application/json" });
  triggerDownload(blob, "Vocal3D_Audio_Presets.json");
}

document.getElementById('audioPresetImportInput').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    const items = Array.isArray(parsed) ? parsed : (parsed.presets || []);
    const map = new Map();
    getSavedAudioPresets().forEach(p => map.set(p.name, p));
    items.forEach(p => { if (p && p.name && Array.isArray(p.eq)) { p.builtin = false; map.set(p.name, p); } });
    localStorage.setItem('vocal3d_audio_presets_v4', JSON.stringify(Array.from(map.values())));
    renderPresetsBar();
    alert(`✅ ${items.length} Audio preset(s) imported!`);
  } catch (err) { alert("❌ Invalid Audio Preset JSON."); }
  e.target.value = "";
});

function deleteUserAudioPreset(name) {
  if (!confirm(`Delete Audio Preset "${name}"?`)) return;
  localStorage.setItem('vocal3d_audio_presets_v4', JSON.stringify(getSavedAudioPresets().filter(p => p.name !== name)));
  if (activeAudioPresetName === name) activeAudioPresetName = null;
  renderPresetsBar();
}

function applyAudioPreset(p) {
  activeAudioPresetName = p.name;
  document.getElementById('eqToggle').checked = p.eqOn;
  p.eq.forEach((val, i) => updateEqBandValue(i, val));
  setSliderVal('compAmount', p.comp);

  document.getElementById('gateToggle').checked = !!p.gateOn;
  const gCuts = p.gateCuts || [0, 0, 0, 0, 0, 0, 0];
  gCuts.forEach((val, i) => updateGateBandValue(i, val));
  setSliderVal('autoGateThresh', p.autoGateThresh ?? -80);

  document.getElementById('revToggle').checked = p.revOn;
  document.getElementById('rev1Toggle').checked = p.rev1On !== false;
  if (p.rev1Type) setRev1Type(p.rev1Type, true);
  setSliderVal('revMix', p.revMix);
  setSliderVal('revDecay', p.decay);

  document.getElementById('rev2Toggle').checked = !!p.rev2On;
  if (p.rev2Type) setRev2Type(p.rev2Type, true);
  setSliderVal('rev2Mix', p.rev2Mix ?? 24);
  setSliderVal('rev2Decay', p.rev2Decay ?? 3.8);

  setSliderVal('hallWidth', p.hallWidth);
  setSliderVal('spatialWidth', p.spatialWidth);
  setSliderVal('revPredelay', p.predelay);
  setSliderVal('earlyRef', p.earlyRef ?? 35);
  setSliderVal('revDiffusion', p.revDiffusion ?? 85);
  setSliderVal('revDucking', p.revDucking ?? 25);
  setSliderVal('revTargetFreq', p.revTargetFreq ?? 2200);
  setSliderVal('revTargetGain', p.revTargetGain ?? 0);
  setSliderVal('revLowCut', p.revLowCut ?? 140);
  setSliderVal('revHighCut', p.revHighCut ?? 5200);

  document.getElementById('echoToggle').checked = p.echoOn;
  echoMode = p.echoMode || 'pingpong';
  document.getElementById('modePingPong').classList.toggle('active', echoMode === 'pingpong');
  document.getElementById('modeClassic').classList.toggle('active', echoMode === 'classic');
  setSliderVal('echoTime', p.echoTime);
  setSliderVal('echoFeedback', p.echoFeedback);
  setSliderVal('echoTone', p.echoTone);
  setSliderVal('echoTargetFreq', p.echoTargetFreq ?? 1800);
  setSliderVal('echoTargetGain', p.echoTargetGain ?? 0);
  setSliderVal('echoLowCut', p.echoLowCut ?? 200);
  setSliderVal('echoMix', p.echoMix);

  updateDockIndicators();
  renderPresetsBar();
  if (isPlaying) playAudio();
}

function buildCurrentVideoPreset(cleanName) {
  return {
    name: cleanName,
    builtin: false,
    waveStyle: waveStyle,
    wavePosY: parseFloat(document.getElementById('wavePosY').value),
    waveFlip: waveFlip,
    treblePosition: treblePosition,
    waveRepeat: waveRepeat,
    waveColor1: document.getElementById('waveColor1').value,
    waveColor2: document.getElementById('waveColor2').value,
    waveThickness: parseFloat(document.getElementById('waveThickness').value),
    waveGlow: parseFloat(document.getElementById('waveGlow').value),
    waveFillOpacity: parseFloat(document.getElementById('waveFillOpacity').value),
    waveSmoothness: parseFloat(document.getElementById('waveSmoothness').value),
    bandBlend: parseFloat(document.getElementById('bandBlend').value),
    bassHeight: parseFloat(document.getElementById('bassHeight').value),
    bassGate: parseFloat(document.getElementById('bassGate').value),
    midHeight: parseFloat(document.getElementById('midHeight').value),
    midGate: parseFloat(document.getElementById('midGate').value),
    trebleHeight: parseFloat(document.getElementById('trebleHeight').value),
    trebleGate: parseFloat(document.getElementById('trebleGate').value),
    waveSens: parseFloat(document.getElementById('waveSens').value)
  };
}

function saveCurrentVideoPreset() {
  const name = prompt("Enter a name for this Video Visualizer Preset:");
  if (!name || !name.trim()) return;
  const cleanName = "🎬 " + name.trim();
  const existing = getSavedVideoPresets().filter(p => p.name !== cleanName);
  existing.push(buildCurrentVideoPreset(cleanName));
  localStorage.setItem('vocal3d_video_presets_v4', JSON.stringify(existing));
  activeVideoPresetName = cleanName;
  renderPresetsBar();
}

function exportVideoPresetsToDevice() {
  let list = getSavedVideoPresets();
  if (list.length === 0) {
    if (!confirm("Koi custom Video preset saved nahi hai. Kya current Video Wave settings ko export karna hai?")) return;
    list = [buildCurrentVideoPreset("🎬 Custom_Video_Wave")];
  }
  const blob = new Blob([JSON.stringify({ type: "Vocal3D_Video_Presets", presets: list }, null, 2)], { type: "application/json" });
  triggerDownload(blob, "Vocal3D_Video_Presets.json");
}

document.getElementById('videoPresetImportInput').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    const items = Array.isArray(parsed) ? parsed : (parsed.presets || []);
    const map = new Map();
    getSavedVideoPresets().forEach(p => map.set(p.name, p));
    items.forEach(p => { if (p && p.name && p.waveStyle) { p.builtin = false; map.set(p.name, p); } });
    localStorage.setItem('vocal3d_video_presets_v4', JSON.stringify(Array.from(map.values())));
    renderPresetsBar();
    alert(`✅ ${items.length} Video preset(s) imported!`);
  } catch (err) { alert("❌ Invalid Video Preset JSON."); }
  e.target.value = "";
});

function deleteUserVideoPreset(name) {
  if (!confirm(`Delete Video Preset "${name}"?`)) return;
  localStorage.setItem('vocal3d_video_presets_v4', JSON.stringify(getSavedVideoPresets().filter(p => p.name !== name)));
  if (activeVideoPresetName === name) activeVideoPresetName = null;
  renderPresetsBar();
}

function applyVideoPreset(p) {
  activeVideoPresetName = p.name;
  if (p.waveStyle) setWaveStyle(p.waveStyle);
  if (p.wavePosY !== undefined) setSliderVal('wavePosY', p.wavePosY);
  if (p.waveFlip) setWaveFlip(p.waveFlip);
  if (p.treblePosition) setTreblePosition(p.treblePosition);
  if (p.waveRepeat) setWaveRepeat(p.waveRepeat);
  if (p.waveColor1) setColorSlot(1, p.waveColor1);
  if (p.waveColor2) setColorSlot(2, p.waveColor2);
  if (p.waveThickness !== undefined) setSliderVal('waveThickness', p.waveThickness);
  if (p.waveGlow !== undefined) setSliderVal('waveGlow', p.waveGlow);
  if (p.waveFillOpacity !== undefined) setSliderVal('waveFillOpacity', p.waveFillOpacity);
  if (p.waveSmoothness !== undefined) setSliderVal('waveSmoothness', p.waveSmoothness);
  if (p.bandBlend !== undefined) setSliderVal('bandBlend', p.bandBlend);
  if (p.bassHeight !== undefined) setSliderVal('bassHeight', p.bassHeight);
  if (p.bassGate !== undefined) setSliderVal('bassGate', p.bassGate);
  if (p.midHeight !== undefined) setSliderVal('midHeight', p.midHeight);
  if (p.midGate !== undefined) setSliderVal('midGate', p.midGate);
  if (p.trebleHeight !== undefined) setSliderVal('trebleHeight', p.trebleHeight);
  if (p.trebleGate !== undefined) setSliderVal('trebleGate', p.trebleGate);
  if (p.waveSens !== undefined) setSliderVal('waveSens', p.waveSens);

  renderPresetsBar();
  if (!isPlaying && videoEngineEnabled) drawVisualizerPreviewStatic();
}
