// Real-input playtest over CDP: dispatches keyboard/mouse events at the page and reads the game's
// own state. No staged scenes are used; it plays the running game.
import { writeFileSync } from 'node:fs';

const url = process.argv[2] ?? 'http://localhost:8080/?test=1';
const outfile = process.argv[3] ?? 'tools/input.png';
const target = await fetch('http://127.0.0.1:9222/json/new?' + encodeURIComponent(url), { method: 'PUT' }).then((r) => r.json());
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
  } else if (message.method) events.push(message);
});
await new Promise((resolve) => socket.addEventListener('open', resolve));

function send(method, params = {}) {
  const id = nextId++;
  socket.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function evaluate(expression) {
  const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text + ' ' + (result.exceptionDetails.exception?.description ?? ''));
  return result.result.value;
}
async function status(label) {
  const raw = await evaluate('JSON.stringify(window.__glitch.status())');
  const parsed = JSON.parse(raw);
  console.log(label, JSON.stringify({ state: parsed.state, lives: parsed.lives, shards: parsed.shards, x: parsed.x, y: parsed.y, z: parsed.z, inv: parsed.inventory, anchors: parsed.anchors, warnings: parsed.warnings }));
  return parsed;
}
async function waitFor(expression, timeoutMs, label) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (await evaluate(expression)) return true;
    await sleep(300);
  }
  console.log('TIMEOUT', label);
  return false;
}
async function moveMouse(x, y, steps = 6) {
  for (let i = 1; i <= steps; i++) {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 640 + ((x - 640) * i) / steps, y: 300 + ((y - 300) * i) / steps, button: 'none' });
    await sleep(40);
  }
}
async function click(button = 'left', hold = 80) {
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 640, y: 360, button, buttons: button === 'left' ? 1 : 2, clickCount: 1 });
  await sleep(hold);
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 640, y: 360, button, buttons: 0, clickCount: 1 });
  await sleep(200);
}
async function keyDown(code, key, vk) {
  await send('Input.dispatchKeyEvent', { type: 'keyDown', code, key, windowsVirtualKeyCode: vk });
}
async function keyUp(code, key, vk) {
  await send('Input.dispatchKeyEvent', { type: 'keyUp', code, key, windowsVirtualKeyCode: vk });
}
function reportErrors() {
  let count = 0;
  for (const event of events) {
    if (event.method === 'Runtime.exceptionThrown') { count++; console.log('EXCEPTION', event.params.exceptionDetails.exception?.description ?? event.params.exceptionDetails.text); }
    if (event.method === 'Runtime.consoleAPICalled' && event.params.type === 'error') { count++; console.log('CONSOLE', event.params.args.map((a) => a.value ?? a.description).join(' ')); }
    if (event.method === 'Log.entryAdded' && event.params.entry.level === 'error') { count++; console.log('LOG', event.params.entry.text); }
  }
  console.log('console errors:', count);
}

await send('Runtime.enable');
await send('Log.enable');
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url });
await sleep(2600);

await evaluate("document.getElementById('btn-start').click()");
await sleep(600);
await waitFor("window.__glitch && window.__glitch.status().state === 'playing'", 5000, 'start');
await status('START');

// --- 1. mine with a held left click ---------------------------------------------------------
await moveMouse(640, 560, 6);
await sleep(300);
const beforeMine = await evaluate('JSON.stringify({ target: window.__glitch.game.getTarget(), inv: window.__glitch.status().inventory })');
console.log('MINE TARGET', beforeMine);
const beforeMineParsed = JSON.parse(beforeMine);
const mineTarget = beforeMineParsed.target;
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 640, y: 360, button: 'left', buttons: 1, clickCount: 1 });
let broke = false;
for (let i = 0; i < 30; i++) {
  await sleep(400);
  broke = await evaluate(`window.__glitch.blockAt(${mineTarget.x}, ${mineTarget.y}, ${mineTarget.z}) === 0`);
  if (broke) break;
}
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 640, y: 360, button: 'left', buttons: 0, clickCount: 1 });
await sleep(300);
const mined = await evaluate('JSON.stringify(window.__glitch.status().inventory)');
console.log('MINED', broke, 'inventory', mined);

// --- 2. place on a ground face ---------------------------------------------------------------
await evaluate('window.__glitch.teleport(0.5, 1.02, 1.5); window.__glitch.look(0, -0.5)');
await sleep(300);
const groundTarget = JSON.parse(await evaluate('JSON.stringify(window.__glitch.game.getTarget())'));
const beforeGround = (await status('BEFORE GROUND PLACE')).inventory.grid_slab;
await click('right');
const afterGround = (await status('AFTER GROUND PLACE')).inventory.grid_slab;
const groundPlaced = await evaluate(`window.__glitch.blockAt(${groundTarget.x}, ${groundTarget.y + 1}, ${groundTarget.z})`);
console.log('GROUND PLACE', { from: beforeGround, to: afterGround, block: groundPlaced });

// --- 3. place against a wall face ------------------------------------------------------------
await evaluate('window.__glitch.teleport(4.5, 1.02, 0.0); window.__glitch.look(0, -0.43)');
await sleep(400);
const wallTarget = JSON.parse(await evaluate('JSON.stringify(window.__glitch.game.getTarget())'));
const beforeWall = (await status('BEFORE WALL PLACE')).inventory.grid_slab;
await click('right');
const afterWall = (await status('AFTER WALL PLACE')).inventory.grid_slab;
console.log('WALL PLACE', { target: wallTarget, from: beforeWall, to: afterWall });

