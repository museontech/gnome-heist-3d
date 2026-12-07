import './styles.css';
import { audio } from './game/audio';
import { HeistEngine } from './game/HeistEngine';
import {
  generateWithLive3DApi,
  loadModelFromFile,
  loadModelFromUrl,
} from './game/modelLoader';
import { renderWantedPoster } from './game/poster';
import {
  HudSnapshot,
  SAMPLE_3D_PRESETS,
  SmackToolType,
  WantedPosterData,
} from './game/types';

const app = document.getElementById('app')!;
const canvasWrap = document.getElementById('canvas-wrap')!;
const bubbleLayer = document.getElementById('bubble-layer')!;

const hudCash = document.getElementById('hud-cash')!;
const hudStolen = document.getElementById('hud-stolen')!;
const hudChaos = document.getElementById('hud-chaos')!;
const hudCombo = document.getElementById('hud-combo')!;
const hudFrenzy = document.getElementById('hud-frenzy')!;
const hudNoiseFill = document.getElementById('hud-noise-fill')!;
const alertBanner = document.getElementById('alert-banner')!;
const actionPrompt = document.getElementById('action-prompt') as HTMLButtonElement;
const activeCharName = document.getElementById('active-char-name')!;

const missionCard = document.getElementById('mission-card')!;
const missionKicker = document.getElementById('mission-kicker')!;
const missionJackpot = document.getElementById('mission-jackpot')!;
const missionActiveRow = document.getElementById('mission-active-row')!;
const missionCompassArrow = document.getElementById('mission-compass-arrow')!;
const missionDist = document.getElementById('mission-dist')!;
const missionTargetName = document.getElementById('mission-target-name')!;
const missionClue = document.getElementById('mission-clue')!;
const missionStepsEl = document.getElementById('mission-steps')!;
const btnLocateTarget = document.getElementById('btn-locate-target')!;
const btnRerollTarget = document.getElementById('btn-reroll-target')!;

const btnOpenLab = document.getElementById('btn-open-lab')!;
const btnCloseLab = document.getElementById('btn-close-lab')!;
const assetDrawer = document.getElementById('asset-drawer')!;
const btnLootRain = document.getElementById('btn-loot-rain')!;
const btnGiantMode = document.getElementById('btn-giant-mode')!;
const btnHorn = document.getElementById('btn-horn')!;
const btnPoster = document.getElementById('btn-poster')!;
const btnSpawnCrew = document.getElementById('btn-spawn-crew')!;
const btnViral = document.getElementById('btn-viral')!;
const btnHideUi = document.getElementById('btn-hide-ui')!;
const btnFullscreen = document.getElementById('btn-fullscreen')!;
const btnReset = document.getElementById('btn-reset')!;
const btnMute = document.getElementById('btn-mute')!;
const smackButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-smack]'));

const studioRail = document.getElementById('studio-rail')!;
const railToggleUi = document.getElementById('rail-toggle-ui')!;
const railFullscreen = document.getElementById('rail-fullscreen')!;
const railExitViral = document.getElementById('rail-exit-viral')!;
const railToggleBubbles = document.getElementById('rail-toggle-bubbles')!;
const railSmackButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-rail-smack]'));
const railHorn = document.getElementById('rail-horn')!;
const railRain = document.getElementById('rail-rain')!;
const railMega = document.getElementById('rail-mega')!;
const railPoster = document.getElementById('rail-poster')!;

const posterModal = document.getElementById('poster-modal')!;
const posterCanvas = document.getElementById('poster-canvas') as HTMLCanvasElement;
const btnClosePoster = document.getElementById('btn-close-poster')!;
const btnDownloadPoster = document.getElementById('btn-download-poster')!;
const btnPosterAgain = document.getElementById('btn-poster-again')!;

