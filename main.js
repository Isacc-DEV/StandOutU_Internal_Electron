delete process.env.ELECTRON_RUN_AS_NODE;
// Guard against EPIPE when stdout/stderr pipes close (common on Windows shells)
if (process.stdout) {
  process.stdout.on('error', () => {});
}
if (process.stderr) {
  process.stderr.on('error', () => {});
}
const { app, BrowserWindow, shell, ipcMain, nativeImage, Notification } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const http = require('http');
const https = require('https');

const FRONTEND_URL = 'http://localhost:3000';
const API_BASE = process.env.API_BASE || process.env.BACKEND_URL || 'http://localhost:4000';
const OPEN_DEVTOOLS = process.env.ELECTRON_DEVTOOLS === '1';
const JOB_WINDOW_PARTITION = 'persist:smartwork-jobview';

// Paths for sound and icon (relative to Electron project directory)
const SOUND_PATH = path.join(__dirname, 'sound.wav');
const ICON_PATH = path.join(__dirname, 'favicon.ico');

let mainWindow;
const jobWindows = new Map();
let appIcon = null;
let originalIcon = null;

function attachWebviewPopupHandler(contents) {
  if (!contents || contents.getType() !== 'webview') return;
  contents.setWindowOpenHandler(({ url }) => {
    if (url && /^https?:/i.test(url)) {
      contents.loadURL(url).catch(() => undefined);
      return { action: 'deny' };
    }
    if (url) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });
}

function getMainWindow() {
  if (mainWindow && !mainWindow.isDestroyed()) return mainWindow;
  const focused = BrowserWindow.getFocusedWindow();
  if (focused && !focused.isDestroyed()) return focused;
  const windows = BrowserWindow.getAllWindows();
  return windows.find((win) => !win.isDestroyed());
}

// Load app icon (cache the result)
let iconLoaded = false;
function loadAppIcon() {
  if (iconLoaded) return; // Already loaded
  
  try {
    if (fs.existsSync(ICON_PATH)) {
      appIcon = nativeImage.createFromPath(ICON_PATH);
      if (appIcon.isEmpty()) {
        console.warn('[electron] Failed to load icon from', ICON_PATH);
        appIcon = null;
      } else {
        iconLoaded = true;
        // Set app icon
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.setIcon(appIcon);
        }
      }
    } else {
      console.warn('[electron] Icon file not found at', ICON_PATH);
    }
  } catch (err) {
    console.error('[electron] Error loading icon:', err);
  }
}

// Cache sound file existence check
let soundFileExists = null;
function checkSoundFile() {
  if (soundFileExists === null) {
    soundFileExists = fs.existsSync(SOUND_PATH);
  }
  return soundFileExists;
}

// Play sound effect using play-sound library
let player = null;
function playSound() {
  try {
    if (!checkSoundFile()) {
      return; // Skip if file doesn't exist (don't log every time)
    }
    
    // Lazy load play-sound to avoid loading it if sound file doesn't exist
    if (!player) {
      try {
        player = require('play-sound')({});
      } catch (err) {
        console.error('[electron] Failed to load play-sound:', err);
        return;
      }
    }
    
    // Play sound asynchronously (non-blocking)
    player.play(SOUND_PATH, (err) => {
      if (err) {
        console.error('[electron] Error playing sound:', err);
      }
    });
  } catch (err) {
    console.error('[electron] Error playing sound:', err);
  }
}

// Change icon with animation effect (optimized)
let currentAnimation = null;
function animateIconChange() {
  if (!mainWindow || mainWindow.isDestroyed() || !appIcon) return;
  
  // Cancel any existing animation
  if (currentAnimation) {
    clearInterval(currentAnimation);
    currentAnimation = null;
  }
  
  const win = mainWindow;
  let blinkCount = 0;
  const maxBlinks = 6;
  
  // Pre-resize icon for better performance
  const resizedIcon = appIcon.resize({ width: 16, height: 16 });
  
  currentAnimation = setInterval(() => {
    if (blinkCount >= maxBlinks || win.isDestroyed()) {
      clearInterval(currentAnimation);
      currentAnimation = null;
      // Restore original icon
      if (!win.isDestroyed() && appIcon) {
        win.setIcon(appIcon);
      }
      return;
    }
    
    // Toggle between full icon and resized icon for blink effect
    if (blinkCount % 2 === 0) {
      win.setIcon(appIcon);
    } else {
      win.setIcon(resizedIcon);
    }
    blinkCount++;
  }, 150); // Slightly faster animation
}

