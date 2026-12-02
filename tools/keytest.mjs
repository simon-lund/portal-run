// Usage: start Chrome with --remote-debugging-port=9333 on the game URL, then: node tools/keytest.mjs
// Real key events through Chrome DevTools Protocol against the hosted build.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const targets = await (await fetch("http://127.0.0.1:9333/json")).json();
const page = targets.find((t) => t.type === "page");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pending = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
const cdp = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => (await cdp("Runtime.evaluate", { expression: expr, returnByValue: true })).result.result.value;
const KEYS = { Enter: [13, "Enter", "\r"], Tab: [9, "Tab"], ArrowUp: [38, "ArrowUp"], ArrowDown: [40, "ArrowDown"], ArrowLeft: [37, "ArrowLeft"], ArrowRight: [39, "ArrowRight"],
  KeyQ: [81, "q", "q"], KeyE: [69, "e", "e"], KeyU: [85, "u", "u"], KeyR: [82, "r", "r"], KeyH: [72, "h", "h"], Digit1: [49, "1", "1"], Digit2: [50, "2", "2"], Digit3: [51, "3", "3"] };
async function key(code, shift = false, wait = 250) {
  const [vk, k, text] = KEYS[code];
  const mod = shift ? 8 : 0;
  if (shift) await cdp("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "Shift", code: "ShiftLeft", windowsVirtualKeyCode: 16, modifiers: 8 });
  await cdp("Input.dispatchKeyEvent", { type: text ? "keyDown" : "rawKeyDown", key: k, code, windowsVirtualKeyCode: vk, text, modifiers: mod });
  await cdp("Input.dispatchKeyEvent", { type: "keyUp", key: k, code, windowsVirtualKeyCode: vk, modifiers: mod });
  if (shift) await cdp("Input.dispatchKeyEvent", { type: "keyUp", key: "Shift", code: "ShiftLeft", windowsVirtualKeyCode: 16 });
  await sleep(wait);
}
const S = `window.portalRun.scene.getScenes(true)[0]`;
const snap = () => ev(`(() => { const s = ${S}; return { scene: s.sys.settings.key, mode: s.mode, active: s.active, rick: s.state?.rick, morty: s.state?.morty, rf: s.state?.rf, portals: s.state?.portals, riddle: s.state?.riddle, moves: s.moves, help: !!s.helpBox, level: s.level?.id, focus: document.activeElement?.tagName }; })()`);
let fails = 0;
const check = (ok, what, got) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${ok ? "" : "  got " + JSON.stringify(got)}`); if (!ok) fails++; };
const dist = (a, b) => { const [ax, ay] = a.split(",").map(Number); const [bx, by] = b.split(",").map(Number); return Math.abs(ax - bx) + Math.abs(ay - by); };

await sleep(3000);
let s = await snap(); check(s.scene === "title", "title scene", s);
await key("Enter", false, 2500);
s = await snap(); check(s.scene === "play" && s.level === "pilot", "Enter starts level 1", s);
let before = s; await key("ArrowRight");
s = await snap(); check(dist(before.rick, s.rick) === 1, "one arrow = exactly one cell (L1)", [before.rick, s.rick]);
await key("Tab"); s = await snap(); check(s.active === "morty" && s.focus === "BODY", "Tab switches to Morty, focus stays", s);
await key("Tab"); s = await snap(); check(s.active === "rick", "Tab back to Rick", s);
before = s; await key("ArrowUp", true); s = await snap(); check(s.rf === "u" && s.rick === before.rick, "Shift+Up aims without moving", s);
await key("KeyQ"); s = await snap(); check(!!s.portals[0], "Q fires green portal", s.portals);
await key("ArrowDown", true); await key("KeyE"); s = await snap(); check(!!s.portals[1], "Shift+Down, E fires blue portal", s.portals);
before = s; await key("KeyU"); s = await snap(); check(!s.portals[1] && s.moves === before.moves - 1, "U undoes the blue portal", s);
await key("KeyH"); s = await snap(); check(s.help, "H opens controls", s);
await key("KeyH"); s = await snap(); check(!s.help, "H closes controls", s);
await key("KeyR", false, 400); s = await snap(); check(s.moves === 0 && !s.portals[0], "R restarts", s);
// riddle via real keys: replay the recorded solution token-by-token with real key events
const sol = (await ev(`${S}.level.solution`)).split(" ");
const arrow = { u: "ArrowUp", d: "ArrowDown", l: "ArrowLeft", r: "ArrowRight" };
let riddleSeen = false;
for (const t of sol) {
  const who = t[0] === "M" ? "morty" : "rick";
  if ((await snap()).active !== who) await key("Tab", false, 150);
  if (t[0] === "G" || t[0] === "B") { await key(arrow[t[1]], true, 150); await key(t[0] === "G" ? "KeyQ" : "KeyE", false, 200); continue; }
  await key(arrow[t[1]], false, 180);
  s = await snap();
  if (s.mode === "riddle") {
    riddleSeen = true;
    const ans = await ev(`${S}.riddle.answer`);
    await key("Digit" + (((ans + 1) % 3) + 1), false, 300);
    s = await snap(); check(s.mode === "riddle" && !s.riddle, "wrong answer keeps riddle open", s);
    await key("Digit" + (ans + 1), false, 300);
    s = await snap(); check(s.mode === "playing" && s.riddle, "right answer opens the gate", s);
  }
}
check(riddleSeen, "riddle dialog appeared", riddleSeen);
s = await snap(); check(s.mode === "complete", "level 1 completed with real keys", s);
await key("KeyU", false, 900); s = await snap(); check(s.mode === "playing" && !(await ev(`!!${S}.completeBox`)), "U right after winning: back to playing, no stale Cleared box", s);
// win again and continue
const last = sol[sol.length - 1];
if ((await snap()).active !== (last[0] === "M" ? "morty" : "rick")) await key("Tab", false, 150);
await key(arrow[last[1]], false, 900);
s = await snap(); check(s.mode === "complete", "re-win after undo", s);
await key("Enter", false, 2500);
s = await snap(); check(s.level === "anatomy_park", "Enter goes to level 2", s);
before = s; await key("ArrowRight", false, 300);
s = await snap(); check(dist(before.rick, s.rick) <= 1 && s.moves - before.moves <= 1, "one arrow = at most one cell on L2 (no stacked listeners)", [before, s]);
console.log(fails ? `RESULT: FAIL (${fails})` : "RESULT: PASS");
ws.close();
process.exit(fails ? 1 : 0);
