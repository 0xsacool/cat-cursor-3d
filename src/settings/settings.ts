import { CAT_BREEDS, getBreedById } from '../cat/breeds';
import { CatStickerEngine } from '../cat/CatStickerEngine';
import { CAT_HOME_LIST, drawHomeBack, drawHomeFront, getHomeMeta } from '../cat/homeRenderer';
import { getAtlasUrlForSettings, preloadAllAtlases, SPRITE_ATLAS_URLS } from '../cat/spriteAtlases';
import { DemoActionType } from '../overlay/overlay';
import { CatBreedId, CatHomeStyle, CatSettings, DEFAULT_SETTINGS, FpsLimit, PointerStyle } from '../types';

function poseBackgroundPosition(poseIdx: number): string {
  const col = poseIdx % 4;
  const row = Math.floor(poseIdx / 4);
  const xPct = (col / 3) * 100;
  const yPct = row * 100;
  return `${xPct}% ${yPct}%`;
}

async function bootstrapSettings(): Promise<void> {
  preloadAllAtlases().catch(() => {});

  const api = window.catCursorAPI;
  let state: CatSettings = api ? await api.getSettings() : { ...DEFAULT_SETTINGS };
  let isParkedInHome = api?.getHomeState ? await api.getHomeState() : false;

  const previewCanvas = document.getElementById('preview-canvas') as HTMLCanvasElement;
  const previewEngine = new CatStickerEngine({
    canvas: previewCanvas,
    previewMode: true,
    initialSettings: { ...state, visible: true }
  });
  previewEngine.start();

  const resizePreview = () => {
    const rect = previewCanvas.parentElement?.getBoundingClientRect();
    if (rect) previewEngine.resize(rect.width, rect.height);
  };
  resizePreview();
  window.addEventListener('resize', resizePreview);

  previewCanvas.addEventListener('pointerdown', (e) => {
    previewEngine.onMouseDown(e.button);
  });

  // DOM References
  const breedGrid = document.getElementById('breed-grid')!;
  const customColorsBox = document.getElementById('custom-colors')!;
  const btnToggleVisible = document.getElementById('btn-toggle-visible')!;
  const lblActiveTitle = document.getElementById('lbl-active-title')!;
  const lblActiveSub = document.getElementById('lbl-active-sub')!;
  const companionSprite = document.getElementById('companion-sprite')!;
  const companionName = document.getElementById('companion-name')!;
  const topAvatarSprite = document.getElementById('top-avatar-sprite')!;
  const btnQuit = document.getElementById('btn-quit')!;

  const tabButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.tab-pill'));
  const tabPanes: Record<string, HTMLElement> = {
    pets: document.getElementById('tab-pets')!,
    home: document.getElementById('tab-home')!,
    cursor: document.getElementById('tab-cursor')!,
    general: document.getElementById('tab-general')!
  };

  const switchTab = (tabName: 'pets' | 'home' | 'cursor' | 'general') => {
    for (const btn of tabButtons) {
      btn.classList.toggle('active', btn.dataset.tab === tabName);
    }
    for (const [k, pane] of Object.entries(tabPanes)) {
      pane.classList.toggle('active', k === tabName);
    }
  };
  for (const btn of tabButtons) {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab as 'pets' | 'home' | 'cursor' | 'general'));
  }

  document.getElementById('top-btn-pets')!.addEventListener('click', () => switchTab('pets'));
  document.getElementById('top-avatar-btn')!.addEventListener('click', () => switchTab('pets'));
  document.getElementById('top-btn-gear')!.addEventListener('click', () => switchTab('cursor'));

  // 6 Interactive Pose State Cards below the golden rug
  const stateCards = Array.from(document.querySelectorAll<HTMLButtonElement>('.state-card'));
  const stateSprites = Array.from(document.querySelectorAll<HTMLElement>('.state-sprite'));

  const runDemo = (demo: DemoActionType) => {
    if (demo === 'walk') previewEngine.triggerWalkDemo();
    else if (demo === 'click') previewEngine.triggerClickDemo();
    else if (demo === 'scroll') previewEngine.triggerScrollDemo();
    else if (demo === 'dizzy') previewEngine.triggerDizzy();
    else if (demo === 'sleep') previewEngine.triggerSleepDemo();
    else if (demo === 'meow') previewEngine.triggerMeowDemo();
    api?.triggerDemoAction(demo);
  };

  for (const card of stateCards) {
    card.addEventListener('click', () => {
      const demo = card.dataset.demo as DemoActionType;
      stateCards.forEach((c) => c.classList.toggle('active', c === card));
      runDemo(demo);
    });
  }

  // "All states" button cycles through a quick showcase
  let showcaseTimer = 0;
  document.getElementById('top-btn-states')!.addEventListener('click', () => {
    if (showcaseTimer) clearInterval(showcaseTimer);
    const seq: DemoActionType[] = ['walk', 'click', 'scroll', 'dizzy', 'sleep', 'meow'];
    let idx = 0;
    const step = () => {
      if (idx >= seq.length) {
        clearInterval(showcaseTimer);
        showcaseTimer = 0;
        stateCards.forEach((c) => c.classList.remove('active'));
        return;
      }
      const d = seq[idx++];
      stateCards.forEach((c) => c.classList.toggle('active', c.dataset.demo === d));
      runDemo(d);
    };
    step();
    showcaseTimer = window.setInterval(step, 1200);
  });

  // Form inputs
  const colorBody = document.getElementById('color-body') as HTMLInputElement;
  const colorAccent = document.getElementById('color-accent') as HTMLInputElement;
  const colorEye = document.getElementById('color-eye') as HTMLInputElement;

  const modeFollow = document.getElementById('mode-follow')!;
  const modeCursor = document.getElementById('mode-cursor')!;
  const ptrButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.ptr-card'));

  const chkShowHome = document.getElementById('chk-show-home') as HTMLInputElement;
  const homeStyleGrid = document.getElementById('home-style-grid')!;
  const btnParkHome = document.getElementById('btn-park-home') as HTMLButtonElement;
  const btnResetHome = document.getElementById('btn-reset-home') as HTMLButtonElement;
  const lblHomeStatus = document.getElementById('lbl-home-status')!;

  const rangeSize = document.getElementById('range-size') as HTMLInputElement;
  const valSize = document.getElementById('val-size')!;
  const rangeSpeed = document.getElementById('range-speed') as HTMLInputElement;
  const valSpeed = document.getElementById('val-speed')!;
  const rangeDist = document.getElementById('range-dist') as HTMLInputElement;
  const valDist = document.getElementById('val-dist')!;
  const chkSeamJump = document.getElementById('chk-seam-jump') as HTMLInputElement;
  const chkCollar = document.getElementById('chk-collar') as HTMLInputElement;

  const chkSound = document.getElementById('chk-sound') as HTMLInputElement;
  const rangeVol = document.getElementById('range-vol') as HTMLInputElement;
  const valVol = document.getElementById('val-vol')!;
  const chkEco = document.getElementById('chk-eco') as HTMLInputElement;
  const chkStartup = document.getElementById('chk-startup') as HTMLInputElement;
  const fpsButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.fps-btn'));

  // Build 5-Style Cat Home Cards with live Soft-Matte Vinyl thumbnails
  const homeButtons = new Map<CatHomeStyle, HTMLButtonElement>();
  for (const hMeta of CAT_HOME_LIST) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'home-card';
    btn.dataset.homeStyle = hMeta.id;

    const thumb = document.createElement('canvas');
    thumb.className = 'home-thumb';
    thumb.width = 144;
    thumb.height = 120;
    const tctx = thumb.getContext('2d');
    if (tctx) {
      tctx.scale(2, 2);
      const scale = hMeta.id === 'condo' ? 0.44 : 0.62;
      const cx = 36;
      const cy = hMeta.id === 'condo' ? 55 : 49;
      drawHomeBack(tctx, { style: hMeta.id, cx, cy, scale });
      drawHomeFront(tctx, { style: hMeta.id, cx, cy, scale });
    }

    const nameSpan = document.createElement('span');
    nameSpan.className = 'pet-name';
    nameSpan.textContent = hMeta.nameTh;

    btn.appendChild(thumb);
    btn.appendChild(nameSpan);
    btn.addEventListener('click', () => {
      patch({ homeStyle: hMeta.id, showHome: true });
    });

    homeStyleGrid.appendChild(btn);
    homeButtons.set(hMeta.id, btn);
  }

  // Build Pet Cards with real Soft-Matte Vinyl thumbnails + real photo badges for My Cats
  const breedButtons = new Map<CatBreedId, HTMLButtonElement>();
  const addGroupLabel = (text: string) => {
    const label = document.createElement('div');
    label.className = 'breed-group-label';
    label.textContent = text;
    breedGrid.appendChild(label);
  };

  const appendPetCard = (
    container: HTMLElement,
    id: CatBreedId,
    nameTh: string,
    photo?: string
  ) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pet-card';

    if (id === 'custom') {
      btn.innerHTML = `
        <span class="custom-wheel"></span>
        <span class="pet-name">${nameTh}</span>
      `;
    } else {
      const atlasUrl = SPRITE_ATLAS_URLS[id];
      const badge = photo
        ? `<span class="pet-photo-badge" style="background-image:url('${photo}')" title="รูปถ่ายต้นฉบับ"></span>`
        : '';
      btn.innerHTML = `
        ${badge}
        <span class="pet-sprite" style="background-image:url('${atlasUrl}');background-position:0% 0%;"></span>
        <span class="pet-name">${nameTh}</span>
      `;
    }

    btn.addEventListener('click', () => {
      const autoCollar = id === 'mine-black';
      patch({ breed: id, ...(autoCollar ? { showCollar: true } : id === 'black' ? { showCollar: false } : {}) });
      previewEngine.triggerMeowDemo();
    });

    container.appendChild(btn);
    breedButtons.set(id, btn);
  };

  const mineBreeds = CAT_BREEDS.filter((b) => b.group === 'mine');
  const presetBreeds = CAT_BREEDS.filter((b) => b.group !== 'mine');

  if (mineBreeds.length) {
    addGroupLabel('🏠 แมวของฉัน (จากรูปจริง)');
    const mineGrid = document.createElement('div');
    mineGrid.className = 'breed-subgrid cols-2';
    for (const b of mineBreeds) {
      appendPetCard(mineGrid, b.id, b.nameTh, b.photo);
    }
    breedGrid.appendChild(mineGrid);
    addGroupLabel('✨ สายพันธุ์ทั้งหมด');
  }

  const presetGrid = document.createElement('div');
  presetGrid.className = 'breed-subgrid cols-3';
  for (const b of presetBreeds) {
    appendPetCard(presetGrid, b.id, b.nameTh);
  }
  appendPetCard(presetGrid, 'custom', 'ปรับสีเอง');
  breedGrid.appendChild(presetGrid);

  async function patch(partial: Partial<CatSettings>): Promise<void> {
    state = api ? await api.updateSettings(partial) : { ...state, ...partial };
    syncUI();
  }

  function syncUI(): void {
    previewEngine.applySettings({ ...state, visible: true });

    for (const [id, btn] of breedButtons.entries()) {
      btn.classList.toggle('active', state.breed === id);
    }
    customColorsBox.classList.toggle('hidden', state.breed !== 'custom');

    for (const [hId, btn] of homeButtons.entries()) {
      btn.classList.toggle('active', (state.homeStyle ?? 'condo') === hId);
    }
    chkShowHome.checked = state.showHome ?? true;

    const activeHomeName = getHomeMeta(state.homeStyle ?? 'condo').nameTh;
    btnParkHome.classList.toggle('resting', isParkedInHome);
    btnParkHome.textContent = isParkedInHome ? '☀️ เรียกน้องออกมาเดิน' : `🏠 ส่งน้องไปนอนใน${activeHomeName}`;
    lblHomeStatus.textContent = isParkedInHome
      ? `น้องกำลังนอนพักใน${activeHomeName} (หยุดเดินตามเมาส์แล้ว)`
      : `กำลังวิ่งตามเมาส์ — ลากน้องไปวางบน${activeHomeName}ได้เลย`;

    const b = getBreedById(state.breed);
    companionName.textContent = b ? `${b.nameTh} · ${b.name}` : 'ปรับสีเอง · Custom';

    const activeAtlasUrl = getAtlasUrlForSettings(state);
    companionSprite.style.backgroundImage = `url('${activeAtlasUrl}')`;
    topAvatarSprite.style.backgroundImage = `url('${activeAtlasUrl}')`;

    for (const el of stateSprites) {
      const poseIdx = Number(el.dataset.pose ?? '0');
      el.style.backgroundImage = `url('${activeAtlasUrl}')`;
      el.style.backgroundPosition = poseBackgroundPosition(poseIdx);
    }

    btnToggleVisible.classList.toggle('on', state.visible);
    btnToggleVisible.setAttribute('aria-checked', String(state.visible));
    lblActiveTitle.textContent = state.visible ? 'เปิดใช้งานน้องแมว' : 'ซ่อนน้องแมวชั่วคราว';
    lblActiveSub.textContent = !state.visible
      ? 'กดสวิตช์หรือ Ctrl+Shift+C เพื่อแสดง'
      : isParkedInHome
        ? `กำลังนอนพักใน${activeHomeName} (ไม่ตามเมาส์)`
        : 'กำลังวิ่งตามเมาส์บนหน้าจอ';

    colorBody.value = state.customBody;
    colorAccent.value = state.customAccent;
    colorEye.value = state.customEye;

    modeFollow.classList.toggle('active', state.mode === 'follow');
    modeCursor.classList.toggle('active', state.mode === 'cursor');

    for (const btn of ptrButtons) {
      btn.classList.toggle('active', btn.dataset.ptr === state.pointerStyle);
    }

    rangeSize.value = String(Math.round(state.size * 100));
    valSize.textContent = `${Math.round(state.size * 100)}%`;

    rangeSpeed.value = String(Math.round(state.speed * 100));
    valSpeed.textContent = `${state.speed.toFixed(1)}x`;

    rangeDist.value = String(Math.round(state.followDistance));
    valDist.textContent = `${Math.round(state.followDistance)} px`;

    chkSeamJump.checked = state.seamJump ?? true;
    chkCollar.checked = state.showCollar;

    chkSound.checked = state.soundEnabled;
    rangeVol.value = String(Math.round(state.soundVolume * 100));
    valVol.textContent = `${Math.round(state.soundVolume * 100)}%`;

    chkEco.checked = state.ecoSleep;
    chkStartup.checked = state.launchAtStartup;

    for (const btn of fpsButtons) {
      btn.classList.toggle('active', Number(btn.dataset.fps) === state.fpsLimit);
    }
  }

  // Event Listeners
  btnToggleVisible.addEventListener('click', () => patch({ visible: !state.visible }));
  btnQuit.addEventListener('click', () => api?.quitApp());

  chkShowHome.addEventListener('change', () => patch({ showHome: chkShowHome.checked }));
  btnParkHome.addEventListener('click', () => {
    if (api?.toggleParkInHome) {
      api.toggleParkInHome();
    } else {
      isParkedInHome = !isParkedInHome;
      if (isParkedInHome) previewEngine.triggerSleepDemo();
      else previewEngine.triggerMeowDemo();
      syncUI();
    }
  });
  btnResetHome.addEventListener('click', () => {
    if (api?.resetHomePosition) {
      api.resetHomePosition();
    } else {
      patch({ homeX: null, homeY: null, showHome: true });
    }
  });

  colorBody.addEventListener('input', () => patch({ customBody: colorBody.value, breed: 'custom' }));
  colorAccent.addEventListener('input', () => patch({ customAccent: colorAccent.value, breed: 'custom' }));
  colorEye.addEventListener('input', () => patch({ customEye: colorEye.value, breed: 'custom' }));

  modeFollow.addEventListener('click', () => patch({ mode: 'follow' }));
  modeCursor.addEventListener('click', () => patch({ mode: 'cursor' }));
  for (const btn of ptrButtons) {
    btn.addEventListener('click', () => patch({ pointerStyle: btn.dataset.ptr as PointerStyle }));
  }

  rangeSize.addEventListener('input', () => patch({ size: Number(rangeSize.value) / 100 }));
  rangeSpeed.addEventListener('input', () => patch({ speed: Number(rangeSpeed.value) / 100 }));
  rangeDist.addEventListener('input', () => patch({ followDistance: Number(rangeDist.value) }));
  chkSeamJump.addEventListener('change', () => patch({ seamJump: chkSeamJump.checked }));
  chkCollar.addEventListener('change', () => patch({ showCollar: chkCollar.checked }));

  chkSound.addEventListener('change', () => patch({ soundEnabled: chkSound.checked }));
  rangeVol.addEventListener('input', () => patch({ soundVolume: Number(rangeVol.value) / 100 }));
  chkEco.addEventListener('change', () => patch({ ecoSleep: chkEco.checked }));
  chkStartup.addEventListener('change', () => patch({ launchAtStartup: chkStartup.checked }));

  for (const btn of fpsButtons) {
    btn.addEventListener('click', () => patch({ fpsLimit: Number(btn.dataset.fps) as FpsLimit }));
  }

  api?.onSettingsChanged((next) => {
    state = next;
    syncUI();
  });

  api?.onHomeStateChanged?.((inHome) => {
    isParkedInHome = Boolean(inHome);
    syncUI();
  });

  syncUI();
}

bootstrapSettings();