const lootPresetList = document.getElementById('loot-preset-list')!;
const charPresetList = document.getElementById('char-preset-list')!;
const lootDropZone = document.getElementById('loot-drop-zone')!;
const lootFileInput = document.getElementById('loot-file-input') as HTMLInputElement;
const lootNameInput = document.getElementById('loot-name') as HTMLInputElement;
const lootValueInput = document.getElementById('loot-value') as HTMLInputElement;
const lootScaleInput = document.getElementById('loot-scale') as HTMLInputElement;
const lootScaleVal = document.getElementById('loot-scale-val')!;
const lootStatus = document.getElementById('loot-status')!;

const charDropZone = document.getElementById('char-drop-zone')!;
const charFileInput = document.getElementById('char-file-input') as HTMLInputElement;
const applyToCrewCheck = document.getElementById('apply-to-crew') as HTMLInputElement;
const btnFlipFacing = document.getElementById('btn-flip-facing')!;
const btnRestoreGnomes = document.getElementById('btn-restore-gnomes')!;
const charStatus = document.getElementById('char-status')!;

const liveApiKeyInput = document.getElementById('live-api-key') as HTMLInputElement;
const liveApiPromptInput = document.getElementById('live-api-prompt') as HTMLTextAreaElement;
const liveApiImageFile = document.getElementById('live-api-image') as HTMLInputElement;
const liveApiRole = document.getElementById('live-api-role') as HTMLSelectElement;
const btnRunLiveApi = document.getElementById('btn-run-live-api') as HTMLButtonElement;
const apiStatus = document.getElementById('api-status')!;

let apiMode: 'text' | 'image' = 'text';
let uiHidden = false;
let bubblesHidden = false;

function getFullscreenElement(): Element | null {
  const doc = document as Document & { webkitFullscreenElement?: Element | null };
  return document.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
}

function syncStudioControls() {
  const isFull = Boolean(getFullscreenElement());
  const isViral = engine.viralMode;

  app.classList.toggle('ui-hidden', uiHidden);
  app.classList.toggle('bubbles-hidden', bubblesHidden);

  btnHideUi.classList.toggle('active', uiHidden);
  btnHideUi.textContent = uiHidden ? '👁️ Show UI' : '👁️ Hide UI';

  btnFullscreen.classList.toggle('active', isFull);
  btnFullscreen.textContent = isFull ? '⛶ Exit' : '⛶ Full';

  railToggleUi.textContent = uiHidden ? '👁️ Show UI [H]' : '👁️ Hide UI [H]';
  railToggleUi.classList.toggle('rail-primary', uiHidden);
  railFullscreen.textContent = isFull ? '⛶ Exit Full' : '⛶ Fullscreen';
  railFullscreen.classList.toggle('active', isFull);
  railToggleBubbles.textContent = bubblesHidden ? '💬 Bubbles: OFF' : '💬 Bubbles: ON';
  railToggleBubbles.classList.toggle('active', !bubblesHidden);

  // Show the off-canvas Studio Rail whenever in 9:16 portrait mode OR when UI is hidden
  studioRail.classList.toggle('hidden', !isViral && !uiHidden);
}

function setUiHidden(hidden: boolean) {
  uiHidden = hidden;
  bubblesHidden = hidden;
  if (uiHidden) {
    assetDrawer.classList.add('hidden');
  }
  syncStudioControls();
  requestAnimationFrame(() => engine.onResize());
  setTimeout(() => engine.onResize(), 80);
}

async function toggleFullscreen() {
  const docEl = document.documentElement as HTMLElement & {
    webkitRequestFullscreen?: () => Promise<void> | void;
  };
  const doc = document as Document & {
    webkitExitFullscreen?: () => Promise<void> | void;
  };
  try {
    if (!getFullscreenElement()) {
      if (docEl.requestFullscreen) await docEl.requestFullscreen();
      else if (docEl.webkitRequestFullscreen) await docEl.webkitRequestFullscreen();
    } else {
      if (document.exitFullscreen) await document.exitFullscreen();
      else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
    }
  } catch {
    // Ignore browser fullscreen permission errors cleanly
  } finally {
    syncStudioControls();
    setTimeout(() => engine.onResize(), 120);
  }
}

