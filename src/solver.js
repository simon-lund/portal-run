// Search over Rules. Used by the level checks (solvability + ablation proofs).
// Action tokens: "R<d>"/"M<d>" move Rick/Morty; "G<d>"/"B<d>" Rick turns to d and fires
// green/blue; d in u d l r. Moving into the NPC counts as answering its riddle.
import { DIRS } from "./rules.js";

export function actions(rules) {
  const out = [];
  for (const d of Object.keys(DIRS)) {
    out.push("R" + d, "M" + d);
    if (rules.allowPortals) out.push("G" + d, "B" + d);
  }
  return out;
}

// Applies one token; returns the new state, or null if nothing changed.
export function apply(rules, s, token) {
  const kind = token[0];
  const d = token[1];
  if (kind === "R" || kind === "M") {
    const res = rules.move(s, kind === "R" ? "rick" : "morty", d);
    if (res.events.includes("talk")) return s.riddle ? null : rules.solveRiddle(res.state);
    return res.events.includes("moved") ? res.state : null;
  }
  const turned = rules.turn(s, "rick", d).state;
  const res = rules.fire(turned, kind === "G" ? 0 : 1);
  return res.events.includes("portal") ? res.state : null;
}

// Exhaustive BFS: shortest solution, or a proof there is none (unless capped).
export function solve(rules, maxNodes = 2_000_000) {
  const start = rules.initialState();
  const seen = new Set([rules.key(start)]);
  let frontier = [[start, []]];
  const acts = actions(rules);
  while (frontier.length) {
    const next = [];
    for (const [s, path] of frontier) {
      for (const a of acts) {
        const ns = apply(rules, s, a);
        if (!ns) continue;
        const k = rules.key(ns);
        if (seen.has(k)) continue;
        seen.add(k);
        const np = [...path, a];
        if (rules.isWon(ns)) return { solved: true, moves: np, explored: seen.size, capped: false };
        next.push([ns, np]);
      }
      if (seen.size > maxNodes) return { solved: false, moves: [], explored: seen.size, capped: true };
    }
    frontier = next;
  }
  return { solved: false, moves: [], explored: seen.size, capped: false };
}

// Replays tokens from the start: { ok, state, at } where `at` is the first no-op token.
export function replay(rules, tokens) {
  let s = rules.initialState();
  for (let i = 0; i < tokens.length; i++) {
    const ns = apply(rules, s, tokens[i]);
    if (!ns) return { ok: false, state: s, at: i };
    s = ns;
  }
  return { ok: rules.isWon(s), state: s, at: tokens.length };
}