// --- 4. bridge over the void with the feet-block assist + edge catch -------------------------
const rim = JSON.parse(await evaluate(`(() => {
  const w = window.__glitch.game.world;
  for (let x = 8; x < 15; x++) {
    if (w.solid(x, 0, 3) && !w.solid(x + 1, 0, 3)) return JSON.stringify({ x, y: 0 });
  }
  return 'null';
})()`));
console.log('RIM', rim);
await evaluate(`window.__glitch.teleport(${rim.x + 0.5}, 1.02, 3.5); window.__glitch.look(-Math.PI/2, -1.35)`);
await sleep(400);
const bridgeBefore = (await status('BEFORE BRIDGE')).inventory.grid_slab;
await click('right');
await sleep(300);
const bridgeBlock = await evaluate(`window.__glitch.blockAt(${rim.x + 1}, 0, 3)`);
const bridgeAfter = (await status('AFTER BRIDGE')).inventory.grid_slab;
console.log('BRIDGE PLACE', { from: bridgeBefore, to: bridgeAfter, placedId: bridgeBlock });

await keyDown('KeyC', 'c', 67);
await keyDown('KeyW', 'w', 87);
await sleep(1400);
await keyUp('KeyW', 'w', 87);
const walked = await status('WALKED ONTO BRIDGE');
await sleep(1800);
await status('EDGE-CATCH HOLD');
await keyUp('KeyC', 'c', 67);
const stillOn = await evaluate('window.__glitch.status().y > 0.5');
console.log('EDGE CATCH KEPT PLAYER UP', stillOn);

// --- 5. mine the exposed Stabilizer Core and place the Anchor Pylon ---------------------------
await evaluate('window.__glitch.teleport(5.5, 1.02, 1.6); window.__glitch.look(0, -0.32)');
await sleep(400);
const coreTarget = JSON.parse(await evaluate('JSON.stringify(window.__glitch.game.getTarget())'));
console.log('CORE TARGET', coreTarget);
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 640, y: 360, button: 'left', buttons: 1, clickCount: 1 });
const gotCore = await waitFor('window.__glitch.status().inventory.anchor_pylon > 1', 12000, 'core mine');
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 640, y: 360, button: 'left', buttons: 0, clickCount: 1 });
await sleep(250);
await status('AFTER CORE MINE');
console.log('CORE MINE YIELDED PYLON', gotCore);

await keyDown('Digit3', '3', 51);
await keyUp('Digit3', '3', 51);
await evaluate('window.__glitch.look(0.4, -0.6)');
await sleep(300);
await click('right');
const anchored = await status('AFTER ANCHOR PLACE');

// --- 6. fall into the void, lose a life, respawn ---------------------------------------------
const firstLife = (await status('BEFORE FALL')).lives;
await evaluate('window.__glitch.teleport(24, -14, 24)');
const lostLife = await waitFor(`window.__glitch.status().lives < ${firstLife}`, 25000, 'fall');
const respawned = await status('AFTER FALL');
console.log('FALL + RESPAWN', lostLife, 'at', respawned.x, respawned.y, respawned.z);

// --- 7. lose the run and restart -------------------------------------------------------------
for (let i = 0; i < 2; i++) {
  const lives = (await status(`BEFORE FALL ${i + 2}`)).lives;
  await evaluate('window.__glitch.teleport(24, -14, 24)');
  await waitFor(`window.__glitch.status().lives < ${lives} || window.__glitch.status().state === 'lost'`, 25000, `fall ${i + 2}`);
  await sleep(600);
}
await waitFor("window.__glitch.status().state === 'lost'", 5000, 'lose state');
const loseVisible = await evaluate("!document.getElementById('screen-lose').classList.contains('hidden')");
console.log('LOSE SCREEN VISIBLE', loseVisible);
await status('LOST');
await evaluate("document.getElementById('btn-lose-restart').click()");
await sleep(900);
const restarted = await status('AFTER RESTART');
const screensHidden = await evaluate("['win','lose','pause','title'].every(id => document.getElementById('screen-'+id).classList.contains('hidden'))");
console.log('RESTART CLEAN', restarted.state === 'playing', screensHidden);

// --- 8. pause / resume -----------------------------------------------------------------------
await evaluate('window.__glitch.game.pauseRun()');
await sleep(300);
const pauseVisible = await evaluate("!document.getElementById('screen-pause').classList.contains('hidden')");
await evaluate("document.getElementById('btn-resume').click()");
await sleep(500);
const resumed = await evaluate("window.__glitch.status().state");
console.log('PAUSE / RESUME', pauseVisible, resumed);

// --- 9. collect shards and win ---------------------------------------------------------------
const crystals = await evaluate("JSON.stringify(window.__glitch.game.world.shards.map(s => ({ id: s.id, kind: s.kind, x: s.x, y: s.y, z: s.z })))");
for (const shard of JSON.parse(crystals)) {
  const before = (await evaluate('window.__glitch.status().shards'));
  await evaluate(`window.__glitch.teleport(${shard.x}, ${shard.y}, ${shard.z})`);
  const got = await waitFor(`window.__glitch.status().shards > ${before}`, 7000, `shard ${shard.id}`);
  console.log('SHARD', shard.id, got);
}
await waitFor("window.__glitch.status().shards === 12", 8000, 'all shards');
const final = await status('AFTER ALL SHARDS');
const winVisible = await evaluate("!document.getElementById('screen-win').classList.contains('hidden')");
const winStats = await evaluate("document.getElementById('win-time').textContent + ' / ' + document.getElementById('win-integrity').textContent");
console.log('WIN', final.state, winVisible, winStats);

const screenshot = await send('Page.captureScreenshot', { format: 'png' });
writeFileSync(outfile, Buffer.from(screenshot.data, 'base64'));
reportErrors();
socket.close();
process.exit(0);