async function showWantedPoster(data: WantedPosterData) {
  await renderWantedPoster(posterCanvas, data);
  posterModal.classList.remove('hidden');
  audio.playPosterStamp();
}

const engine = new HeistEngine(canvasWrap, bubbleLayer, renderHud, (data) => {
  showWantedPoster(data);
});
engine.start();

function renderHud(snap: HudSnapshot) {
  hudCash.textContent = `$${snap.cash.toLocaleString()}`;
  hudStolen.textContent = `${snap.stolenCount} / ${snap.stolenCount + snap.remainingLoot}`;
  hudChaos.textContent = String(snap.chaosScore);
  hudNoiseFill.style.width = `${snap.noiseLevel}%`;
  activeCharName.textContent = snap.activeCharacterName;
  btnMute.textContent = snap.muted ? '🔇' : '🔊';
  btnViral.classList.toggle('active', snap.viralMode);

  for (const btn of smackButtons) {
    btn.classList.toggle('active', btn.dataset.smack === snap.smackTool);
  }

  // Render Designated-Target Heist Contract Card
  const c = snap.contract;
  const doneCount = c.steps.filter((s) => s.completed).length;
  missionCard.classList.toggle('deliver-mode', c.carryingTarget);
  missionKicker.textContent = `🎯 CONTRACT #${Math.max(1, c.contractNumber)} · ${doneCount}/${c.steps.length}`;
  missionJackpot.textContent = `+$${c.completionJackpot.toLocaleString()} JACKPOT`;
  missionCompassArrow.style.transform = `rotate(${c.compassAngleDeg}deg)`;
  missionDist.textContent = c.activeTargetName ? `${c.distanceMeters.toFixed(1)}m` : 'DONE';
  missionTargetName.textContent = c.carryingTarget
    ? `🏃 DELIVER ${c.activeEmoji} ${c.activeTargetName}`
    : c.activeTargetName
    ? `${c.activeEmoji} Steal ${c.activeTargetName}`
    : '🏆 All Targets Cleared!';
  missionClue.textContent = c.activeClue;

  missionStepsEl.innerHTML = c.steps
    .map((s, idx) => {
      const cls = s.completed ? 'done' : idx === c.activeIndex ? 'active' : '';
      const mark = s.completed ? '✅' : idx === c.activeIndex ? '🎯' : '⬜';
      return `<div class="mission-step ${cls}">
        <span>${mark} ${s.emoji} ${s.name}</span>
        <span class="mission-step-bonus">+$${s.bonus}</span>
      </div>`;
    })
    .join('');

  if (snap.alertText) {
    alertBanner.textContent = snap.alertText;
    alertBanner.classList.remove('hidden');
  } else {
    alertBanner.classList.add('hidden');
  }

  if (snap.combo >= 2) {
    hudCombo.textContent = `🔥 ${snap.combo}X ${snap.comboLabel}`;
    hudCombo.classList.remove('hidden');
  } else {
    hudCombo.classList.add('hidden');
  }

  if (snap.smackCountdown > 0) {
    hudFrenzy.textContent = `${snap.smackActiveEmoji} ${snap.smackActiveName.toUpperCase()} IN ${snap.smackCountdown}s!!`;
    hudFrenzy.classList.remove('hidden');
  } else if (snap.frenzySeconds > 0) {
    hudFrenzy.textContent = `🚨 2X CASH · ${snap.frenzySeconds}s`;
    hudFrenzy.classList.remove('hidden');
  } else if (snap.giantSeconds > 0) {
    hudFrenzy.textContent = `🍄 MEGA GNOME · ${snap.giantSeconds}s`;
    hudFrenzy.classList.remove('hidden');
  } else {
    hudFrenzy.classList.add('hidden');
  }

  if (snap.carryingKind === 'mega' && snap.carryingName) {
    actionPrompt.textContent = `🏋️ TEAM CARRY (${snap.coopCarriers}/${snap.coopRequired} GNOMES): ${snap.carryingName} ($${snap.carryingValue.toLocaleString()}) · WALK TO EXIT!`;
    actionPrompt.classList.remove('hidden', 'gnome-target');
    actionPrompt.classList.add('carrying');
  } else if (snap.carryingKind === 'gnome' && snap.carryingName) {
    actionPrompt.textContent = `HOLDING ${snap.carryingName.toUpperCase()}! · [F] YEET LIKE A BOWLING BALL!! · [E] PUT DOWN`;
    actionPrompt.classList.remove('hidden');
    actionPrompt.classList.add('carrying', 'gnome-target');
  } else if (snap.carryingKind === 'loot' && snap.carryingName) {
    actionPrompt.textContent = `CARRYING ${snap.carryingName} ($${snap.carryingValue}) · [F] YEET INTO GREEN EXIT! · [E] DROP`;
    actionPrompt.classList.remove('hidden', 'gnome-target');
    actionPrompt.classList.add('carrying');
  } else if (snap.nearbyTargetKind === 'mega' && snap.nearbyTargetName) {
    actionPrompt.textContent = `🏋️ [E] or CLICK — RALLY 3 GNOMES TO CO-OP LIFT ${snap.nearbyTargetName} ($${snap.nearbyTargetValue.toLocaleString()})!!`;
    actionPrompt.classList.remove('hidden', 'carrying', 'gnome-target');
  } else if (snap.nearbyTargetKind === 'snatch' && snap.nearbyTargetName) {
    actionPrompt.textContent = `[E] or CLICK — SNATCH ${snap.nearbyTargetName} ($${snap.nearbyTargetValue}) OFF BUDDY!`;
    actionPrompt.classList.remove('hidden', 'carrying', 'gnome-target');
  } else if (snap.nearbyTargetKind === 'gnome' && snap.nearbyTargetName) {
    actionPrompt.textContent = `[E] or CLICK — PICK UP ${snap.nearbyTargetName.toUpperCase()} (THEN PRESS [F] TO YEET!)`;
    actionPrompt.classList.remove('hidden', 'carrying');
    actionPrompt.classList.add('gnome-target');
  } else if (snap.nearbyTargetKind === 'loot' && snap.nearbyTargetName) {
    actionPrompt.textContent = `[E] or CLICK — GRAB ${snap.nearbyTargetName} ($${snap.nearbyTargetValue})`;
    actionPrompt.classList.remove('hidden', 'carrying', 'gnome-target');
  } else {
    actionPrompt.classList.add('hidden');
  }
}

