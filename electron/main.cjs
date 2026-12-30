const {
  app,
  BrowserWindow,
  Tray,
  Menu,
  nativeImage,
  ipcMain,
  screen,
  globalShortcut
} = require('electron');
const path = require('path');
const fs = require('fs');
const { createCatTrayPngBuffer } = require('./tray-icon.cjs');
const { WindowsMouseHook } = require('./mouse-hook.cjs');
const { GlobalCatSimulator } = require('./cat-sim.cjs');

const DEFAULT_SETTINGS = {
  breed: 'black',
  customBody: '#2b2d36',
  customAccent: '#f4a261',
  customEye: '#f5b82e',
  showCollar: false,
  size: 1.0,
  speed: 1.0,
  followDistance: 52,
  seamJump: true,
  showHome: true,
  homeStyle: 'condo',
  homeX: null,
  homeY: null,
  mode: 'follow',
  pointerStyle: 'dot',
  fpsLimit: 60,
  ecoSleep: true,
  sleepAfterSec: 7,
  soundEnabled: true,
  soundVolume: 0.45,
  visible: true,
  launchAtStartup: false
};

const HOME_MENU_STYLES = [
  { id: 'condo', label: '🏢 คอนโด' },
  { id: 'cushion', label: '🛋️ เบาะ' },
  { id: 'basket', label: '🧺 ตะกร้า' },
  { id: 'box', label: '📦 กล่องลัง' },
  { id: 'bed', label: '🛏️ เตียงนอน' }
];

const BREED_MENU_ITEMS = [
  { id: 'mine-calico', label: '🏠 สามสีหน้าลาย (แมวของฉัน)' },
  { id: 'mine-tabby', label: '🏠 ลายสลิดน้ำตาล (แมวของฉัน)' },
  { id: 'mine-black', label: '🏠 ดำปลอกคอแดง (แมวของฉัน)' },
  { id: 'mine-tortie', label: '🏠 กระดองเต่าถุงเท้าขาว (แมวของฉัน)' },
  { id: 'black', label: 'แมวดำ (Midnight)' },
  { id: 'orange', label: 'แมวส้ม (Marmalade)' },
  { id: 'calico', label: 'แมวสามสี (Mochi)' },
  { id: 'tuxedo', label: 'แมวทักซิโด้ (Oreo)' },
  { id: 'siamese', label: 'แมววิเชียรมาศ (Siamese)' },
  { id: 'khaomanee', label: 'แมวขาวมณี (Khao Manee)' },
  { id: 'blue', label: 'แมวเทาบริติช (Misty)' },
  { id: 'sakura', label: 'แมวซากุระ (Sakura)' }
];

// Map<displayId, { id, bounds, win, ready, wasActive, capturingMouse }>
const overlayWindows = new Map();
let settingsWin = null;
let tray = null;
let trayIconImage = null;
let settings = { ...DEFAULT_SETTINGS };
let catSim = null;
let tickTimer = null;
let lastTickMs = Date.now();
let lastCursorX = -99999;
let lastCursorY = -99999;
let sleepThrottleCounter = 0;
let lastInHomeState = false;
const mouseHook = new WindowsMouseHook();

// Enforce single instance on Windows
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    openSettingsWindow();
  });
}

function getSettingsFilePath() {
  return path.join(app.getPath('userData'), 'cat-cursor-settings.json');
}

function loadSettings() {
  try {
    const file = getSettingsFilePath();
    if (fs.existsSync(file)) {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      settings = { ...DEFAULT_SETTINGS, ...parsed };
    }
  } catch {
    settings = { ...DEFAULT_SETTINGS };
  }
}

function saveSettings() {
  try {
    fs.writeFileSync(getSettingsFilePath(), JSON.stringify(settings, null, 2), 'utf8');
  } catch {
    // Ignore write failure
  }
}

