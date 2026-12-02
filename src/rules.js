// Pure grid rules for Portal Run: a parsed level plus state-in/state-out transitions.
// No rendering, no Phaser: the game, the solver and the Node level checks share this file.
// Rules are specified in docs/concept.md.
//
// Cells are [x, y] pairs encoded as strings "x,y" for set/map lookups.
// State: { rick, morty: "x,y"; rf, mf: facing dir key; crates: ["x,y"]; portals: [green|null, blue|null];
//          filled: ["x,y"]; riddle: bool }

export const DIRS = { u: [0, -1], d: [0, 1], l: [-1, 0], r: [1, 0] };
const FLOORLIKE = new Set([".", "_", "X"]);

export const cell = (x, y) => `${x},${y}`;
export const xy = (c) => c.split(",").map(Number);
export const step = (c, d) => {
  const [x, y] = xy(c);
  return cell(x + DIRS[d][0], y + DIRS[d][1]);
};

export class Rules {
  constructor(map) {
    this.height = map.length;
    this.width = Math.max(...map.map((r) => r.length));
    this.tiles = new Map();
    this.plates = [];
    this.npc = null;
    this.allowPortals = true; // ablation switches, used by the level checks
    this.allowPush = true;
    const start = { crates: [], portals: [null, null], filled: [], riddle: false, rf: "d", mf: "d" };
    map.forEach((row, y) => {
      [...row].forEach((ch, x) => {
        const c = cell(x, y);
        if (ch === "R") { start.rick = c; ch = "."; }
        else if (ch === "M") { start.morty = c; ch = "."; }
        else if (ch === "B") { start.crates.push(c); ch = "."; }
        else if (ch === "N") { this.npc = c; ch = "."; }
        else if (ch === " ") ch = "#";
        this.tiles.set(c, ch);
        if (ch === "_") this.plates.push(c);
      });
    });
    if (!start.rick || !start.morty) throw new Error("level needs R and M");
    this.start = start;
  }

  initialState() {
    return structuredClone(this.start);
  }

  tile(c) {
    return this.tiles.get(c) ?? "#";
  }

  // What stands on a cell: "rick" | "morty" | "npc" | "crate" | "".
  occupant(s, c) {
    if (s.rick === c) return "rick";
    if (s.morty === c) return "morty";
    if (c === this.npc) return "npc";
    if (s.crates.includes(c)) return "crate";
    return "";
  }

  platesHeld(s) {
    return this.plates.every((p) => this.occupant(s, p) !== "");
  }

  doorOpen(s, c) {
    return this.platesHeld(s) || this.occupant(s, c) !== "";
  }

  // Whether a cell can be stood on, ignoring who stands there.
  walkable(s, c) {
    const t = this.tile(c);
    if (FLOORLIKE.has(t)) return true;
    if (t === "D") return this.doorOpen(s, c);
    if (t === "?") return s.riddle;
    if (t === "~") return s.filled.includes(c);
    return false;
  }

  isPit(s, c) {
    return this.tile(c) === "~" && !s.filled.includes(c);
  }

  isWon(s) {
    return this.tile(s.rick) === "X" && this.tile(s.morty) === "X";
  }

  // Turn in place (how the player aims Rick without moving).
  turn(s, who, d) {
    const ns = structuredClone(s);
    ns[who === "rick" ? "rf" : "mf"] = d;
    return { state: ns, events: ["turn"] };
  }

  // Try to move a character one cell.
  // Events: moved, blocked, cant_push, pushed, fill, teleport, crate_teleport, talk, win.
  move(s, who, d) {
    const ns = structuredClone(s);
    ns[who === "rick" ? "rf" : "mf"] = d;
    const events = [];
    const target = step(ns[who], d);
    const occ = this.occupant(ns, target);
    if (occ === "npc") return { state: ns, events: ["talk"] };
    if (!this.walkable(ns, target) || occ === "rick" || occ === "morty") return { state: ns, events: ["blocked"] };
    if (occ === "crate") {
      if (who !== "morty" || !this.allowPush) return { state: ns, events: ["cant_push"] };
      const beyond = step(target, d);
      if (this.isPit(ns, beyond) && this.occupant(ns, beyond) === "") {
        ns.crates = ns.crates.filter((c) => c !== target);
        ns.filled.push(beyond);
        events.push("pushed", "fill");
      } else if (this.walkable(ns, beyond) && this.occupant(ns, beyond) === "") {
        ns.crates = ns.crates.filter((c) => c !== target);
        const landed = this.throughPortal(ns, beyond);
        ns.crates.push(landed);
        events.push("pushed");
        if (landed !== beyond) events.push("crate_teleport");
      } else {
        return { state: ns, events: ["blocked"] };
      }
    }
    const dest = this.throughPortal(ns, target);
    ns[who] = dest;
    events.push("moved");
    if (dest !== target) events.push("teleport");
    if (this.isWon(ns)) events.push("win");
    return { state: ns, events };
  }

  // Rick fires portal `which` (0 green, 1 blue) along his facing.
  // Returns { state, events: ["portal"] | ["fizzle"], path: cells the shot crossed }.
  fire(s, which) {
    const ns = structuredClone(s);
    const path = [];
    if (!this.allowPortals) return { state: ns, events: ["fizzle"], path };
    let c = step(ns.rick, ns.rf);
    let last = null;
    while (this.tiles.has(c)) {
      const t = this.tile(c);
      if (t === "#" || this.occupant(ns, c) !== "") break;
      if ((t === "D" || t === "?") && !this.walkable(ns, c)) break;
      path.push(c);
      if (!this.isPit(ns, c)) last = c;
      c = step(c, ns.rf);
    }
    if (last === null || last === ns.portals[1 - which]) return { state: ns, events: ["fizzle"], path };
    ns.portals[which] = last;
    return { state: ns, events: ["portal"], path };
  }

  solveRiddle(s) {
    return { ...structuredClone(s), riddle: true };
  }

  // Stable hash of the puzzle-relevant state (facing excluded: firing picks its own direction).
  key(s) {
    return [s.rick, s.morty, [...s.crates].sort().join(";"), s.portals.join(";"), [...s.filled].sort().join(";"), s.riddle].join("|");
  }

  // Something entering a portal cell pops out of the other one if that cell is free.
  throughPortal(s, c) {
    const [a, b] = s.portals;
    if (!a || !b) return c;
    const other = c === a ? b : c === b ? a : null;
    if (!other || this.occupant(s, other) !== "" || !this.walkable(s, other)) return c;
    return other;
  }
}