actionPrompt.addEventListener('click', () => {
  if (actionPrompt.classList.contains('carrying')) engine.playerYeet();
  else engine.playerGrabOrDrop();
});

// Top-right toolbar
btnOpenLab.addEventListener('click', () => assetDrawer.classList.toggle('hidden'));
btnCloseLab.addEventListener('click', () => assetDrawer.classList.add('hidden'));
btnLocateTarget.addEventListener('click', () => engine.pingMissionTarget());
missionActiveRow.addEventListener('click', () => engine.pingMissionTarget());
btnRerollTarget.addEventListener('click', () => engine.rerollMissionTarget());

for (const btn of smackButtons) {
  btn.addEventListener('click', () => {
    const tool = btn.dataset.smack as SmackToolType;
    engine.triggerSmack(tool);
  });
}

btnGiantMode.addEventListener('click', () => engine.activateGiantMode());
btnHorn.addEventListener('click', () => engine.triggerChaosHorn());
btnPoster.addEventListener('click', () => {
  showWantedPoster(engine.captureWantedPosterData());
});
btnClosePoster.addEventListener('click', () => posterModal.classList.add('hidden'));
btnPosterAgain.addEventListener('click', () => {
  posterModal.classList.add('hidden');
  engine.resetHeist();
});
btnDownloadPoster.addEventListener('click', () => {
  const link = document.createElement('a');
  link.download = `gnome-heist-wanted-${Date.now()}.png`;
  link.href = posterCanvas.toDataURL('image/png');
  link.click();
});
btnLootRain.addEventListener('click', async () => {
  const lootPresets = SAMPLE_3D_PRESETS.filter((p) => p.kind === 'loot');
  for (let i = 0; i < lootPresets.length; i++) {
    const preset = lootPresets[i];
    setTimeout(async () => {
      try {
        const asset = await loadModelFromUrl(preset.url, `${preset.id}.glb`, 1.0);
        engine.dropCustomLoot(asset, preset.name, preset.value, preset.scale);
      } catch {
        // ignore single preset error
      }
    }, i * 380);
  }
});
btnSpawnCrew.addEventListener('click', () => engine.spawnChaosCrew(3));
btnReset.addEventListener('click', () => engine.resetHeist());
btnMute.addEventListener('click', () => {
  audio.muted = !audio.muted;
  btnMute.textContent = audio.muted ? '🔇' : '🔊';
});
btnViral.addEventListener('click', () => {
  const next = !engine.viralMode;
  app.classList.toggle('viral-9-16', next);
  engine.setViralMode(next);
  syncStudioControls();
  requestAnimationFrame(() => engine.onResize());
  setTimeout(() => engine.onResize(), 270);
});

