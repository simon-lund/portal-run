// Portal Run: Phaser 3 front end. Rules live in rules.js; this file only renders and wires input.
// Screens (MECE): Title -> Play (playing <-> riddle -> complete) -> next Play | End -> Title.
// `?autoplay=1` replays every level's recorded solution through the same key handler (for demos and checks).
import { Rules, DIRS, xy } from "./rules.js";
import { replay } from "./solver.js";
import { makeRiddle } from "./riddle.js";
import * as sfx from "./sfx.js";

const Phaser = window.Phaser;
const W = 1280;
const H = 720;
const TOP = 72;
const BOTTOM = 36;
const TEX = 128; // source texture cell size (SVGs rasterised at 2x for crispness)
const TILE = { floor_a: 0, floor_b: 1, wall: 2, pit: 3, pit_filled: 4, plate: 5, plate_held: 6, door_closed: 7, door_open: 8, gate_closed: 9, gate_open: 10, exit: 11, floor_accent: 12 };
const PALETTES = {
  garage: { tint: 0xc4cdb4, accent: 0x97ce4c, bg: 0x0e120e },
  anatomy: { tint: 0xf3b0bf, accent: 0xff9eb5, bg: 0x1a0910 },
  citadel: { tint: 0xb3cbe3, accent: 0x7fd3ff, bg: 0x081019 },
};
const PORTAL_COLORS = [0x6cff3c, 0x3cb7ff];
const SPECIES_TINT = { Human: 0xe8c39e, Alien: 0x9be27a, Humanoid: 0x7cc6d8, Disease: 0xd070c0, Robot: 0xb4c0cc, Animal: 0xd9a066, Cronenberg: 0xd98080 };
const KEY_DIR = { ArrowUp: "u", KeyW: "u", ArrowDown: "d", KeyS: "d", ArrowLeft: "l", KeyA: "l", ArrowRight: "r", KeyD: "r" };
const CONFIRM = new Set(["Enter", "NumpadEnter", "Space"]);
const FONT = "'Trebuchet MS', 'Segoe UI', system-ui, sans-serif";
const DISPLAY_FONT = "'Gloria Hallelujah', 'Comic Sans MS', cursive"; // big headings only (size L)
const QUIPS = {
  cant_push: ["Rick: Not a forklift, Morty.", "Rick: *burp* Your job."],
  morty_gun: ["Morty: Rick won't let me!"],
  wrong: ["Rick: Wrong. *burp*", "Morty: Aw geez, no."],
};
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

// API snapshot lookups, built once from the loader cache.
const Db = {
  init(cache) {
    for (const kind of ["episodes", "characters", "locations"]) {
      this[kind] = cache.json.get(kind);
      this[kind + "ById"] = new Map(this[kind].map((r) => [r.id, r]));
    }
    this.levels = cache.json.get("levels");
  },
  all(kind) { return this[kind]; },
  episode(id) { return this.episodesById.get(id); },
  character(id) { return this.charactersById.get(id); },
  location(id) { return this.locationsById.get(id); },
};

