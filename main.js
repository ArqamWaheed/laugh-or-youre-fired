import { appendFileSync, existsSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { app, BrowserWindow, ipcMain, session } from 'electron';

const require = createRequire(import.meta.url);
const { bindSmartSpectraIpc } = require('@smartspectra/node-sdk/main');
const here = import.meta.dirname;
const laughTest = process.argv.includes('--laugh-test');

if (existsSync(path.join(here, '.env'))) process.loadEnvFile(path.join(here, '.env'));

let logFile = null;
let win;
// The key and the log are only for our own page.
const ours = (event) => event.senderFrame === win?.webContents.mainFrame && event.senderFrame.url.startsWith('file://');

app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((contents, permission, done, details) =>
    done(permission === 'media' && contents.getURL().startsWith('file://') && !details.mediaTypes?.includes('audio')));
  // The SDK brings its own preload script. Ours sits beside it.
  session.defaultSession.registerPreloadScript({ type: 'frame', filePath: path.join(here, 'preload.cjs') });

  win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1000,
    minHeight: 680,
    backgroundColor: '#17211f',
    webPreferences: {
      preload: require.resolve('@smartspectra/node-sdk/preload'),
      contextIsolation: true,
      sandbox: true,
      backgroundThrottling: false,
    },
  });
  win.removeMenu();
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event) => event.preventDefault());
  bindSmartSpectraIpc(win);
  win.loadFile(laughTest ? 'ui/laugh-test.html' : 'ui/index.html');
});

app.on('window-all-closed', () => app.quit());

ipcMain.handle('api-key', (event) => (ours(event) && process.env.SMARTSPECTRA_API_KEY) || '');
// Only the laugh test can write a log. The game itself never saves anything.
ipcMain.handle('log-start', (event) => {
  if (!laughTest || !ours(event)) return null;
  const dir = path.join(here, 'sessions');
  mkdirSync(dir, { recursive: true });
  logFile = path.join(dir, `${new Date().toISOString().replace(/[:.]/g, '-')}.jsonl`);
  return logFile;
});
ipcMain.on('log', (event, lines) => {
  if (logFile && ours(event)) appendFileSync(logFile, lines.map((l) => `${JSON.stringify(l)}\n`).join(''));
});
