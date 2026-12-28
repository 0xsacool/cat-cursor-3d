import { CAT_BREEDS, getBreedById } from '../cat/breeds';
import { CatStickerEngine } from '../cat/CatStickerEngine';
import { CatBreedId, CatSettings, DEFAULT_SETTINGS, FpsLimit, PointerStyle } from '../types';

async function bootstrapSettings(): Promise<void> {
  const api = window.catCursorAPI;
  let state: CatSettings = api ? await api.getSettings() : { ...DEFAULT_SETTINGS };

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

  // DOM Elements
  const breedGrid = document.getElementById('breed-grid')!;
  const customColorsBox = document.getElementById('custom-colors')!;
  const breedPill = document.getElementById('preview-breed-pill')!;
  const btnToggleVisible = document.getElementById('btn-toggle-visible')!;
  const btnMeow = document.getElementById('btn-meow')!;
  const btnScroll = document.getElementById('btn-scroll')!;
  const btnDizzy = document.getElementById('btn-dizzy')!;
  const btnNap = document.getElementById('btn-nap')!;
  const btnCollar = document.getElementById('btn-collar')!;

  const colorBody = document.getElementById('color-body') as HTMLInputElement;
  const colorAccent = document.getElementById('color-accent') as HTMLInputElement;
  const colorEye = document.getElementById('color-eye') as HTMLInputElement;

  const modeFollow = document.getElementById('mode-follow')!;
  const modeCursor = document.getElementById('mode-cursor')!;
  const ptrButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.ptr-btn'));

  const rangeSize = document.getElementById('range-size') as HTMLInputElement;
  const valSize = document.getElementById('val-size')!;
  const rangeSpeed = document.getElementById('range-speed') as HTMLInputElement;
  const valSpeed = document.getElementById('val-speed')!;
  const rangeDist = document.getElementById('range-dist') as HTMLInputElement;
  const valDist = document.getElementById('val-dist')!;

  const chkSound = document.getElementById('chk-sound') as HTMLInputElement;
  const rangeVol = document.getElementById('range-vol') as HTMLInputElement;
  const valVol = document.getElementById('val-vol')!;
  const chkEco = document.getElementById('chk-eco') as HTMLInputElement;
  const chkStartup = document.getElementById('chk-startup') as HTMLInputElement;
  const fpsButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.fps-btn'));

  // Build breed cards: "My cats" (from real photos) first, then 8 presets + Custom
  type Card = { id: CatBreedId; nameTh: string; nameEn: string; bg: string; dot: string; photo?: string; group: 'mine' | 'preset' };
  const toCard = (b: (typeof CAT_BREEDS)[number]): Card => ({
    id: b.id,
    nameTh: b.nameTh,
    nameEn: b.name,
    bg: b.palette.body,
    dot: b.palette.eyeLeft,
    photo: b.photo,
    group: b.group === 'mine' ? 'mine' : 'preset'
  });
  const mineCards = CAT_BREEDS.filter((b) => b.group === 'mine').map(toCard);
  const presetCards: Card[] = [
    ...CAT_BREEDS.filter((b) => b.group !== 'mine').map(toCard),
    {
      id: 'custom',
      nameTh: 'ปรับสีเอง',
      nameEn: 'Custom',
      bg: 'conic-gradient(#f59e0b, #ec4899, #6366f1, #10b981, #f59e0b)',
      dot: '#ffffff',
      group: 'preset'
    }
  ];

  const breedButtons = new Map<CatBreedId, HTMLButtonElement>();
  const addGroupLabel = (text: string) => {
    const label = document.createElement('div');
    label.className = 'breed-group-label';
    label.textContent = text;
    breedGrid.appendChild(label);
  };
  const appendCard = (container: HTMLElement, item: Card) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = item.photo ? 'breed-btn mine' : 'breed-btn';
    const swatch = item.photo
      ? `<span class="swatch photo" style="background-image:url('${item.photo}')">
           <span class="swatch-dot" style="background:${item.bg}"></span>
         </span>`
      : `<span class="swatch" style="background:${item.bg}">
           <span class="swatch-dot" style="background:${item.dot}"></span>
         </span>`;
    btn.innerHTML = `
      ${swatch}
      <span class="breed-meta">
        <span class="breed-name">${item.nameTh}</span>
        <span class="breed-sub">${item.nameEn}</span>
      </span>
    `;
    btn.addEventListener('click', () => {
      const autoCollar = item.id === 'mine-calico' || item.id === 'mine-black' || item.id === 'mine-tortie';
      patch({ breed: item.id, ...(autoCollar ? { showCollar: true } : {}) });
      previewEngine.triggerMeowDemo();
    });
    container.appendChild(btn);
    breedButtons.set(item.id, btn);
  };

  if (mineCards.length) {
    addGroupLabel('🏠 แมวของฉัน (สร้างจากรูปจริง)');
    const mineGrid = document.createElement('div');
    mineGrid.className = 'breed-subgrid cols-2';
    mineCards.forEach((c) => appendCard(mineGrid, c));
    breedGrid.appendChild(mineGrid);
    addGroupLabel('✨ สายพันธุ์สำเร็จรูป');
  }
  const presetGrid = document.createElement('div');
  presetGrid.className = 'breed-subgrid cols-3';
  presetCards.forEach((c) => appendCard(presetGrid, c));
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

    const b = getBreedById(state.breed);
    breedPill.textContent = b ? `${b.nameTh} · ${b.name}` : 'ปรับสีเอง · Custom';

    btnToggleVisible.textContent = state.visible ? 'แสดงน้องแมวอยู่' : 'ซ่อนน้องแมวอยู่';
    btnToggleVisible.classList.toggle('primary', state.visible);
    btnCollar.textContent = state.showCollar ? '🔔 ปลอกคอ: เปิด' : '🔔 ปลอกคอ: ปิด';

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

    chkSound.checked = state.soundEnabled;
    rangeVol.value = String(Math.round(state.soundVolume * 100));
    valVol.textContent = `${Math.round(state.soundVolume * 100)}%`;

    chkEco.checked = state.ecoSleep;
    chkStartup.checked = state.launchAtStartup;

    for (const btn of fpsButtons) {
      btn.classList.toggle('active', Number(btn.dataset.fps) === state.fpsLimit);
    }
  }

  // Event listeners
  btnToggleVisible.addEventListener('click', () => patch({ visible: !state.visible }));
  btnMeow.addEventListener('click', () => {
    previewEngine.triggerMeowDemo();
    api?.triggerDemoAction('meow');
  });
  btnScroll.addEventListener('click', () => {
    previewEngine.triggerScrollDemo();
  });
  btnDizzy.addEventListener('click', () => {
    previewEngine.triggerDizzy();
    api?.triggerDemoAction('dizzy');
  });
  btnNap.addEventListener('click', () => {
    previewEngine.triggerSleepDemo();
  });
  btnCollar.addEventListener('click', () => patch({ showCollar: !state.showCollar }));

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

  syncUI();
}

bootstrapSettings();