const store = {
  get(k) { try { return JSON.parse(localStorage.getItem("portalrun." + k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem("portalrun." + k, JSON.stringify(v)); } catch { /* private mode */ } },
};

// One type system for the whole UI: three sizes, three tones. Outline only for labels on the map.
const SIZES = { L: 56, M: 24, S: 16 };
const TONES = { fg: "#e6e9ec", muted: "#8a949c", accent: "#97ce4c" };
const OUTLINE = { stroke: "#000000", strokeThickness: 4 };
const text = (scene, x, y, str, size = "M", tone = "fg", extra = {}) =>
  scene.add.text(x, y, str, { fontFamily: size === "L" ? DISPLAY_FONT : FONT, fontSize: SIZES[size] + "px", color: TONES[tone], padding: { top: 6, bottom: 6 }, ...extra });

// ---------------------------------------------------------------- Boot

class BootScene extends Phaser.Scene {
  constructor() { super("boot"); }

  preload() {
    const bar = this.add.rectangle(W / 2 - 200, H / 2, 0, 8, 0x97ce4c).setOrigin(0, 0.5);
    this.load.on("progress", (p) => (bar.width = 400 * p));
    for (const kind of ["episodes", "characters", "locations"]) this.load.json(kind, `data/${kind}.json`);
    this.load.json("levels", "levels/levels.json");
    this.load.svg("tiles", "assets/tiles.svg", { width: TEX * 13, height: TEX });
    for (const k of ["rick", "morty", "crate", "portal", "npc"]) this.load.svg(k, `assets/${k}.svg`, { width: TEX, height: TEX });
    this.load.svg("spark", "assets/spark.svg", { width: 32, height: 32 });
    this.load.on("loaderror", (f) => console.warn("asset missing, using placeholder:", f.key));
  }

  async create() {
    // Canvas text can't wait for fonts by itself; make sure the display font is ready first.
    try { await document.fonts.load(`${SIZES.L}px 'Gloria Hallelujah'`); } catch { /* fall back to cursive */ }
    Db.init(this.cache);
    makePlaceholders(this);
    makePortalTextures(this);
    this.scene.start("title");
  }
}

// Bakes a colour into a copy of a texture. Tint is WebGL-only in Phaser; baking keeps
// green vs blue portals (gameplay-critical) distinct on the Canvas renderer too.
function bakeTint(scene, src, key, color) {
  if (scene.textures.exists(key)) return key;
  const img = scene.textures.get(src).getSourceImage();
  const ct = scene.textures.createCanvas(key, img.width, img.height);
  const ctx = ct.getContext();
  ctx.drawImage(img, 0, 0);
  ctx.globalCompositeOperation = "multiply";
  ctx.fillStyle = "#" + color.toString(16).padStart(6, "0");
  ctx.fillRect(0, 0, img.width, img.height);
  ctx.globalCompositeOperation = "destination-in";
  ctx.drawImage(img, 0, 0);
  ct.refresh();
  return key;
}

// Generated portal art: a soft radial glow (no hard edges) per colour. The "plasma" on top is
// drawn live in Portal.update, so the filaments can wiggle.
function makePortalTextures(scene) {
  const N = 256;
  PORTAL_COLORS.forEach((col, i) => {
    const c = Phaser.Display.Color.IntegerToColor(col);
    const base = scene.textures.createCanvas("portalBase" + i, N, N);
    const ctx = base.getContext();
    const g = ctx.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N / 2);
    const rgba = (r, gg, b, a) => `rgba(${Math.round(r)},${Math.round(gg)},${Math.round(b)},${a})`;
    g.addColorStop(0.0, rgba(240, 255, 235, 0.95));
    g.addColorStop(0.18, rgba(c.red * 0.5 + 128, c.green * 0.5 + 128, c.blue * 0.5 + 128, 0.85));
    g.addColorStop(0.5, rgba(c.red, c.green, c.blue, 0.55));
    g.addColorStop(0.72, rgba(c.red * 0.7, c.green * 0.7, c.blue * 0.7, 0.3));
    g.addColorStop(1.0, rgba(c.red, c.green, c.blue, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, N, N);
    base.refresh();
  });
}

// A portal seen from above, like a plasma ball: a soft glow plus wiggly, blurred filaments
// that swirl from the core to a wobbling rim. Blur is faked with wide faint passes under thin
// bright ones (works on both WebGL and Canvas renderers).
class Portal {
  constructor(scene, i, size, depth = 1) {
    this.size = size;
    this.color = PORTAL_COLORS[i];
    this.light = Phaser.Display.Color.IntegerToColor(this.color).lighten(35).color;
    this.base = scene.add.image(0, 0, "portalBase" + i).setDepth(depth);
    this.g = scene.add.graphics().setDepth(depth + 0.1).setBlendMode(Phaser.BlendModes.ADD);
    this.t = Math.random() * 10;
    this.grow = 1;
    this.x = 0;
    this.y = 0;
  }

  setPosition(x, y) { this.x = x; this.y = y; this.base.setPosition(x, y); this.g.setPosition(x, y); return this; }
  setVisible(v) { this.base.setVisible(v); this.g.setVisible(v); return this; }
  get visible() { return this.base.visible; }
  setScale(g) { this.grow = g; this.update(0); return this; }
  destroy() { this.base.destroy(); this.g.destroy(); }

  update(delta) {
    this.t += delta / 1000;
    const t = this.t;
    const R = (this.size / 2) * this.grow;
    const breathe = 1 + 0.04 * Math.sin(t * 2.3);
    this.base.setScale((this.size * 1.25 * this.grow * breathe) / 256);
    const g = this.g.clear();
    if (R < 1) return;
    // filaments: core -> rim, curving (swirl) and jittering (wiggle)
    const F = 9;
    const S = 14;
    const paths = [];
    for (let f = 0; f < F; f++) {
      const a0 = (f / F) * Math.PI * 2 - t * 0.9 + 0.35 * Math.sin(t * 1.3 + f * 2.1);
      const pts = [];
      for (let j = 0; j <= S; j++) {
        const u = j / S;
        const r = u * R * (0.92 + 0.08 * Math.sin(t * 3 + f));
        const wig = (0.22 * Math.sin(u * 9 + t * 11 + f * 1.7) + 0.12 * Math.sin(u * 23 - t * 17 + f)) * u;
        const a = a0 + u * 1.6 + wig;
        pts.push(new Phaser.Math.Vector2(Math.cos(a) * r, Math.sin(a) * r));
      }
      paths.push(pts);
    }
    for (const [w, alpha, col] of [[R * 0.22, 0.06, this.color], [R * 0.1, 0.14, this.color], [R * 0.035, 0.55, this.light]]) {
      g.lineStyle(Math.max(1, w), col, alpha);
      for (const pts of paths) g.strokePoints(pts, false);
    }
    // wobbling rim
    const rim = [];
    for (let j = 0; j <= 48; j++) {
      const a = (j / 48) * Math.PI * 2;
      const r = R * (1 + 0.05 * Math.sin(a * 5 + t * 4) + 0.03 * Math.sin(a * 9 - t * 6));
      rim.push(new Phaser.Math.Vector2(Math.cos(a) * r, Math.sin(a) * r));
    }
    for (const [w, alpha] of [[R * 0.25, 0.08], [R * 0.1, 0.22], [R * 0.04, 0.6]]) {
      g.lineStyle(Math.max(1, w), w < R * 0.05 ? this.light : this.color, alpha);
      g.strokePoints(rim, true);
    }
    g.fillStyle(0xffffff, 0.5 + 0.2 * Math.sin(t * 5)).fillCircle(0, 0, R * 0.12);
  }
}

// Grey-box fallbacks so the game runs even before (or without) the SVG art.
function makePlaceholders(scene) {
  const g = scene.make.graphics({ add: false });
  const has = (k) => scene.textures.exists(k) && scene.textures.get(k).key !== "__MISSING";
  if (!has("tiles")) {
    const cols = [0x3a3d42, 0x34373c, 0x5a5f66, 0x050608, 0x7a5a36, 0x8a8f99, 0x97ce4c, 0xc9a227, 0x3a3d42, 0x7340b0, 0x3a3d42, 0x5f9a2c, 0x3a3d42];
    cols.forEach((c, i) => { g.fillStyle(c).fillRect(i * TEX, 0, TEX, TEX); g.lineStyle(4, 0x000000, 0.3).strokeRect(i * TEX + 2, 2, TEX - 4, TEX - 4); });
    g.generateTexture("tiles", TEX * 13, TEX);
    g.clear();
  }
  const blob = (key, color, r = 40) => {
    if (has(key)) return;
    g.clear().fillStyle(color).fillCircle(TEX / 2, TEX / 2, r).lineStyle(6, 0x1b1b1f).strokeCircle(TEX / 2, TEX / 2, r);
    g.generateTexture(key, TEX, TEX);
  };
  blob("rick", 0xa9d8f2);
  blob("morty", 0xf5d630);
  blob("npc", 0xffffff);
  blob("portal", 0xffffff, 54);
  if (!has("crate")) { g.clear().fillStyle(0x8a6239).fillRect(14, 14, 100, 100).lineStyle(6, 0x4d331b).strokeRect(14, 14, 100, 100); g.generateTexture("crate", TEX, TEX); }
  if (!has("spark")) { g.clear().fillStyle(0xffffff).fillCircle(16, 16, 10); g.generateTexture("spark", 32, 32); }
  g.destroy();
}

// ---------------------------------------------------------------- Title / Card / End

class TitleScene extends Phaser.Scene {
  constructor() { super("title"); }

  create() {
    this.cameras.main.setBackgroundColor(0x07090c);
    const stars = this.add.particles(0, 0, "spark", { x: { min: 0, max: W }, y: { min: 0, max: H }, lifespan: 4000, scale: { start: 0.25, end: 0 }, alpha: { start: 0.6, end: 0 }, frequency: 60, tint: [0x97ce4c, 0x3cb7ff, 0xffffff] });
    stars.setDepth(-1);
    this.portal = new Portal(this, 0, 170, 0).setPosition(W / 2, 150);
    text(this, W / 2, 290, "Portal Run", "L", "accent").setOrigin(0.5);
    const rick = this.add.image(W / 2 - 70, 440, "rick").setScale(1.1);
    const morty = this.add.image(W / 2 + 70, 440, "morty").setScale(1.1);
    this.tweens.add({ targets: [rick, morty], y: 430, yoyo: true, repeat: -1, duration: 600, ease: "Sine.InOut", delay: (t, k, v, i) => i * 300 });
    const prompt = text(this, W / 2, 560, "Enter ▶", "M", "muted").setOrigin(0.5);
    text(this, W / 2, H - 28, "unofficial fan project", "S", "muted").setOrigin(0.5).setAlpha(0.6);
    this.tweens.add({ targets: prompt, alpha: 0.35, yoyo: true, repeat: -1, duration: 700 });
    this.input.keyboard.on("keydown", (e) => this.onKey(e.code));
    this.input.on("pointerdown", () => this.onKey("Enter"));
    if (new URLSearchParams(location.search).has("autoplay") && !window.__autoplayStarted) {
      window.__autoplayStarted = true;
      runAutoplay(this.game);
    }
  }

  update(time, delta) {
    this.portal.update(delta);
  }

  onKey(code) {
    if (CONFIRM.has(code)) this.scene.start("play", { index: 0 });
  }
}


class EndScene extends Phaser.Scene {
  constructor() { super("end"); }

  create() {
    this.cameras.main.setBackgroundColor(0x07090c).fadeIn(300);
    text(this, W / 2, 290, "Thanks for playing", "L", "accent").setOrigin(0.5);
    text(this, W / 2, 360, "More dimensions soon", "M", "muted").setOrigin(0.5);
    text(this, W / 2, 560, "Enter ▶", "M", "muted").setOrigin(0.5);
    text(this, W / 2, H - 28, "unofficial fan project", "S", "muted").setOrigin(0.5).setAlpha(0.6);
    this.input.keyboard.on("keydown", (e) => this.onKey(e.code));
    this.input.on("pointerdown", () => this.onKey("Enter"));
  }

  onKey(code) {
    if (CONFIRM.has(code) || code === "Escape") this.scene.start("title");
  }
}

// ---------------------------------------------------------------- Play

class PlayScene extends Phaser.Scene {
  constructor() { super("play"); }

  create({ index }) {
    this.index = index;
    this.level = Db.levels[index];
    this.palette = PALETTES[this.level.palette] ?? PALETTES.garage;
    this.npc = Db.character(this.level.npc_id);
    this.riddle = makeRiddle(Db, this.npc, this.level.riddle);
    this.mode = "playing"; // playing | riddle | complete
    this.cameras.main.setBackgroundColor(this.palette.bg).fadeIn(200);
    this.input.keyboard.addCapture("TAB,SPACE,UP,DOWN,LEFT,RIGHT,BACKSPACE");
    this.input.keyboard.on("keydown", (e) => this.onKey(e.code, e.shiftKey));
    this.buildHud();
    this.startLevel();
    this.showBanner();
  }

  // Episode title over the level for a moment, then Rick says the intro line in-world.
  showBanner() {
    const ep = Db.episode(this.level.episode_id);
    const band = this.add.container(W / 2, H / 2).setDepth(500).setAlpha(0);
    band.add([
      this.add.rectangle(0, 0, W, 150, 0x000000, 0.7),
      text(this, 0, -38, ep.episode, "S", "muted").setOrigin(0.5),
      text(this, 0, 12, ep.name, "L", "accent").setOrigin(0.5),
    ]);
    this.tweens.chain({
      targets: band,
      tweens: [
        { alpha: 1, duration: 250 },
        { alpha: 0, duration: 350, delay: 1300 },
      ],
      onComplete: () => { band.destroy(); this.bubble("rick", this.level.intro, 4); },
    });
  }

  // -- level lifecycle

  startLevel() {
    this.rules = new Rules(this.level.map);
    this.state = this.rules.initialState();
    this.history = [];
    this.moves = 0;
    this.active = "rick";
    // Owns this level's game objects so restart can clear them. Not a Phaser Container on
    // purpose: containers render as one unit, which would put every sprite under the tilemap
    // and stop per-sprite depth sorting.
    this.world?.destroy();
    this.world = {
      list: [],
      add(o) { this.list.push(...[o].flat()); },
      destroy() { this.list.forEach((x) => x.destroy()); this.list = []; },
    };
    const areaW = W - 80;
    const areaH = H - TOP - BOTTOM - 50;
    this.T = Math.floor(Math.min(areaW / this.rules.width, areaH / this.rules.height, 72));
    this.k = this.T / TEX;
    this.ox = Math.round((W - this.rules.width * this.T) / 2);
    this.oy = Math.round(TOP + 50 + (areaH - this.rules.height * this.T) / 2);
    this.buildTilemap();
    this.buildActors();
    this.syncAll(true);
    this.refreshHud();
  }

  cellXY(c) {
    const [x, y] = xy(c);
    return [this.ox + (x + 0.5) * this.T, this.oy + (y + 0.5) * this.T];
  }

  buildTilemap() {
    this.tilemap?.destroy();
    const data = [];
    for (let y = 0; y < this.rules.height; y++) data.push(new Array(this.rules.width).fill(TILE.wall));
    this.tilemap = this.make.tilemap({ data, tileWidth: TEX, tileHeight: TEX });
    const ts = this.tilemap.addTilesetImage("tiles", "tiles", TEX, TEX, 0, 0);
    this.layer = this.tilemap.createLayer(0, ts, this.ox, this.oy).setScale(this.k).setDepth(0);
    this.refreshTiles();
  }

  tileIndex(c) {
    const s = this.state;
    const [x, y] = xy(c);
    switch (this.rules.tile(c)) {
      case "#": return TILE.wall;
      case "~": return s.filled.includes(c) ? TILE.pit_filled : TILE.pit;
      case "_": return this.rules.occupant(s, c) ? TILE.plate_held : TILE.plate;
      case "D": return this.rules.doorOpen(s, c) ? TILE.door_open : TILE.door_closed;
      case "?": return s.riddle ? TILE.gate_open : TILE.gate_closed;
      case "X": return TILE.exit;
      default: return (x * 7 + y * 13) % 11 === 0 ? TILE.floor_accent : (x + y) % 2 ? TILE.floor_b : TILE.floor_a;
    }
  }

  refreshTiles() {
    const neutral = new Set([TILE.floor_a, TILE.floor_b, TILE.floor_accent, TILE.wall, TILE.door_open, TILE.gate_open, TILE.pit_filled]);
    for (const c of this.rules.tiles.keys()) {
      const [x, y] = xy(c);
      const idx = this.tileIndex(c);
      const t = this.layer.putTileAt(idx, x, y);
      t.tint = neutral.has(idx) ? this.palette.tint : 0xffffff;
    }
  }

  buildActors() {
    const k = this.k;
    this.portals = PORTAL_COLORS.map((col, i) => {
      const img = new Portal(this, i, this.T * 0.9, 1).setVisible(false);
      const fx = this.add.particles(0, 0, "spark", { speed: { min: 4, max: 14 }, lifespan: 900, scale: { start: k * 1.4, end: 0 }, alpha: { start: 0.7, end: 0 }, tint: col, frequency: 160, blendMode: "ADD", emitting: false }).setDepth(2);
      this.world.add([img, fx]);
      return { img, fx, cell: null };
    });
    this.burst = this.add.particles(0, 0, "spark", { speed: { min: 40, max: 140 }, lifespan: 400, scale: { start: k * 1.2, end: 0 }, alpha: { start: 0.9, end: 0 }, blendMode: "ADD", emitting: false }).setDepth(50);
    this.confetti = this.add.particles(0, 0, "spark", { speed: { min: 80, max: 200 }, angle: { min: 200, max: 340 }, gravityY: 400, lifespan: 900, scale: { start: k * 0.9, end: k * 0.3 }, tint: [0x97ce4c, 0x3cb7ff, 0xf5d630, 0xffffff], emitting: false }).setDepth(50);
    this.aim = this.add.graphics().setDepth(3);
    this.beam = this.add.graphics().setDepth(40);
    this.ring = this.add.ellipse(0, 0, this.T * 0.8, this.T * 0.3).setStrokeStyle(3, 0xffffff, 0.8).setDepth(4);
    this.tweens.add({ targets: this.ring, alpha: 0.35, yoyo: true, repeat: -1, duration: 500 });
    this.crates = new Map();
    if (this.rules.npc) {
      const [nx, ny] = this.cellXY(this.rules.npc);
      this.npcTex = bakeTint(this, "npc", "npc_" + this.npc.species, SPECIES_TINT[this.npc.species] ?? 0xe0a060);
      this.npcImg = this.add.image(nx, ny, this.npcTex).setScale(k);
      this.tweens.add({ targets: this.npcImg, y: ny - this.T * 0.06, yoyo: true, repeat: -1, duration: 900, ease: "Sine.InOut" });
      this.npcBang = text(this, nx, ny - this.T * 0.62, "!", "M", "accent", OUTLINE).setOrigin(0.5);
      this.tweens.add({ targets: this.npcBang, y: this.npcBang.y - 6, yoyo: true, repeat: -1, duration: 400 });
      this.npcName = text(this, nx, ny + this.T * 0.55, this.npc.name, "S", "fg", OUTLINE).setOrigin(0.5, 0);
      this.npcImg.setDepth(10 + ny / 1000);
      this.world.add([this.npcImg, this.npcBang, this.npcName]);
      this.npcBang.setDepth(60);
      this.npcName.setDepth(60);
    }
    this.chars = {};
    for (const who of ["rick", "morty"]) {
      const [x, y] = this.cellXY(this.state[who]);
      this.chars[who] = this.add.image(x, y, who).setScale(k);
      this.world.add(this.chars[who]);
    }
    this.world.add([this.burst, this.confetti, this.aim, this.beam, this.ring]);
  }

  // -- state -> visuals

  syncAll(snap = false, events = []) {
    const old = this.prevState ?? this.state;
    const s = this.state;
    this.refreshTiles();
    // characters: slide, or pop if they went through a portal
    for (const who of ["rick", "morty"]) {
      const img = this.chars[who];
      const [x, y] = this.cellXY(s[who]);
      const facing = who === "rick" ? s.rf : s.mf;
      if (facing === "l") img.setFlipX(true);
      if (facing === "r") img.setFlipX(false);
      if (old[who] === s[who] && !snap) continue;
      this.tweens.killTweensOf(img);
      img.setScale(this.k);
      const [ox, oy] = xy(old[who]);
      const [nx, ny] = xy(s[who]);
      if (snap) img.setPosition(x, y);
      else if (Math.abs(ox - nx) + Math.abs(oy - ny) > 1) {
        img.setPosition(x, y).setScale(this.k * 0.2);
        this.tweens.add({ targets: img, scale: this.k, duration: 260, ease: "Back.Out" });
      } else {
        this.tweens.add({ targets: img, x, y, duration: 110, ease: "Quad.Out" });
        this.tweens.add({ targets: img, scaleY: this.k * 0.88, scaleX: this.k * 1.08, duration: 55, yoyo: true });
      }
    }
    this.syncCrates(old, s, snap, events);
    // portals
    s.portals.forEach((c, i) => {
      const p = this.portals[i];
      if (c === p.cell) return;
      p.cell = c;
      p.img.setVisible(!!c);
      if (!c) { p.fx.stop(); return; }
      const [x, y] = this.cellXY(c);
      p.img.setPosition(x, y);
      p.fx.setPosition(x, y).start();
      if (!snap) {
        p.img.setScale(0);
        this.tweens.addCounter({ from: 0, to: 1, duration: 380, ease: "Elastic.Out", easeParams: [1, 0.6], onUpdate: (tw) => p.img.setScale(tw.getValue()) });
      } else p.img.setScale(1);
    });
    if (events.includes("teleport") || events.includes("crate_teleport")) {
      for (const c of s.portals) if (c) this.burst.explode(16, ...this.cellXY(c));
      this.cameras.main.flash(80, 60, 80, 60, false);
    }
    if (events.includes("fill")) {
      const c = s.filled.find((f) => !old.filled.includes(f));
      if (c) this.burst.explode(12, ...this.cellXY(c));
      this.cameras.main.shake(120, 0.004);
    }
    if (events.includes("blocked") || events.includes("cant_push")) this.cameras.main.shake(70, 0.0025);
    if (this.npcBang) this.npcBang.setVisible(!s.riddle);
    this.prevState = structuredClone(s);
    this.drawAim();
  }

  syncCrates(old, s, snap, events) {
    const next = new Map();
    const gone = old.crates.filter((c) => !s.crates.includes(c));
    const fresh = s.crates.filter((c) => !this.crates.has(c) || snap);
    for (const c of s.crates) if (this.crates.has(c) && !snap) next.set(c, this.crates.get(c));
    for (const c of fresh) {
      const [x, y] = this.cellXY(c);
      let img = gone.length && !snap ? this.crates.get(gone[0]) : null;
      if (img) {
        this.crates.delete(gone[0]);
        if (events.includes("crate_teleport")) {
          img.setPosition(x, y).setScale(this.k * 0.2);
          this.tweens.add({ targets: img, scale: this.k, duration: 250, ease: "Back.Out" });
        } else {
          this.tweens.add({ targets: img, x, y, duration: 110, ease: "Quad.Out" });
        }
      } else {
        img = this.add.image(x, y, "crate").setScale(this.k);
        this.world.add(img);
      }
      next.set(c, img);
    }
    // crates that vanished into a pit or were replaced on snap
    for (const [c, img] of this.crates) {
      if ([...next.values()].includes(img)) continue;
      if (snap) { img.destroy(); continue; }
      const f = s.filled.find((p) => !old.filled.includes(p));
      if (f) {
        const [x, y] = this.cellXY(f);
        this.tweens.add({ targets: img, x, y, scale: this.k * 0.6, alpha: 0, duration: 180, onComplete: () => img.destroy() });
      } else img.destroy();
      void c;
    }
    this.crates = next;
  }

  drawAim() {
    this.aim.clear();
    if (this.active !== "rick" || this.mode !== "playing") return;
    const res = this.rules.fire(this.state, 0);
    const [fx, fy] = this.cellXY(this.state.rick);
    if (!res.path.length) {
      const [dx, dy] = DIRS[this.state.rf];
      const x = fx + dx * this.T * 0.55;
      const y = fy + dy * this.T * 0.55;
      this.aim.lineStyle(3, 0xff5050, 0.9).lineBetween(x - 6, y - 6, x + 6, y + 6).lineBetween(x - 6, y + 6, x + 6, y - 6);
      return;
    }
    const [tx, ty] = this.cellXY(res.path[res.path.length - 1]);
    const n = Math.floor(Phaser.Math.Distance.Between(fx, fy, tx, ty) / 12);
    this.aim.fillStyle(0xffffff, 0.45);
    for (let i = 1; i < n; i++) this.aim.fillCircle(fx + ((tx - fx) * i) / n, fy + ((ty - fy) * i) / n, 2);
    if (res.events.includes("portal")) {
      const [lx, ly] = this.cellXY(res.state.portals[0]);
      this.aim.lineStyle(2, 0xffffff, 0.5).strokeCircle(lx, ly, this.T * 0.4);
    }
  }

  update(time, delta) {
    for (const p of this.portals ?? []) if (p.img.visible) p.img.update(delta);
    if (this.chars) {
      const a = this.chars[this.active];
      this.ring.setPosition(a.x, a.y + this.T * 0.36);
      for (const img of [...Object.values(this.chars), ...this.crates.values()]) img.setDepth(10 + img.y / 1000);
    }
  }

  // -- input

  onKey(code, shift = false) {
    if (code === "KeyM") { sfx.toggleMute(); return; }
    if (this.helpBox && code !== "KeyH") this.toggleHelp();
    if (this.mode === "riddle") return this.riddleKey(code);
    if (this.mode === "complete") {
      if (CONFIRM.has(code)) this.next();
      else if (["KeyU", "Backspace", "KeyZ"].includes(code)) { this.hideComplete(); this.undo(); }
      return;
    }
    if (KEY_DIR[code]) {
      if (shift) {
        this.state = this.rules.turn(this.state, this.active, KEY_DIR[code]).state;
        this.syncAll();
      } else this.move(KEY_DIR[code]);
    } else if (code === "Tab" || code === "Space") this.setActive(this.active === "rick" ? "morty" : "rick");
    else if (code === "Digit1") this.setActive("rick");
    else if (code === "Digit2") this.setActive("morty");
    else if (code === "KeyQ" || code === "KeyE") this.fire(code === "KeyQ" ? 0 : 1);
    else if (["KeyU", "Backspace", "KeyZ"].includes(code)) this.undo();
    else if (code === "KeyR") { this.prevState = null; this.startLevel(); }
    else if (code === "KeyH") this.toggleHelp();
    else if (code === "Escape") this.scene.start("title");
    this.refreshHud();
  }

  setActive(who) {
    if (who === this.active) return;
    this.active = who;
    sfx.play("switch");
    const img = this.chars[who];
    this.tweens.add({ targets: img, y: img.y - this.T * 0.15, yoyo: true, duration: 90 });
    this.drawAim();
  }

  move(d) {
    const res = this.rules.move(this.state, this.active, d);
    const ev = res.events;
    if (ev.includes("talk")) {
      this.state = res.state;
      this.syncAll(false, ev);
      if (!this.state.riddle) this.openRiddle();
      return;
    }
    if (ev.includes("moved")) { this.pushHistory(); this.moves++; }
    else if (ev.includes("cant_push")) this.quip("cant_push");
    this.state = res.state;
    this.syncAll(false, ev);
    const sound = ["teleport", "crate_teleport", "pushed", "moved", "cant_push", "blocked"].find((e) => ev.includes(e));
    sfx.play({ crate_teleport: "teleport", pushed: "push", moved: "step", cant_push: "blocked" }[sound] ?? sound);
    if (ev.includes("win")) this.win();
  }


  fire(which) {
    if (this.active !== "rick") return this.quip("morty_gun");
    const res = this.rules.fire(this.state, which);
    const ok = res.events.includes("portal");
    const [fx, fy] = this.cellXY(this.state.rick);
    let [tx, ty] = res.path.length ? this.cellXY(res.path[res.path.length - 1]) : [fx + DIRS[this.state.rf][0] * this.T * 0.6, fy + DIRS[this.state.rf][1] * this.T * 0.6];
    this.beam.clear().setAlpha(1).lineStyle(6, ok ? PORTAL_COLORS[which] : 0xffffff, 0.9).lineBetween(fx, fy, tx, ty).lineStyle(2, 0xffffff, 1).lineBetween(fx, fy, tx, ty);
    this.tweens.add({ targets: this.beam, alpha: 0, duration: 260 });
    sfx.play(ok ? "portal" : "fizzle");
    if (!ok) return this.cameras.main.shake(60, 0.002);
    this.pushHistory();
    this.moves++;
    this.state = res.state;
    this.syncAll(false, res.events);
  }

  pushHistory() {
    this.history.push(structuredClone(this.state));
  }

  undo() {
    if (!this.history.length) return;
    this.state = this.history.pop();
    this.moves = Math.max(0, this.moves - 1);
    this.syncAll(true);
  }

  win() {
    this.mode = "complete";
    sfx.play("win");
    for (const who of ["rick", "morty"]) {
      this.confetti.explode(24, this.chars[who].x, this.chars[who].y);
      this.tweens.add({ targets: this.chars[who], y: this.chars[who].y - this.T * 0.25, yoyo: true, repeat: 2, duration: 160, ease: "Quad.Out" });
    }
    const cleared = store.get("cleared") ?? {};
    const best = Math.min(cleared[this.level.id] ?? Infinity, this.moves);
    cleared[this.level.id] = best;
    store.set("cleared", cleared);
    const tokens = (this.level.solution ?? "").split(" ").filter(Boolean);
    const par = tokens.length - (replay(new Rules(this.level.map), tokens).state.riddle ? 1 : 0);
    const ep = Db.episode(this.level.episode_id);
    const last = this.index === Db.levels.length - 1;
    this.completeTimer = this.time.delayedCall(450, () => {
      if (this.mode !== "complete") return; // undone before the box appeared
      this.completeBox = this.add.container(0, 0).setDepth(200);
      const bg = this.add.rectangle(W / 2, H / 2, 480, 220, 0x07090c, 0.92).setStrokeStyle(3, this.palette.accent);
      this.completeBox.add([
        bg,
        text(this, W / 2, H / 2 - 40, "Cleared", "L", "accent").setOrigin(0.5),
        text(this, W / 2, H / 2 + 25, `${this.moves} moves${this.moves <= par ? "  ★" : ""}`, "M", "fg").setOrigin(0.5),
        text(this, W / 2, H / 2 + 70, "Enter ▶", "S", "muted").setOrigin(0.5),
      ]);
      void ep;
      this.completeBox.setScale(0.8).setAlpha(0);
      this.tweens.add({ targets: this.completeBox, scale: 1, alpha: 1, duration: 220, ease: "Back.Out" });
      bg.setInteractive().on("pointerdown", () => this.next());
    });
  }

  hideComplete() {
    this.completeTimer?.remove();
    this.completeBox?.destroy();
    this.completeBox = null;
    this.mode = "playing";
  }

  next() {
    if (this.index + 1 < Db.levels.length) this.scene.start("play", { index: this.index + 1 });
    else this.scene.start("end");
  }

  // -- riddle dialog

  openRiddle() {
    this.mode = "riddle";
    this.riddlePick = 0;
    this.drawAim();
    const box = this.add.container(0, 0).setDepth(300);
    const bg = this.add.rectangle(W / 2, 470, 920, 300, 0x0b0f13, 0.96).setStrokeStyle(3, 0x97ce4c);
    const portrait = this.add.image(W / 2 - 400, 380, this.npcTex).setScale(0.6);
    box.add([bg, portrait,
      text(this, W / 2 - 340, 360, this.npc.name, "M", "accent"),
      text(this, W / 2 - 420, 430, this.riddle.question, "M", "fg"),
    ]);
    this.optionTexts = this.riddle.options.map((o, i) => {
      const t = text(this, W / 2 - 400, 478 + i * 40, "", "M").setInteractive({ useHandCursor: true });
      t.on("pointerover", () => { this.riddlePick = i; this.refreshRiddle(); });
      t.on("pointerdown", () => this.answer(i));
      box.add(t);
      return t;
    });
    this.riddleBox = box;
    box.setAlpha(0);
    this.tweens.add({ targets: box, alpha: 1, duration: 150 });
    this.refreshRiddle();
  }

  refreshRiddle() {
    this.optionTexts.forEach((t, i) => {
      const sel = i === this.riddlePick;
      t.setText(`${sel ? "▶ " : "   "}${i + 1}. ${this.riddle.options[i]}`).setColor(sel ? TONES.accent : TONES.fg);
    });
  }

  riddleKey(code) {
    const n = this.riddle.options.length;
    if (["Digit1", "Digit2", "Digit3"].includes(code)) {
      this.riddlePick = Math.min(Number(code.slice(-1)) - 1, n - 1);
      this.refreshRiddle();
      this.answer(this.riddlePick);
    } else if (code === "ArrowUp" || code === "KeyW") { this.riddlePick = (this.riddlePick + n - 1) % n; this.refreshRiddle(); }
    else if (code === "ArrowDown" || code === "KeyS") { this.riddlePick = (this.riddlePick + 1) % n; this.refreshRiddle(); }
    else if (CONFIRM.has(code)) this.answer(this.riddlePick);
    else if (code === "Escape") this.closeRiddle();
  }

  answer(i) {
    if (i !== this.riddle.answer) {
      sfx.play("wrong");
      this.quip("wrong");
      this.tweens.add({ targets: this.riddleBox, x: 8, yoyo: true, repeat: 2, duration: 40 });
      return;
    }
    this.pushHistory();
    this.state = this.rules.solveRiddle(this.state);
    sfx.play("right");
    this.closeRiddle();
    this.syncAll();
    this.refreshHud();
  }

  closeRiddle() {
    this.riddleBox?.destroy();
    this.mode = "playing";
    this.drawAim();
  }

  // -- HUD

  buildHud() {
    const ep = Db.episode(this.level.episode_id);
    const loc = Db.location(this.level.location_id);
    void loc;
    text(this, 24, 22, `${ep.episode}  ${ep.name}`, "M", "fg").setDepth(101);
    // who's active: two portraits, the active one lit (click/tap to switch)
    this.portraits = { rick: this.add.image(W - 120, 38, "rick").setScale(0.42), morty: this.add.image(W - 60, 38, "morty").setScale(0.42) };
    for (const [who, img] of Object.entries(this.portraits)) img.setDepth(101).setInteractive().on("pointerdown", () => { this.setActive(who); this.refreshHud(); });
    this.hudInfo = text(this, W - 160, 26, "", "M", "muted").setOrigin(1, 0).setDepth(101);
    this.tip = text(this, W / 2, TOP + 18, "", "M", "accent").setOrigin(0.5).setDepth(101);
    const touch = this.sys.game.device.input.touch;
    if (!touch) text(this, W - 20, H - 24, "H  controls", "S", "muted").setOrigin(1, 0.5).setDepth(101).setAlpha(0.6);
    if (touch) this.buildTouchControls();
  }

  // On phones/tablets: a d-pad and action buttons that feed the same key handler.
  buildTouchControls() {
    const btn = (x, y, label, code, shiftable = false) => {
      const b = this.add.circle(x, y, 34, 0xffffff, 0.12).setStrokeStyle(2, 0xffffff, 0.4).setDepth(400).setInteractive();
      text(this, x, y, label, "M").setOrigin(0.5).setDepth(401);
      b.on("pointerdown", () => { b.setFillStyle(0xffffff, 0.3); this.onKey(code, shiftable && this.aimMode); });
      b.on("pointerup", () => b.setFillStyle(0xffffff, 0.12));
      b.on("pointerout", () => b.setFillStyle(0xffffff, 0.12));
      return b;
    };
    const cx = 120;
    const cy = H - 130;
    btn(cx, cy - 66, "▲", "ArrowUp", true);
    btn(cx, cy + 66, "▼", "ArrowDown", true);
    btn(cx - 66, cy, "◀", "ArrowLeft", true);
    btn(cx + 66, cy, "▶", "ArrowRight", true);
    const aimBtn = btn(W - 330, H - 100, "aim", "", false);
    aimBtn.on("pointerdown", () => { this.aimMode = !this.aimMode; aimBtn.setStrokeStyle(3, this.aimMode ? 0xffd23c : 0xffffff, 0.8); });
    btn(W - 250, H - 100, "⇄", "Tab");
    btn(W - 170, H - 140, "Q", "KeyQ");
    btn(W - 90, H - 140, "E", "KeyE");
    btn(W - 170, H - 60, "↶", "KeyU");
    btn(W - 90, H - 60, "?", "KeyH");
  }

  refreshHud() {
    for (const [who, img] of Object.entries(this.portraits)) img.setAlpha(who === this.active ? 1 : 0.3).setScale(who === this.active ? 0.5 : 0.38);
    this.hudInfo.setText(String(this.moves));
    this.tip.setText(this.level.tutorial && this.mode !== "complete" ? this.tutorialTip() : "");
  }

  // Level 1 teaches one verb at a time: the first goal not met yet is shown.
  tutorialTip() {
    const s = this.state;
    const placed = s.portals.filter(Boolean).length;
    if (JSON.stringify(s.crates) === JSON.stringify(this.rules.start.crates)) return "Tab → Morty · push the crate";
    if (!s.riddle) return "Talk to the alien";
    if (placed === 0) return "Rick · Shift+→ aim · Q fire";
    if (placed === 1) return "E · second portal";
    return "Both onto the green pads";
  }

  toggleHelp() {
    if (this.helpBox) { this.helpBox.destroy(); this.helpBox = null; return; }
    const rows = [["←↑↓→", "move"], ["Shift + ←↑↓→", "aim"], ["Tab", "switch"], ["Q  E", "portals"], ["U", "undo"], ["R", "restart"], ["M", "mute"], ["Esc", "menu"]];
    const box = this.add.container(0, 0).setDepth(350);
    box.add(this.add.rectangle(W / 2, H / 2, 520, 420, 0x07090c, 0.94).setStrokeStyle(2, 0x4b545c));
    rows.forEach(([k, v], i) => {
      box.add(text(this, W / 2 - 30, H / 2 - 160 + i * 34, k, "M", "accent").setOrigin(1, 0));
      box.add(text(this, W / 2 + 10, H / 2 - 160 + i * 34, v, "M", "fg"));
    });
    box.add(text(this, W / 2, H / 2 + 135, this.level.hint, "S", "muted", { align: "center", wordWrap: { width: 460 } }).setOrigin(0.5, 0));
    this.helpBox = box;
  }

  quip(kind) {
    const line = pick(QUIPS[kind]);
    const [who, words] = line.split(": ");
    this.bubble(who.toLowerCase(), words);
  }

  // Speech bubble above a character; one at a time, gone after a few seconds.
  bubble(who, words, secs = 2.2) {
    this.bubbleBox?.destroy();
    const img = this.chars?.[who];
    if (!img) return;
    const t = text(this, 0, 0, words, "S", "fg", { align: "center", wordWrap: { width: 240 } }).setOrigin(0.5);
    const w = t.width + 24;
    const h = t.height + 16;
    const g = this.add.graphics();
    g.fillStyle(0x0b0f13, 0.94).lineStyle(2, 0x8a949c, 0.6);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, 10).strokeRoundedRect(-w / 2, -h / 2, w, h, 10);
    g.fillTriangle(-8, h / 2 - 1, 8, h / 2 - 1, 0, h / 2 + 10);
    const x = Phaser.Math.Clamp(img.x, w / 2 + 10, W - w / 2 - 10);
    const box = this.add.container(x, Math.max(TOP + h / 2 + 4, img.y - this.T * 0.55 - h / 2 - 10), [g, t]).setDepth(450);
    box.setScale(0.6).setAlpha(0);
    this.tweens.add({ targets: box, scale: 1, alpha: 1, duration: 140, ease: "Back.Out" });
    this.tweens.add({ targets: box, alpha: 0, delay: secs * 1000, duration: 250, onComplete: () => box.destroy() });
    this.bubbleBox = box;
  }

}

// ---------------------------------------------------------------- autoplay (demo + verification)

async function runAutoplay(game) {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const scene = () => game.scene.getScenes(true)[0];
  const press = async (code, shift = false, wait = 140) => { scene().onKey(code, shift); await sleep(wait); };
  const arrow = { u: "ArrowUp", d: "ArrowDown", l: "ArrowLeft", r: "ArrowRight" };
  const result = { levels: [], ok: true };
  window.__autoplay = result;
  await sleep(1500);
  await press("Enter", false, 2600);
  for (let i = 0; i < Db.levels.length; i++) {
    const play = scene();
    for (const t of (Db.levels[i].solution ?? "").split(" ").filter(Boolean)) {
      const who = t[0] === "M" ? "morty" : "rick";
      if (play.active !== who) await press("Tab", false, 220);
      if (t[0] === "G" || t[0] === "B") {
        await press(arrow[t[1]], true, 160);
        await press(t[0] === "G" ? "KeyQ" : "KeyE", false, 330);
        continue;
      }
      await press(arrow[t[1]], false, 170);
      if (play.mode === "riddle") {
        await sleep(1100);
        await press("Digit" + (((play.riddle.answer + 1) % play.riddle.options.length) + 1), false, 1000);
        await press("Digit" + (play.riddle.answer + 1), false, 600);
      }
    }
    await sleep(1800);
    const ok = play.mode === "complete";
    result.levels.push({ id: Db.levels[i].id, ok, moves: play.moves });
    result.ok &&= ok;
    console.log(`AUTOPLAY: level ${Db.levels[i].id} ${ok ? "complete" : "NOT complete"} in ${play.moves} moves`);
    if (!ok) break;
    await press("Enter", false, 2600);
  }
  result.done = true;
  console.log("AUTOPLAY: done", JSON.stringify(result));
}

// Exposed for debugging and the keyboard test (tools/keytest.mjs).
window.portalRun = new Phaser.Game({
  type: Phaser.AUTO,
  parent: "game",
  width: W,
  height: H,
  backgroundColor: "#07090c",
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [BootScene, TitleScene, PlayScene, EndScene],
});