btnHideUi.addEventListener('click', () => setUiHidden(!uiHidden));
btnFullscreen.addEventListener('click', () => toggleFullscreen());

railToggleUi.addEventListener('click', () => setUiHidden(!uiHidden));
railFullscreen.addEventListener('click', () => toggleFullscreen());
railExitViral.addEventListener('click', () => {
  if (engine.viralMode) {
    app.classList.remove('viral-9-16');
    engine.setViralMode(false);
    syncStudioControls();
    requestAnimationFrame(() => engine.onResize());
    setTimeout(() => engine.onResize(), 270);
  }
});
railToggleBubbles.addEventListener('click', () => {
  bubblesHidden = !bubblesHidden;
  syncStudioControls();
});

for (const btn of railSmackButtons) {
  btn.addEventListener('click', () => {
    const tool = btn.dataset.railSmack as SmackToolType;
    engine.triggerSmack(tool);
  });
}
railHorn.addEventListener('click', () => engine.triggerChaosHorn());
railRain.addEventListener('click', () => btnLootRain.click());
railMega.addEventListener('click', () => engine.activateGiantMode());
railPoster.addEventListener('click', () => {
  showWantedPoster(engine.captureWantedPosterData());
});

document.addEventListener('fullscreenchange', () => {
  syncStudioControls();
  requestAnimationFrame(() => engine.onResize());
  setTimeout(() => engine.onResize(), 160);
});
document.addEventListener('webkitfullscreenchange', () => {
  syncStudioControls();
  requestAnimationFrame(() => engine.onResize());
  setTimeout(() => engine.onResize(), 160);
});

window.addEventListener('keydown', (e) => {
  if (
    e.target instanceof HTMLInputElement ||
    e.target instanceof HTMLTextAreaElement ||
    e.target instanceof HTMLSelectElement
  ) {
    return;
  }
  if (e.code === 'KeyH') {
    e.preventDefault();
    setUiHidden(!uiHidden);
  }
});

syncStudioControls();

// Drawer Tabs
document.querySelectorAll<HTMLButtonElement>('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const t = btn.dataset.tab!;
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
    document.getElementById('pane-loot')!.classList.toggle('hidden', t !== 'loot');
    document.getElementById('pane-character')!.classList.toggle('hidden', t !== 'character');
    document.getElementById('pane-api')!.classList.toggle('hidden', t !== 'api');
  });
});

// Scale label
lootScaleInput.addEventListener('input', () => {
  lootScaleVal.textContent = `${Number(lootScaleInput.value).toFixed(1)}x`;
});

function setStatus(el: HTMLElement, text: string, kind: 'normal' | 'ok' | 'err' = 'normal') {
  el.textContent = text;
  el.classList.remove('ok', 'err');
  if (kind !== 'normal') el.classList.add(kind);
}