app.on('web-contents-created', (_event, contents) => {
  attachWebviewPopupHandler(contents);
});

function createWindow() {
  const win = new BrowserWindow({
    width: 1600,
    height: 1000,
    backgroundColor: '#0b1224',
    show: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      webviewTag: true,
    },
  });
  mainWindow = win;
  
  // Load and set icon
  loadAppIcon();
  
  win.on('closed', () => {
    if (mainWindow === win) {
      mainWindow = undefined;
    }
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  // Always load from localhost:3000
  console.log(`[electron] loading frontend: ${FRONTEND_URL}`);
  win.loadURL(FRONTEND_URL).catch((err) => {
    console.error('[electron] failed to load frontend:', err);
    // Show window even if load fails
    win.show();
  });

  // Show window when ready
  win.once('ready-to-show', () => {
    win.show();
    win.focus();
  });

  if (OPEN_DEVTOOLS) {
    win.webContents.openDevTools({ mode: 'detach' });
  }
}

function createJobWindow(targetUrl) {
  let urlToLoad;
  try {
    // Validate URL input to avoid navigation to invalid schemes.
    const parsed = new URL(targetUrl);
    urlToLoad = parsed.toString();
  } catch (err) {
    throw new Error(`Invalid URL: ${targetUrl}`);
  }

  // Reuse existing window per exact URL to reduce window spam.
  const existing = jobWindows.get(urlToLoad);
  if (existing && !existing.isDestroyed()) {
    existing.focus();
    existing.loadURL(urlToLoad).catch(() => undefined);
    return existing;
  }

  const jobWin = new BrowserWindow({
    width: 1400,
    height: 900,
    backgroundColor: '#0b1224',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      partition: JOB_WINDOW_PARTITION,
      // Keep a minimal preload to avoid exposing node to third-party pages.
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  jobWin.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  jobWin.loadURL(urlToLoad).catch((err) => {
    console.error('[electron] failed to load job window url', err);
  });

  jobWin.on('closed', () => {
    jobWindows.delete(urlToLoad);
  });

  jobWindows.set(urlToLoad, jobWin);
  return jobWin;
}

app.whenReady().then(async () => {
  createWindow();

  // Show notification with sound and icon effect
  ipcMain.handle('show-notification', async (_event, payload) => {
    const title = payload?.title || 'Notification';
    const body = payload?.body || '';
    const sound = payload?.sound !== false; // Default to true
    const iconEffect = payload?.iconEffect !== false; // Default to true

    try {
      // Show native notification immediately (don't wait for anything)
      if (Notification.isSupported()) {
        const notification = new Notification({
          title,
          body,
          icon: appIcon && !appIcon.isEmpty() ? ICON_PATH : undefined,
        });
        notification.show();
      }

      // Run sound and icon effects asynchronously without blocking
      setImmediate(() => {
        // Play sound effect (non-blocking)
        if (sound) {
          playSound();
        }

        // Animate icon change (non-blocking)
        if (iconEffect) {
          animateIconChange();
        }
      });

      return { ok: true };
    } catch (err) {
      console.error('[electron] Error showing notification:', err);
      return { ok: false, error: err.message || 'Failed to show notification' };
    }
  });

  ipcMain.handle('set-app-badge', async (_event, payload) => {
    const count = Math.max(0, Number(payload?.count) || 0);
    const badgeDataUrl = typeof payload?.badgeDataUrl === 'string' ? payload.badgeDataUrl : null;
    if (process.platform === 'darwin' && app.dock) {
      app.dock.setBadge(count > 0 ? String(count) : '');
    } else if (process.platform === 'win32') {
      const win = getMainWindow();
      if (win) {
        if (count > 0 && badgeDataUrl) {
          const image = nativeImage.createFromDataURL(badgeDataUrl);
          if (!image.isEmpty()) {
            win.setOverlayIcon(image, `${count} unread notifications`);
          } else {
            win.setOverlayIcon(null, '');
          }
        } else {
          win.setOverlayIcon(null, '');
        }
      }
    } else if (typeof app.setBadgeCount === 'function') {
      app.setBadgeCount(count);
    }
    return { ok: true };
  });

  ipcMain.handle('open-job-window', async (_event, targetUrl) => {
    try {
      createJobWindow(targetUrl);
      return { ok: true };
    } catch (err) {
      console.error('[electron] failed to open job window', err);
      return { ok: false, error: err.message || 'Failed to open window' };
    }
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  // Cleanup if needed
});
