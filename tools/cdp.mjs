// Development helper: drive the headless Chrome instance over CDP. Not part of the game.
// Usage: node tools/cdp.mjs shot <url> <outfile> | node tools/cdp.mjs errors <url> | node tools/cdp.mjs input <url>
import { writeFileSync } from 'node:fs';

const [, , mode, url, outfile] = process.argv;
const openUrl = mode === 'eval' ? 'http://localhost:8080/?shot=start&seed=7' : mode === 'evaltest' ? 'http://localhost:8080/?test=1' : url;
const target = await fetch('http://127.0.0.1:9222/json/new?' + encodeURIComponent(openUrl), { method: 'PUT' }).then((r) => r.json());
const socket = new WebSocket(target.webSocketDebuggerUrl);
let nextId = 1;
const pending = new Map();
const events = [];

socket.addEventListener('message', (event) => {
  const message = JSON.parse(event.data);
  if (message.id && pending.has(message.id)) {
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) reject(new Error(JSON.stringify(message.error)));
    else resolve(message.result);
  } else if (message.method) {
    events.push(message);
  }
});

await new Promise((resolve) => socket.addEventListener('open', resolve));

function send(method, params = {}) {
  const id = nextId++;
  socket.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
await send('Runtime.enable');
await send('Log.enable');
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: openUrl });
await sleep(2500);

async function evaluate(expression) {
  const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text + ' ' + JSON.stringify(result.exceptionDetails.exception?.description));
  return result.result.value;
}

function report() {
  for (const event of events) {
    if (event.method === 'Runtime.exceptionThrown') {
      console.log('EXCEPTION', event.params.exceptionDetails.exception?.description || event.params.exceptionDetails.text);
    }
    if (event.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(event.params.type)) {
      console.log('CONSOLE', event.params.type, event.params.args.map((a) => a.value ?? a.description).join(' '));
    }
    if (event.method === 'Log.entryAdded' && ['error', 'warning'].includes(event.params.entry.level)) {
      console.log('LOG', event.params.entry.level, event.params.entry.text);
    }
  }
}

if (mode === 'shot' || mode === 'scene') {
  await evaluate('new Promise(r => setTimeout(r, 1600))');
  const jpeg = outfile.toLowerCase().endsWith('.jpg') || outfile.toLowerCase().endsWith('.jpeg');
  const screenshot = await send('Page.captureScreenshot', jpeg ? { format: 'jpeg', quality: 90 } : { format: 'png' });
  writeFileSync(outfile, Buffer.from(screenshot.data, 'base64'));
  console.log('saved', outfile);
  report();
  const status = await evaluate('window.__glitch ? JSON.stringify(window.__glitch.status()) : "no game"');
  console.log(status);
} else if (mode === 'errors') {
  report();
  const status = await evaluate('window.__glitch ? JSON.stringify(window.__glitch.status()) : "no game"');
  console.log(status);
} else if (mode === 'input') {
  await evaluate('window.__glitch.game.screens.showPlaying(); window.__glitch.game.startRun();');
  await sleep(700);
  const box = { x: 640, y: 360 };
  const status0 = await evaluate('JSON.stringify(window.__glitch.status())');
  console.log('after start', status0);

  // Look slightly down and mine the block in front of the player.
  await send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyW', key: 'w', windowsVirtualKeyCode: 87 });
  await sleep(450);
  await send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'KeyW', key: 'w', windowsVirtualKeyCode: 87 });
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: box.x, y: box.y, movementX: 40, movementY: 60, button: 'none' });
  await sleep(150);
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'left', buttons: 1, clickCount: 1 });
  await sleep(1200);
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'left', buttons: 0, clickCount: 1 });
  await sleep(400);
  const status1 = await evaluate('JSON.stringify(window.__glitch.status())');
  console.log('after mine', status1);

  // Place a block with a right click.
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'right', buttons: 2, clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'right', buttons: 0, clickCount: 1 });
  await sleep(400);
  const status2 = await evaluate('JSON.stringify(window.__glitch.status())');
  console.log('after place', status2);

  const screenshot = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(outfile ?? 'tools/input.png', Buffer.from(screenshot.data, 'base64'));
  report();
} else if (mode === 'eval' || mode === 'evaltest') {
  const result = await evaluate(url);
  console.log(typeof result === 'string' ? result : JSON.stringify(result));
  report();
}

socket.close();
process.exit(0);
