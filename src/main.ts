import './styles.css';
import { audio } from './game/audio';
import { HeistEngine } from './game/HeistEngine';
import {
  generateWithMeshyApi,
  loadModelFromFile,
  loadModelFromUrl,
} from './game/modelLoader';
import { HudSnapshot, SAMPLE_MESHY_PRESETS } from './game/types';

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

const btnOpenLab = document.getElementById('btn-open-lab')!;
const btnCloseLab = document.getElementById('btn-close-lab')!;
const meshyDrawer = document.getElementById('meshy-drawer')!;
const btnLootRain = document.getElementById('btn-loot-rain')!;
const btnGiantMode = document.getElementById('btn-giant-mode')!;
const btnHorn = document.getElementById('btn-horn')!;
const btnSpawnCrew = document.getElementById('btn-spawn-crew')!;
const btnViral = document.getElementById('btn-viral')!;
const btnReset = document.getElementById('btn-reset')!;
const btnMute = document.getElementById('btn-mute')!;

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
const btnRestoreGnomes = document.getElementById('btn-restore-gnomes')!;
const charStatus = document.getElementById('char-status')!;

const meshyApiKeyInput = document.getElementById('meshy-api-key') as HTMLInputElement;
const meshyPromptInput = document.getElementById('meshy-prompt') as HTMLTextAreaElement;
const meshyImageFile = document.getElementById('meshy-image-file') as HTMLInputElement;
const meshyTargetRole = document.getElementById('meshy-target-role') as HTMLSelectElement;
const btnRunMeshyApi = document.getElementById('btn-run-meshy-api') as HTMLButtonElement;
const apiStatus = document.getElementById('api-status')!;

let apiMode: 'text' | 'image' = 'text';

const engine = new HeistEngine(canvasWrap, bubbleLayer, renderHud);
engine.start();