function broadcastSettings() {
  if (catSim) {
    catSim.applySettings(settings);
  }
  for (const entry of overlayWindows.values()) {
    const { win } = entry;
    if (!win || win.isDestroyed()) continue;
    win.webContents.send('settings:changed', settings);
    if (settings.visible) {
      if (entry.ready && !win.isVisible()) win.showInactive();
    } else {
      if (entry.capturingMouse) {
        entry.capturingMouse = false;
        win.setIgnoreMouseEvents(true);
      }
      if (win.isVisible()) win.hide();
    }
  }
  if (settingsWin && !settingsWin.isDestroyed()) {
    settingsWin.webContents.send('settings:changed', settings);
  }
  rebuildTrayMenu();
}

function normalizeDisplayBounds(d) {
  return {
    x: Math.round(d.bounds.x),
    y: Math.round(d.bounds.y),
    width: Math.max(100, Math.round(d.bounds.width)),
    height: Math.max(100, Math.round(d.bounds.height))
  };
}

function createOverlayWindowForDisplay(display) {
  const bounds = normalizeDisplayBounds(display);
  const entry = {
    id: display.id,
    bounds,
    win: null,
    ready: false,
    wasActive: false,
    capturingMouse: false
  };

  const win = new BrowserWindow({
    title: '',
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    type: 'toolbar',
    transparent: true,
    backgroundColor: '#00000000',
    frame: false,
    thickFrame: false,
    roundedCorners: false,
    hasShadow: false,
    autoHideMenuBar: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    focusable: false,
    alwaysOnTop: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false
    }
  });

  entry.win = win;

  win.setMenu(null);
  win.setMenuBarVisibility(false);
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.setIgnoreMouseEvents(true);

  const overlayHtml = path.join(__dirname, '..', 'dist-web', 'overlay', 'index.html');
  win.loadFile(overlayHtml);

  win.once('ready-to-show', () => {
    if (win.isDestroyed()) return;
    entry.ready = true;
    // Re-apply bounds on the target monitor so Windows mixed-DPI scaling snaps cleanly
    win.setBounds(entry.bounds);
    if (settings.visible) {
      win.showInactive();
      setTimeout(() => {
        if (!win.isDestroyed()) {
          win.setBounds(entry.bounds);
        }
      }, 60);
    }
  });

  win.on('closed', () => {
    if (overlayWindows.get(display.id)?.win === win) {
      overlayWindows.delete(display.id);
    }
  });

  return entry;
}

function syncOverlayWindows() {
  const displays = screen.getAllDisplays();
  const activeIds = new Set(displays.map((d) => d.id));

  // Remove windows for disconnected displays
  for (const [id, entry] of overlayWindows.entries()) {
    if (!activeIds.has(id)) {
      if (entry.win && !entry.win.isDestroyed()) {
        entry.win.close();
      }
      overlayWindows.delete(id);
    }
  }

  // Create or update one dedicated transparent window per display
  for (const d of displays) {
    const bounds = normalizeDisplayBounds(d);
    const existing = overlayWindows.get(d.id);
    if (existing && existing.win && !existing.win.isDestroyed()) {
      existing.bounds = bounds;
      existing.win.setBounds(bounds);
    } else {
      overlayWindows.set(d.id, createOverlayWindowForDisplay(d));
    }
  }

  if (catSim) {
    catSim.setDisplays(displays);
  }
}

