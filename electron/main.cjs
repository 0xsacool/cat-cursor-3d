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

const DEFAULT_SETTINGS = {
  breed: 'black',
  customBody: '#2b2d36',
  customAccent: '#f4a261',
  customEye: '#f5b82e',
  showCollar: false,
  size: 1.0,
  speed: 1.0,
  followDistance: 52,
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

let overlayWin = null;
let settingsWin = null;
let tray = null;
let trayIconImage = null;
let settings = { ...DEFAULT_SETTINGS };
let overlayBounds = { x: 0, y: 0, width: 1920, height: 1080 };
let pollTimer = null;
let lastCursorX = -9999;
let lastCursorY = -9999;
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
  if (overlayWin && !overlayWin.isDestroyed()) {
    overlayWin.webContents.send('settings:changed', settings);
    if (settings.visible) {
      if (!overlayWin.isVisible()) overlayWin.showInactive();
    } else {
      if (overlayWin.isVisible()) overlayWin.hide();
    }
  }
  if (settingsWin && !settingsWin.isDestroyed()) {
    settingsWin.webContents.send('settings:changed', settings);
  }
  rebuildTrayMenu();
}

function computeVirtualDesktopBounds() {
  const displays = screen.getAllDisplays();
  if (!displays.length) return { x: 0, y: 0, width: 1920, height: 1080 };

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const d of displays) {
    minX = Math.min(minX, d.bounds.x);
    minY = Math.min(minY, d.bounds.y);
    maxX = Math.max(maxX, d.bounds.x + d.bounds.width);
    maxY = Math.max(maxY, d.bounds.y + d.bounds.height);
  }

  return {
    x: minX,
    y: minY,
    width: Math.max(100, maxX - minX),
    height: Math.max(100, maxY - minY)
  };
}

function syncOverlayBounds() {
  overlayBounds = computeVirtualDesktopBounds();
  if (overlayWin && !overlayWin.isDestroyed()) {
    overlayWin.setBounds(overlayBounds);
  }
}

function createOverlayWindow() {
  overlayBounds = computeVirtualDesktopBounds();

  overlayWin = new BrowserWindow({
    x: overlayBounds.x,
    y: overlayBounds.y,
    width: overlayBounds.width,
    height: overlayBounds.height,
    transparent: true,
    backgroundColor: '#00000000',
    frame: false,
    hasShadow: false,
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

  // Float above normal apps AND Windows taskbar cleanly
  overlayWin.setAlwaysOnTop(true, 'screen-saver');
  overlayWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  // Completely click-through so user can click, drag, and game/design unobstructed
  overlayWin.setIgnoreMouseEvents(true, { forward: true });

  const overlayHtml = path.join(__dirname, '..', 'dist-web', 'overlay', 'index.html');
  overlayWin.loadFile(overlayHtml);

  overlayWin.once('ready-to-show', () => {
    if (settings.visible) {
      overlayWin.showInactive();
    }
  });

  overlayWin.on('closed', () => {
    overlayWin = null;
  });
}

function openSettingsWindow() {
  if (settingsWin && !settingsWin.isDestroyed()) {
    settingsWin.show();
    settingsWin.focus();
    return;
  }

  settingsWin = new BrowserWindow({
    width: 900,
    height: 680,
    minWidth: 740,
    minHeight: 560,
    title: 'Cat Cursor 3D — ตั้งค่าน้องแมว',
    icon: trayIconImage,
    backgroundColor: '#0f1117',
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

  const menu = Menu.buildFromTemplate([
    { label: 'Cat Cursor 3D', enabled: false },
    { type: 'separator' },
    {
      label: '⚙️ เปิดหน้าตั้งค่า / ปรับแต่งน้องแมว',
      click: () => openSettingsWindow()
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

function startCursorTracking() {
  // High-precision global cursor polling using Electron's native Win32 API
  pollTimer = setInterval(() => {
    if (!overlayWin || overlayWin.isDestroyed() || !settings.visible) return;
    const pt = screen.getCursorScreenPoint();
    if (pt.x !== lastCursorX || pt.y !== lastCursorY) {
      lastCursorX = pt.x;
      lastCursorY = pt.y;
      overlayWin.webContents.send('pointer:event', {
        type: 'move',
        x: pt.x - overlayBounds.x,
        y: pt.y - overlayBounds.y
      });
    }
  }, 16);

  // Global Windows click & scroll wheel events
  mouseHook.on('event', (ev) => {
    if (!overlayWin || overlayWin.isDestroyed() || !settings.visible) return;
    overlayWin.webContents.send('pointer:event', ev);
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
    return settings;
  });

  ipcMain.on('window:open-settings', () => openSettingsWindow());
  ipcMain.on('cat:demo-action', (_event, action) => {
    if (overlayWin && !overlayWin.isDestroyed()) {
      overlayWin.webContents.send('cat:demo-action', action);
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
  createOverlayWindow();
  startCursorTracking();
  registerShortcuts();

  // Open settings on first launch so user sees how to pick cat breed & controls
  openSettingsWindow();

  screen.on('display-added', syncOverlayBounds);
  screen.on('display-removed', syncOverlayBounds);
  screen.on('display-metrics-changed', syncOverlayBounds);
});

app.on('window-all-closed', (e) => {
  // Keep running in Windows system tray when settings window is closed
  if (!app.isQuiting) {
    e.preventDefault();
  }
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  if (pollTimer) clearInterval(pollTimer);
  mouseHook.stop();
});