// Populate 1-Click Sample 3D .GLB Presets
for (const preset of SAMPLE_3D_PRESETS) {
  const card = document.createElement('button');
  card.className = 'preset-card';
  card.dataset.preset = preset.id;
  card.innerHTML = `
    <div>
      <div class="preset-name">${preset.name}</div>
      <div class="preset-meta">${preset.kind === 'loot' ? `$${preset.value} · ` : ''}${preset.promptHint.slice(0, 44)}...</div>
    </div>
    <span class="preset-badge">${preset.tag}</span>
  `;

  if (preset.kind === 'loot') {
    card.addEventListener('click', async () => {
      setStatus(lootStatus, `Beaming ${preset.name} (.glb) into the room...`);
      try {
        const asset = await loadModelFromUrl(preset.url, `${preset.id}.glb`, 1.0);
        engine.dropCustomLoot(asset, preset.name, preset.value, preset.scale);
        setStatus(lootStatus, `Dropped ${preset.name} ($${preset.value})! Watch the burglar crew rush it!`, 'ok');
      } catch (err) {
        setStatus(lootStatus, `Failed to load preset: ${(err as Error).message}`, 'err');
      }
    });
    lootPresetList.appendChild(card);
  } else {
    card.addEventListener('click', async () => {
      setStatus(charStatus, `Swapping into ${preset.name} (.glb)...`);
      try {
        const asset = await loadModelFromUrl(preset.url, `${preset.id}.glb`, 1.35, true);
        const mode = engine.applyCustomCharacter(asset, preset.name, applyToCrewCheck.checked);
        const note =
          mode === 'clip'
            ? 'Embedded walk clip active!'
            : mode === 'bones'
            ? asset.autoSkinned
              ? 'Auto-rigged real leg stride & arm swing active!'
              : 'Real leg stride & natural arm swing active!'
            : 'Steady character walk active!';
        setStatus(
          charStatus,
          `Swapped ${applyToCrewCheck.checked ? 'entire crew' : 'player'} to ${preset.name}! ${note}`,
          'ok'
        );
      } catch (err) {
        setStatus(charStatus, `Character swap failed: ${(err as Error).message}`, 'err');
      }
    });
    charPresetList.appendChild(card);
  }
}

// Drag-and-drop & click upload helpers
function wireDropZone(
  zone: HTMLElement,
  input: HTMLInputElement,
  onFile: (file: File) => void
) {
  zone.addEventListener('click', () => input.click());
  input.addEventListener('change', () => {
    const f = input.files?.[0];
    if (f) onFile(f);
    input.value = '';
  });
  zone.addEventListener('dragover', (e) => {
    e.preventDefault();
    zone.classList.add('dragover');
  });
  zone.addEventListener('dragleave', () => zone.classList.remove('dragover'));
  zone.addEventListener('drop', (e) => {
    e.preventDefault();
    zone.classList.remove('dragover');
    const f = e.dataTransfer?.files?.[0];
    if (f) onFile(f);
  });
}

wireDropZone(lootDropZone, lootFileInput, async (file) => {
  setStatus(lootStatus, `Loading ${file.name}...`);
  try {
    const asset = await loadModelFromFile(file, 1.0);
    const name = lootNameInput.value.trim() || file.name.replace(/\.[^.]+$/, '');
    const value = Number(lootValueInput.value) || 1500;
    const scale = Number(lootScaleInput.value) || 1.5;
    engine.dropCustomLoot(asset, name, value, scale);
    setStatus(lootStatus, `Dropped "${name}" ($${value}) into the room!`, 'ok');
  } catch (err) {
    setStatus(lootStatus, `Model load failed: ${(err as Error).message}`, 'err');
  }
});

