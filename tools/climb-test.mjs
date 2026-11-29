// Real-input climb test: walks and bunny-hops the mech tower's service stair with actual key
// events, then reports the head-top position. Narrow viewport keeps SwiftShader responsive.
const url = process.argv[2] ?? 'http://localhost:8080/?test=1';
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
async function evaluate(expression) {
  const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text + ' ' + (result.exceptionDetails.exception?.description ?? ''));
  return result.result.value;
}
async function keyDown(code, key, vk) {
  await send('Input.dispatchKeyEvent', { type: 'keyDown', code, key, windowsVirtualKeyCode: vk });
}
async function keyUp(code, key, vk) {
  await send('Input.dispatchKeyEvent', { type: 'keyUp', code, key, windowsVirtualKeyCode: vk });
}
async function reading() {
  return JSON.parse(await evaluate('JSON.stringify(window.__glitch.status())'));
}
async function walkUntil(predicate, timeoutMs, label) {
  const started = Date.now();
  let last = null;
  while (Date.now() - started < timeoutMs) {
    last = await reading();
    if (predicate(last)) {
      console.log('REACHED', label, JSON.stringify({ x: last.x, y: last.y, z: last.z }));
      return last;
    }
    await sleep(120);
  }
  console.log('TIMEOUT', label, JSON.stringify({ x: last.x, y: last.y, z: last.z }));
  return last;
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
await send('Emulation.setDeviceMetricsOverride', { width: 640, height: 360, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url });
await sleep(2500);
await evaluate("document.getElementById('btn-start').click()");
await sleep(600);
for (let i = 0; i < 40; i++) {
  if (await evaluate("window.__glitch && window.__glitch.status().state === 'playing'")) break;
  await sleep(250);
}

// Stand at the foot of the stair and face west (−x), with the tower's back at z = −5.
await evaluate('window.__glitch.teleport(-0.5, 1.02, -4.5); window.__glitch.look(Math.PI/2, 0)');
await sleep(300);
const start = await reading();
console.log('CLIMB START', JSON.stringify({ x: start.x, y: start.y, z: start.z }));

await keyDown('KeyW', 'w', 87);
await keyDown('Space', ' ', 32);
// 1. Bunny-hop up the service stair to the top landing (the guard stops the walk west).
await walkUntil((s) => s.onGround && s.y >= 8.9 && s.x <= -7.4 && s.z <= -4.4, 180000, 'stair top');
// 2. Turn toward the shoulder (+x,+z) and jump up onto the pad.
await evaluate('window.__glitch.look(-Math.PI/4*3, 0)');
await walkUntil((s) => s.onGround && s.y >= 9.9 && s.z >= -4.0, 45000, 'left shoulder');
// 3. Face east (+x) and hop the catwalk ledges beside the head.
await evaluate('window.__glitch.look(-Math.PI/2, 0)');
await walkUntil((s) => s.onGround && s.y >= 10.9, 45000, 'head ledge');
// 4. Last hop onto the top of the head.
await evaluate('window.__glitch.look(-Math.PI/4*3, 0)');
const top = await walkUntil((s) => s.onGround && s.y >= 11.9, 45000, 'head top');
await keyUp('KeyW', 'w', 87);
await keyUp('Space', ' ', 32);
await sleep(800);

const end = await reading();
const onTop = end.y >= 11.8 && end.x > -5.6 && end.x < -2.9 && end.z > -3.6 && end.z < -0.8;
console.log('CLIMB END', JSON.stringify({ x: end.x, y: end.y, z: end.z }), 'ON HEAD TOP', onTop);
reportErrors();
socket.close();
process.exit(onTop ? 0 : 1);
