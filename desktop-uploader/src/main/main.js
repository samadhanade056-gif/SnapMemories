import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { app, BrowserWindow, Menu, Tray, dialog, ipcMain, nativeImage } from 'electron';
import { PersistentStore } from './store.js';
import { FolderWatcher } from './watcher.js';
import { UploadQueueManager } from './uploader.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let mainWindow = null;
let tray = null;
let isQuitting = false;
let store = null;
let watcher = null;
let queueManager = null;

// Single-instance lock so two watchers don't fight over the same folder
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

function broadcastState(snapshot) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('uploader:state', snapshot);
  }
}

function createTray() {
  // Compact 16x16 fallback data URL so tray renders cleanly even before packaging ICO/ICNS
  const icon = nativeImage.createFromDataURL(
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAWElEQVQ4T2NkoBAwUqifYdQAhtEwCvxnYGD4z8DAwMgAVMUI08gI08gIw0QwGj8YDUaDwWiwEQwYGBj+MzAwMDIwMDD8Z2BgYGRgYGAgZAAjVSMz4YABAF6uDhF1I3wNAAAAAElFTkSuQmCC'
  );

  tray = new Tray(icon);
  tray.setToolTip('SnapMemories Uploader');

  const menu = Menu.buildFromTemplate([
    {
      label: 'Open SnapMemories Uploader',
      click: () => {
        mainWindow?.show();
        mainWindow?.focus();
      },
    },
    {
      label: 'Pause / Resume Queue',
      click: () => queueManager?.setPaused(!queueManager.paused),
    },
    { type: 'separator' },
    {
      label: 'Quit',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(menu);
  tray.on('double-click', () => {
    mainWindow?.show();
    mainWindow?.focus();
  });
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 440,
    height: 680,
    minWidth: 390,
    minHeight: 560,
    backgroundColor: '#1C1917',
    title: 'SnapMemories Uploader',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));

  // Minimize to system tray instead of killing active wedding uploads
  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });
}

function registerIpcHandlers() {
  ipcMain.handle('uploader:get-state', () => queueManager.getSnapshot());

  ipcMain.handle('uploader:connect-token', async (_event, { serverUrl, rawToken }) => {
    const cleanUrl = String(serverUrl || 'http://localhost:5000').trim().replace(/\/+$/, '');
    let token = String(rawToken || '').trim();

    // Allow pasting full /capture/:token URLs directly too!
    const match = token.match(/\/capture\/([A-Za-z0-9_-]+)/);
    if (match) token = match[1];

    if (!token) {
      throw new Error('Please paste a valid desktop upload token.');
    }

    const res = await fetch(`${cleanUrl}/api/capture/info`, {
      headers: { 'X-Upload-Token': token },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || `Token rejected (HTTP ${res.status})`);
    }

    store.patch({
      serverUrl: cleanUrl,
      uploadToken: token,
      eventLabel: data.event?.eventName || 'Connected Event',
      shooterLabel: data.shooter?.label || 'Desktop Uploader',
    });

    queueManager.setConnectionStatus('online', '');
    queueManager.pump();
    return queueManager.getSnapshot();
  });

  ipcMain.handle('uploader:disconnect', async () => {
    await watcher.stop();
    store.patch({
      uploadToken: '',
      eventLabel: '',
      shooterLabel: '',
    });
    queueManager.setConnectionStatus('disconnected', '');
    return queueManager.getSnapshot();
  });

  ipcMain.handle('uploader:pick-folder', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Tethered Watch Folder',
      properties: ['openDirectory'],
    });
    if (result.canceled || !result.filePaths?.[0]) {
      return queueManager.getSnapshot();
    }

    const chosen = result.filePaths[0];
    store.patch({ watchFolder: chosen });
    await watcher.start(chosen);
    queueManager.emit();
    return queueManager.getSnapshot();
  });

  ipcMain.handle('uploader:set-paused', (_event, paused) => {
    queueManager.setPaused(paused);
    return queueManager.getSnapshot();
  });

  ipcMain.handle('uploader:set-resize', (_event, { enabled, maxEdge }) => {
    store.patch({
      resizeEnabled: Boolean(enabled),
      resizeMaxEdge: Number(maxEdge) || 2500,
    });
    queueManager.emit();
    return queueManager.getSnapshot();
  });

  ipcMain.handle('uploader:retry-all', () => {
    queueManager.retryAllFailed();
    return queueManager.getSnapshot();
  });

  ipcMain.handle('uploader:clear-completed', () => {
    queueManager.clearCompleted();
    return queueManager.getSnapshot();
  });
}

app.on('second-instance', () => {
  if (mainWindow) {
    if (!mainWindow.isVisible()) mainWindow.show();
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

app.whenReady().then(async () => {
  store = new PersistentStore(app.getPath('userData'));
  queueManager = new UploadQueueManager(store, broadcastState);
  watcher = new FolderWatcher((filePath, size) => queueManager.enqueueFile(filePath, size));

  registerIpcHandlers();
  createMainWindow();
  createTray();

  // Resume watching & pending queue automatically after restart/reboot
  const savedFolder = store.get('watchFolder');
  if (savedFolder) {
    await watcher.start(savedFolder);
  }
  if (store.get('uploadToken')) {
    queueManager.setConnectionStatus('online', '');
  }
  queueManager.startLoop();
});

app.on('before-quit', async () => {
  isQuitting = true;
  queueManager?.stopLoop();
  await watcher?.stop();
});