wireDropZone(charDropZone, charFileInput, async (file) => {
  setStatus(charStatus, `Loading & auto-rigging ${file.name}...`);
  try {
    const asset = await loadModelFromFile(file, 1.35, true);
    const label = file.name.replace(/\.[^.]+$/, '');
    const mode = engine.applyCustomCharacter(asset, label, applyToCrewCheck.checked);
    const animNote =
      mode === 'clip'
        ? `Playing ${asset.animations.length} embedded walk clip(s)!`
        : mode === 'bones'
        ? asset.autoSkinned
          ? 'Auto-rigged mesh — real leg stride & normal arm swing active!'
          : 'Detected humanoid rig — real leg stride & arm swing active!'
        : 'Applied steady character walk!';
    setStatus(charStatus, `Swapped to "${label}". ${animNote}`, 'ok');
  } catch (err) {
    setStatus(charStatus, `Character load failed: ${(err as Error).message}`, 'err');
  }
});

btnFlipFacing.addEventListener('click', () => {
  engine.flipCustomCharacterFacing();
  setStatus(charStatus, 'Flipped custom 3D character facing 180°!', 'ok');
});

btnRestoreGnomes.addEventListener('click', () => {
  engine.restoreDefaultGnomes();
  setStatus(charStatus, 'Classic Garden Gnomes restored!', 'ok');
});

// Optional Live 3D Generator API tab logic
const savedKey = sessionStorage.getItem('live_3d_api_key');
if (savedKey) liveApiKeyInput.value = savedKey;
liveApiKeyInput.addEventListener('change', () => {
  sessionStorage.setItem('live_3d_api_key', liveApiKeyInput.value.trim());
});

document.querySelectorAll<HTMLButtonElement>('[data-apimode]').forEach((btn) => {
  btn.addEventListener('click', () => {
    apiMode = btn.dataset.apimode as 'text' | 'image';
    document.querySelectorAll('[data-apimode]').forEach((b) => b.classList.toggle('active', b === btn));
    document.getElementById('api-text-box')!.classList.toggle('hidden', apiMode !== 'text');
    document.getElementById('api-image-box')!.classList.toggle('hidden', apiMode !== 'image');
  });
});

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

btnRunLiveApi.addEventListener('click', async () => {
  const apiKey = liveApiKeyInput.value.trim();
  if (!apiKey) {
    setStatus(
      apiStatus,
      'Please enter a 3D API Key first — or use the 1-Click .GLB samples in the Loot / Character tabs!',
      'err'
    );
    return;
  }

  let imageDataUrl: string | undefined;
  if (apiMode === 'image') {
    const imgFile = liveApiImageFile.files?.[0];
    if (!imgFile) {
      setStatus(apiStatus, 'Please select a photo (.png / .jpg) for Image-to-3D first.', 'err');
      return;
    }
    imageDataUrl = await readFileAsDataUrl(imgFile);
  }

  btnRunLiveApi.disabled = true;
  try {
    const glbUrl = await generateWithLive3DApi({
      apiKey,
      mode: apiMode,
      prompt: liveApiPromptInput.value.trim(),
      imageDataUrl,
      onStatus: (m) => setStatus(apiStatus, m),
    });
    setStatus(apiStatus, 'Downloading generated 3D GLB into scene...');
    const role = liveApiRole.value;
    const asset = await loadModelFromUrl(
      glbUrl,
      'live-3d.glb',
      role === 'character' ? 1.35 : 1.0,
      role === 'character'
    );
    if (role === 'character') {
      engine.applyCustomCharacter(asset, 'Custom AI 3D Character', true);
      setStatus(apiStatus, 'Live 3D character swapped onto the entire crew!', 'ok');
    } else {
      const label = apiMode === 'text' ? liveApiPromptInput.value.trim().slice(0, 26) : 'Scanned Desk Item';
      engine.dropCustomLoot(asset, label, 2500, 1.55);
      setStatus(apiStatus, `Live 3D loot "${label}" dropped into the room!`, 'ok');
    }
  } catch (err) {
    setStatus(apiStatus, `${(err as Error).message}`, 'err');
  } finally {
    btnRunLiveApi.disabled = false;
  }
});