function openSettingsWindow() {
  if (settingsWin && !settingsWin.isDestroyed()) {
    settingsWin.show();
    settingsWin.focus();
    return;
  }

  settingsWin = new BrowserWindow({
    width: 1020,
    height: 700,
    minWidth: 840,
    minHeight: 600,
    title: 'Cat cursor — ตั้งค่าน้องแมว',
    icon: trayIconImage,
    backgroundColor: '#f3f3f0',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  const settingsHtml = path.join(__dirname, '..', 'dist-web', 'settings', 'index.html');
  settingsWin.loadFile(settingsHtml);

  settingsWin.on('closed', () => {
    settingsWin = null;
  });
}

function notifyHomeState(inHome) {
  const next = Boolean(inHome);
  if (next !== lastInHomeState) {
    lastInHomeState = next;
    rebuildTrayMenu();
  }
  if (settingsWin && !settingsWin.isDestroyed()) {
    settingsWin.webContents.send('cat:home-state', next);
  }
}

function rebuildTrayMenu() {
  if (!tray) return;

  const breedSubmenu = BREED_MENU_ITEMS.map((item) => ({
    label: item.label,
    type: 'radio',
    checked: settings.breed === item.id,
    click: () => {
      settings.breed = item.id;
      saveSettings();
      broadcastSettings();
    }
  }));

  const homeStyleSubmenu = [
    {
      label: settings.showHome ? '👁️ ซ่อนที่นอนบนหน้าจอ' : '🛏️ แสดงที่นอนบนหน้าจอ',
      click: () => {
        settings.showHome = !settings.showHome;
        saveSettings();
        broadcastSettings();
      }
    },
    { type: 'separator' },
    ...HOME_MENU_STYLES.map((st) => ({
      label: st.label,
      type: 'radio',
      checked: settings.homeStyle === st.id,
      click: () => {
        settings.homeStyle = st.id;
        settings.showHome = true;
        saveSettings();
        broadcastSettings();
      }
    })),
    { type: 'separator' },
    {
      label: '↺ ย้ายที่นอนกลับมุมขวาล่าง',
      click: () => {
        settings.homeX = null;
        settings.homeY = null;
        saveSettings();
        broadcastSettings();
      }
    }
  ];

  const menu = Menu.buildFromTemplate([
    { label: 'Cat Cursor 3D', enabled: false },
    { type: 'separator' },
    {
      label: '⚙️ เปิดหน้าตั้งค่า / ปรับแต่งน้องแมว',
      click: () => openSettingsWindow()
    },
    {
      label: lastInHomeState ? '☀️ เรียกน้องแมวออกจากที่นอน' : '🏠 ส่งน้องแมวไปนอนพัก',
      click: () => {
        if (catSim) {
          const inHome = catSim.toggleParkInHome();
          if (catSim.settings.showHome !== settings.showHome) {
            settings.showHome = catSim.settings.showHome;
            saveSettings();
            broadcastSettings();
          }
          notifyHomeState(inHome);
        }
      }
    },
    {
      label: '🛏️ ที่นอนแมว (5 แบบ)',
      submenu: homeStyleSubmenu
    },
    {
      label: '🐱 เปลี่ยนสายพันธุ์ด่วน',
      submenu: breedSubmenu
    },
    {
      label: settings.visible ? '👁️ ซ่อนน้องแมว (Ctrl+Shift+C)' : '👁️ แสดงน้องแมว (Ctrl+Shift+C)',
      click: () => {
        settings.visible = !settings.visible;
        saveSettings();
        broadcastSettings();
      }
    },
    {
      label: settings.soundEnabled ? '🔊 เสียงน้องแมว: เปิด' : '🔇 เสียงน้องแมว: ปิด',
      click: () => {
        settings.soundEnabled = !settings.soundEnabled;
        saveSettings();
        broadcastSettings();
      }
    },
    { type: 'separator' },
    {
      label: 'ออกจากโปรแกรม',
      click: () => {
        app.isQuiting = true;
        app.quit();
      }
    }
  ]);

  tray.setContextMenu(menu);
}

function createTray() {
  trayIconImage = nativeImage.createFromBuffer(createCatTrayPngBuffer());
  tray = new Tray(trayIconImage);
  tray.setToolTip('Cat Cursor 3D — คลิกเพื่อตั้งค่าน้องแมว');
  tray.on('click', () => openSettingsWindow());
  rebuildTrayMenu();
}

function pickSoundHostId(catX, catY) {
  let fallbackId = null;
  for (const entry of overlayWindows.values()) {
    if (!entry.ready || !entry.win || entry.win.isDestroyed()) continue;
    if (fallbackId === null) fallbackId = entry.id;
    const b = entry.bounds;
    if (catX >= b.x && catX < b.x + b.width && catY >= b.y && catY < b.y + b.height) {
      return entry.id;
    }
  }
  return fallbackId;
}

function startCursorTracking() {
  catSim = new GlobalCatSimulator(settings, screen.getAllDisplays());
  lastTickMs = Date.now();

  // Global 60Hz loop: tracks cursor across ALL monitors & syncs per-display windows seamlessly
  tickTimer = setInterval(() => {
    if (!settings.visible || !catSim || overlayWindows.size === 0) return;

    const now = Date.now();
    const dt = Math.min(Math.max((now - lastTickMs) / 1000, 0.001), 0.05);
    lastTickMs = now;

    const pt = screen.getCursorScreenPoint();
    if (pt.x !== lastCursorX || pt.y !== lastCursorY) {
      lastCursorX = pt.x;
      lastCursorY = pt.y;
      catSim.onPointerMove(pt.x, pt.y);
    }

    const snap = catSim.step(dt);
    if (Boolean(snap.inHome) !== lastInHomeState) {
      notifyHomeState(snap.inHome);
    }

    // Eco sleep throttling (~20Hz) only when completely idle (not hovering, dragging, or bouncing)
    const sleepingDeep =
      settings.ecoSleep &&
      snap.animState === 'sleep' &&
      snap.sleepBlend > 0.95 &&
      !snap.interactiveHit &&
      !snap.dragMode &&
      !(snap.homeBounce > 0) &&
      Math.abs(snap.toyAngle || 0) < 0.02;
    if (sleepingDeep && !snap.soundEvent && !snap.fxEvents) {
      sleepThrottleCounter = (sleepThrottleCounter + 1) % 3;
      if (sleepThrottleCounter !== 0) return;
    } else {
      sleepThrottleCounter = 0;
    }

    const soundHostId = pickSoundHostId(snap.catX, snap.catY);
    const margin = Math.max(180, 140 * settings.size);

    for (const entry of overlayWindows.values()) {
      const { id, bounds, win, ready } = entry;
      if (!ready || !win || win.isDestroyed()) continue;

      // Capture pointer clicks ONLY on the tiny area over Cat / Cat Home so background apps stay click-through
      const ptInThisDisplay =
        pt.x >= bounds.x &&
        pt.x < bounds.x + bounds.width &&
        pt.y >= bounds.y &&
        pt.y < bounds.y + bounds.height;
      const wantCapture = Boolean(settings.visible && snap.interactiveHit && ptInThisDisplay);
      if (wantCapture !== entry.capturingMouse) {
        entry.capturingMouse = wantCapture;
        win.setIgnoreMouseEvents(!wantCapture);
      }

      const catVisibleHere =
        snap.catX >= bounds.x - margin &&
        snap.catX <= bounds.x + bounds.width + margin &&
        snap.catY >= bounds.y - margin &&
        snap.catY <= bounds.y + bounds.height + margin;

      const homeVisibleHere =
        Boolean(snap.showHome) &&
        snap.homeX >= bounds.x - margin &&
        snap.homeX <= bounds.x + bounds.width + margin &&
        snap.homeY >= bounds.y - margin &&
        snap.homeY <= bounds.y + bounds.height + margin;

      const ptrVisibleHere =
        settings.mode === 'follow' &&
        settings.pointerStyle !== 'none' &&
        snap.pointerX >= bounds.x - 24 &&
        snap.pointerX <= bounds.x + bounds.width + 24 &&
        snap.pointerY >= bounds.y - 24 &&
        snap.pointerY <= bounds.y + bounds.height + 24;

      if (catVisibleHere || homeVisibleHere || ptrVisibleHere || id === soundHostId) {
        const localFx = snap.fxEvents
          ? snap.fxEvents.map((fx) => ({
              kind: fx.kind,
              x: fx.x - bounds.x,
              y: fx.y - bounds.y,
              facing: fx.facing
            }))
          : undefined;

        win.webContents.send('overlay:snapshot', {
          snapshot: {
            ...snap,
            catX: snap.catX - bounds.x,
            catY: snap.catY - bounds.y,
            homeX: snap.homeX - bounds.x,
            homeY: snap.homeY - bounds.y,
            pointerX: snap.pointerX - bounds.x,
            pointerY: snap.pointerY - bounds.y,
            fxEvents: localFx
          },
          playAudio: id === soundHostId,
          renderVisual: catVisibleHere || homeVisibleHere || ptrVisibleHere
        });
        entry.wasActive = catVisibleHere || homeVisibleHere || ptrVisibleHere;
      } else if (entry.wasActive) {
        win.webContents.send('overlay:clear');
        entry.wasActive = false;
      }
    }
  }, 16);

  // Global Windows click & scroll wheel events -> routed directly into GlobalCatSimulator
  mouseHook.on('event', (ev) => {
    if (!catSim || !settings.visible) return;
    if (ev.type === 'down') {
      const pt = screen.getCursorScreenPoint();
      lastCursorX = pt.x;
      lastCursorY = pt.y;
      catSim.onPointerMove(pt.x, pt.y);
      catSim.onMouseDown(0);
    } else if (ev.type === 'rdown') {
      catSim.onMouseDown(2);
    } else if (ev.type === 'up') {
      const pt = screen.getCursorScreenPoint();
      lastCursorX = pt.x;
      lastCursorY = pt.y;
      catSim.onPointerMove(pt.x, pt.y);
      const res = catSim.onMouseUp();
      if (res && res.homeMoved) {
        settings.homeX = res.homeMoved.x;
        settings.homeY = res.homeMoved.y;
        saveSettings();
        broadcastSettings();
      }
      if (res && res.homeStateChanged) {
        notifyHomeState(catSim.inHome);
      }
    } else if (ev.type === 'wheel') {
      catSim.onWheel(ev.delta ?? 120);
    }
  });
  mouseHook.start();
}

function registerIpc() {
  ipcMain.handle('settings:get', () => settings);

  ipcMain.handle('settings:update', (_event, partial) => {
    const prevStartup = settings.launchAtStartup;
    settings = { ...settings, ...partial };
    saveSettings();

    if (typeof partial.launchAtStartup === 'boolean' && partial.launchAtStartup !== prevStartup) {
      try {
        app.setLoginItemSettings({ openAtLogin: settings.launchAtStartup });
      } catch {
        // Ignore in unpackaged dev environments
      }
    }

    broadcastSettings();
    if (catSim) notifyHomeState(catSim.inHome);
    return settings;
  });

  ipcMain.handle('cat:get-home-state', () => Boolean(catSim && catSim.inHome));

  ipcMain.on('cat:toggle-park', () => {
    if (!catSim) return;
    const inHome = catSim.toggleParkInHome();
    if (catSim.settings.showHome && !settings.showHome) {
      settings.showHome = true;
      saveSettings();
      broadcastSettings();
    }
    notifyHomeState(inHome);
  });

  ipcMain.on('cat:reset-home-pos', () => {
    settings.homeX = null;
    settings.homeY = null;
    settings.showHome = true;
    saveSettings();
    broadcastSettings();
  });

  ipcMain.on('window:open-settings', () => openSettingsWindow());
  ipcMain.on('cat:demo-action', (_event, action) => {
    if (catSim) {
      catSim.triggerDemo(action);
      notifyHomeState(catSim.inHome);
    }
  });
  ipcMain.on('app:quit', () => {
    app.isQuiting = true;
    app.quit();
  });
}

function registerShortcuts() {
  globalShortcut.register('CommandOrControl+Shift+C', () => {
    settings.visible = !settings.visible;
    saveSettings();
    broadcastSettings();
  });

  globalShortcut.register('CommandOrControl+Shift+S', () => {
    openSettingsWindow();
  });
}

app.whenReady().then(() => {
  loadSettings();
  registerIpc();
  createTray();
  syncOverlayWindows();
  startCursorTracking();
  registerShortcuts();

  // Open settings on first launch so user sees how to pick cat breed & controls
  openSettingsWindow();

  screen.on('display-added', syncOverlayWindows);
  screen.on('display-removed', syncOverlayWindows);
  screen.on('display-metrics-changed', syncOverlayWindows);
});

app.on('window-all-closed', (e) => {
  // Keep running in Windows system tray when settings window is closed
  if (!app.isQuiting) {
    e.preventDefault();
  }
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  if (tickTimer) clearInterval(tickTimer);
  mouseHook.stop();
});
