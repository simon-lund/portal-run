// Builds a multiple-choice question about an NPC purely from its API record.
// Distractors come from other API records; a seeded RNG keeps it stable per character.

const KINDS = ["species", "origin", "first_episode", "episode_count"];

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const idFromUrl = (url) => Number(url.split("/").pop());

// Returns { question, options: string[], answer: index into options }.
export function makeRiddle(db, npc, kind) {
  const rand = mulberry32(npc.id * 7919 + KINDS.indexOf(kind));
  let question;
  let correct;
  let pool;
  switch (kind) {
    case "species":
      question = "Quick quiz, organic. What species am I?";
      correct = npc.species;
      pool = db.all("characters").map((c) => c.species);
      break;
    case "origin":
      question = "Prove you know your multiverse. Where am I from?";
      correct = npc.origin.name;
      pool = db.all("locations").map((l) => l.name);
      break;
    case "first_episode": {
      question = "In which adventure did I first show up?";
      const fmt = (e) => `${e.episode} · ${e.name}`;
      correct = fmt(db.episode(idFromUrl(npc.episode[0])));
      pool = db.all("episodes").map(fmt);
      break;
    }
    case "episode_count": {
      question = "How many adventures have I been in so far?";
      const n = npc.episode.length;
      correct = String(n);
      pool = [1, 2, 3, 4, 5, 7].flatMap((d) => [n + d, n - d]).filter((v) => v > 0).map(String);
      break;
    }
    default:
      throw new Error("unknown riddle kind: " + kind);
  }
  pool = [...new Set(pool)].filter((v) => v && v !== correct && v !== "unknown");
  const options = [correct];
  while (options.length < 3 && pool.length) options.push(pool.splice(Math.floor(rand() * pool.length), 1)[0]);
  for (let i = options.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [options[i], options[j]] = [options[j], options[i]];
  }
  return { question, options, answer: options.indexOf(correct) };
}
