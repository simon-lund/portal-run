// Level checks (Node, no browser): for every level in levels/levels.json
//   1. the recorded solution replays to a win
//   2. BFS finds a solution (and its optimal length)
//   3. unsolvable with portals disabled   -> Rick's gun is needed
//   4. unsolvable with pushing disabled   -> Morty is needed
//   5. every API id the level references exists in data/*.json
// Step 2 is exhaustive and can take minutes, so it only runs with --optimal; without it a
// level must carry a recorded solution (step 1 then proves solvability).
// Usage: node tools/check_levels.mjs [--optimal] [level_id]
import { readFileSync } from "node:fs";
import { Rules } from "../src/rules.js";
import { solve, replay } from "../src/solver.js";

const root = new URL("..", import.meta.url);
const load = (p) => JSON.parse(readFileSync(new URL(p, root), "utf8"));
const levels = load("levels/levels.json");
const ids = (kind) => new Set(load(`data/${kind}.json`).map((r) => r.id));
const [episodes, characters, locations] = [ids("episodes"), ids("characters"), ids("locations")];
const args = process.argv.slice(2);
const optimal = args.includes("--optimal");
const only = args.find((a) => !a.startsWith("--"));
let failed = 0;

const expect = (ok, what, detail) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what} — ${detail}`);
  if (!ok) failed++;
};

for (const lv of levels) {
  if (only && lv.id !== only) continue;
  const t0 = Date.now();
  expect(episodes.has(lv.episode_id) && locations.has(lv.location_id) && characters.has(lv.npc_id),
    `${lv.id}: API ids resolve`, `episode ${lv.episode_id}, location ${lv.location_id}, npc ${lv.npc_id}`);
  if (lv.solution) {
    const rp = replay(new Rules(lv.map), lv.solution.split(" ").filter(Boolean));
    expect(rp.ok, `${lv.id}: recorded solution wins`, `stopped at token ${rp.at}`);
  }
  expect(optimal || !!lv.solution, `${lv.id}: has a recorded solution`, lv.solution ? `${lv.solution.split(" ").length} tokens` : "missing");
  if (optimal) {
  const full = solve(new Rules(lv.map));
  expect(full.solved, `${lv.id}: solvable`, `optimal ${full.moves.length} actions, ${full.explored} states${full.capped ? " (CAPPED)" : ""}: ${full.moves.join(" ")}`);
  }
  const np = new Rules(lv.map); np.allowPortals = false;
  const a = solve(np);
  expect(!a.solved && !a.capped, `${lv.id}: needs portals`, `${a.explored} states${a.capped ? " (CAPPED)" : ""}`);
  const nb = new Rules(lv.map); nb.allowPush = false;
  const b = solve(nb);
  expect(!b.solved && !b.capped, `${lv.id}: needs pushing`, `${b.explored} states${b.capped ? " (CAPPED)" : ""}`);
  console.log(`  (${lv.id}: ${Date.now() - t0} ms)`);
}
console.log(`RESULT: ${failed ? "FAIL" : "PASS"} (${failed} failures)`);
process.exit(failed ? 1 : 0);