function renderHud(snap: HudSnapshot) {
  hudCash.textContent = `$${snap.cash.toLocaleString()}`;
  hudStolen.textContent = `${snap.stolenCount} / ${snap.stolenCount + snap.remainingLoot}`;
  hudChaos.textContent = String(snap.chaosScore);
  hudNoiseFill.style.width = `${snap.noiseLevel}%`;
  activeCharName.textContent = snap.activeCharacterName;
  btnMute.textContent = snap.muted ? '🔇' : '🔊';
  btnViral.classList.toggle('active', snap.viralMode);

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

  if (snap.frenzySeconds > 0) {
    hudFrenzy.textContent = `🚨 2X CASH · ${snap.frenzySeconds}s`;
    hudFrenzy.classList.remove('hidden');
  } else if (snap.giantSeconds > 0) {
    hudFrenzy.textContent = `🍄 MEGA GNOME · ${snap.giantSeconds}s`;
    hudFrenzy.classList.remove('hidden');
  } else {
    hudFrenzy.classList.add('hidden');
  }

  if (snap.carryingKind === 'gnome' && snap.carryingName) {
    actionPrompt.textContent = `HOLDING ${snap.carryingName.toUpperCase()}! · [F] YEET LIKE A BOWLING BALL!! · [E] PUT DOWN`;
    actionPrompt.classList.remove('hidden');
    actionPrompt.classList.add('carrying', 'gnome-target');
  } else if (snap.carryingKind === 'loot' && snap.carryingName) {
    actionPrompt.textContent = `CARRYING ${snap.carryingName} ($${snap.carryingValue}) · [F] YEET INTO GREEN EXIT! · [E] DROP`;
    actionPrompt.classList.remove('hidden', 'gnome-target');
    actionPrompt.classList.add('carrying');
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
btnOpenLab.addEventListener('click', () => meshyDrawer.classList.toggle('hidden'));
btnCloseLab.addEventListener('click', () => meshyDrawer.classList.add('hidden'));
btnGiantMode.addEventListener('click', () => engine.activateGiantMode());
btnHorn.addEventListener('click', () => engine.triggerChaosHorn());
btnLootRain.addEventListener('click', async () => {
  const lootPresets = SAMPLE_MESHY_PRESETS.filter((p) => p.kind === 'loot');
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
  setTimeout(() => engine.onResize(), 260);
});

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

// Populate 1-Click Sample Meshy .GLB Presets
function setStatus(el: HTMLElement, text: string, kind: 'normal' | 'ok' | 'err' = 'normal') {
  el.textContent = text;
  el.classList.remove('ok', 'err');
  if (kind !== 'normal') el.classList.add(kind);
}

for (const preset of SAMPLE_MESHY_PRESETS) {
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
        setStatus(lootStatus, `Dropped ${preset.name} ($${preset.value})! Watch the gnome crew rush it!`, 'ok');
      } catch (err) {
        setStatus(lootStatus, `Failed to load preset: ${(err as Error).message}`, 'err');
      }
    });
    lootPresetList.appendChild(card);
  } else {
    card.addEventListener('click', async () => {
      setStatus(charStatus, `Swapping into ${preset.name} (.glb)...`);
      try {
        const asset = await loadModelFromUrl(preset.url, `${preset.id}.glb`, 1.35);
        engine.applyCustomCharacter(asset, preset.name, applyToCrewCheck.checked);
        setStatus(
          charStatus,
          `Swapped ${applyToCrewCheck.checked ? 'entire crew' : 'player'} to ${preset.name}!`,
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
    setStatus(lootStatus, `Dropped "${name}" ($${value}) onto the desk!`, 'ok');
  } catch (err) {
    setStatus(lootStatus, `Model load failed: ${(err as Error).message}`, 'err');
  }
});

wireDropZone(charDropZone, charFileInput, async (file) => {
  setStatus(charStatus, `Loading character ${file.name}...`);
  try {
    const asset = await loadModelFromFile(file, 1.35);
    const label = file.name.replace(/\.[^.]+$/, '');
    engine.applyCustomCharacter(asset, label, applyToCrewCheck.checked);
    const animNote =
      asset.animations.length > 0
        ? `Playing ${asset.animations.length} embedded rig clip(s)!`
        : 'Applied cartoon waddle animation!';
    setStatus(charStatus, `Swapped to "${label}". ${animNote}`, 'ok');
  } catch (err) {
    setStatus(charStatus, `Character load failed: ${(err as Error).message}`, 'err');
  }
});

btnRestoreGnomes.addEventListener('click', () => {
  engine.restoreDefaultGnomes();
  setStatus(charStatus, 'Classic Garden Gnomes restored!', 'ok');
});

// Live Meshy API tab logic
const savedKey = sessionStorage.getItem('meshy_api_key');
if (savedKey) meshyApiKeyInput.value = savedKey;
meshyApiKeyInput.addEventListener('change', () => {
  sessionStorage.setItem('meshy_api_key', meshyApiKeyInput.value.trim());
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

btnRunMeshyApi.addEventListener('click', async () => {
  const apiKey = meshyApiKeyInput.value.trim();
  if (!apiKey) {
    setStatus(
      apiStatus,
      'Please enter a Meshy API Key first — or use the 1-Click .GLB samples in the Loot / Character tabs!',
      'err'
    );
    return;
  }

  let imageDataUrl: string | undefined;
  if (apiMode === 'image') {
    const imgFile = meshyImageFile.files?.[0];
    if (!imgFile) {
      setStatus(apiStatus, 'Please select a photo (.png / .jpg) for Image-to-3D first.', 'err');
      return;
    }
    imageDataUrl = await readFileAsDataUrl(imgFile);
  }

  btnRunMeshyApi.disabled = true;
  try {
    const glbUrl = await generateWithMeshyApi({
      apiKey,
      mode: apiMode,
      prompt: meshyPromptInput.value.trim(),
      imageDataUrl,
      onStatus: (m) => setStatus(apiStatus, m),
    });
    setStatus(apiStatus, 'Downloading generated Meshy GLB into scene...');
    const role = meshyTargetRole.value;
    const asset = await loadModelFromUrl(glbUrl, 'meshy-live.glb', role === 'character' ? 1.35 : 1.0);
    if (role === 'character') {
      engine.applyCustomCharacter(asset, 'Meshy Live Character', true);
      setStatus(apiStatus, 'Live Meshy 3D character swapped onto the entire crew!', 'ok');
    } else {
      const label = apiMode === 'text' ? meshyPromptInput.value.trim().slice(0, 26) : 'Scanned Desk Item';
      engine.dropCustomLoot(asset, label, 2500, 1.55);
      setStatus(apiStatus, `Live Meshy 3D loot "${label}" dropped into the room!`, 'ok');
    }
  } catch (err) {
    setStatus(apiStatus, `${(err as Error).message}`, 'err');
  } finally {
    btnRunMeshyApi.disabled = false;
  }
});
