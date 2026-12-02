# Rick and Morty: reference for the Portal Run puzzle prototype

Compact designer reference. Provenance tags: **[API]** = computed from the crawled JSON in `data/`; **[WEB]** = web search, Dec 2026; **[GK]** = general knowledge, unverified here.

Data snapshot: `data/episodes.json` (51), `data/characters.json` (826), `data/locations.json` (126). Every cross-reference (episode->character, character->origin/location, location->residents) was checked and resolves. Ids are contiguous: episodes 1-51, characters 1-826, locations 1-126.

## 1. The API

- Base URL **[GK]**: `https://rickandmortyapi.com/api`. Docs: `https://rickandmortyapi.com/documentation`. REST + GraphQL, read-only (GET), JSON, no auth, free.
- Endpoints **[GK]**: `/character`, `/location`, `/episode`; each supports list, single id (`/character/2`), and multiple ids (`/character/1,2,3` or `/character/[1,2,3]`). Plus `/character/avatar/<id>.jpeg` images.
- **GraphQL [GK]**: `https://rickandmortyapi.com/graphql` (queries `characters`, `character`, `locations`, `episodes`, `charactersByIds`, ...). Lets you fetch nested data (a character's episodes with names) in one request; the useful way to avoid many REST calls and 429s.
- **Pagination [GK, matches crawl]**: list responses are `{"info": {"count","pages","next","prev"}, "results": [...]}`, 20 results/page, `?page=N`. Expected pages from our counts [API]: characters 826 -> 42 pages, locations 126 -> 7, episodes 51 -> 3.
- Rate limit: **observed [user report]** HTTP 429 when crawling fast. Docs figure (about 10,000 requests/day/IP) is **[GK], unverified**: the web search could not confirm any official number. Rule: ship the JSON as static data (already crawled), never call the API at game runtime; if you must re-crawl, sleep between pages and honour `Retry-After`.
- **Filters [GK; web search confirms name/status/species/type/gender for characters]**:
  - characters: `?name=rick&status=alive|dead|unknown&species=human&type=&gender=female|male|genderless|unknown`
  - locations: `?name=&type=&dimension=`
  - episodes: `?name=&episode=S01E01` (also partial like `S01`)
  - Filters combine with `&`; name matching is substring, case-insensitive; no match returns HTTP 404 with `{"error":"There is nothing here"}` **[GK]**.
- Coverage gap **[API]**: S01E01 (2013-12-02) through S05E10 (2021-09-05) only. Nothing from S06 onward, and no spin-offs, exists in the API.

### Fields per resource [API, verified against JSON keys]

| Resource | Fields |
|---|---|
| episode | `id, name, air_date` (text like "December 2, 2013", not ISO), `episode` (code `S01E01`), `characters` (URL list), `url, created` |
| character | `id, name, status` (Alive/Dead/unknown), `species, type` (often empty), `gender` (Male/Female/Genderless/unknown), `origin{name,url}`, `location{name,url}`, `image`, `episode` (URL list), `url, created` |
| location | `id, name, type, dimension, residents` (URL list), `url, created` |

Gotchas [API]:
- Episodes have **no location field**. Link episode -> place through its characters' `origin`/`location`.
- `origin.url`/`location.url` are **empty strings** when the name is "unknown": 300 of 826 characters have no origin url.
- Names are **not unique** (e.g. "Beth Smith" is ids 4, 38, 39; "Jerry Smith" is ids 5 and 175). Always key puzzles on id.
- `species` "unknown" is a value (13 chars); `dimension` may be "unknown", "Unknown dimension" or empty ("") (2 locations).
- 32 of 126 locations have zero residents.
- Data inconsistency: episode 10 lists character 663 (Reggie) but his own `episode` list omits it (the only one of the cross-reference mismatches); trust the episode's cast list.
- `air_date` is human text; parse it. S05E09 and S05E10 share "September 5, 2021" (finale aired as a double drop).

## 2. Show overview

- Premise **[GK]**: Created by Justin Roiland and Dan Harmon, Adult Swim. Alcoholic super-scientist Rick Sanchez moves in with his daughter Beth's family and drags grandson Morty on dimension-hopping adventures via portal gun. Multiverse means infinite variants of everyone (Citadel of Ricks, Evil Morty, "Replacement Dimension" Earth).
- Tone **[GK]**: nihilistic sci-fi comedy, parody, meta humour, sudden sentiment; heavy on running gags, serialised arcs (Rick Prime, Evil Morty, Council of Ricks) mixed with standalone concept episodes. Mature content.
- Main family [API ids; all Alive; episode counts from data]:

| Character | id | Role | API eps |
|---|---|---|---|
| Rick Sanchez | 1 | Rick Sanchez, Earth (C-137) | 51 |
| Morty Smith | 2 | Morty Smith, his grandson | 51 |
| Summer Smith | 3 | Summer Smith, older sister | 42 |
| Beth Smith | 4 | Beth Smith, mother, vet surgeon | 42 |
| Jerry Smith | 5 | Jerry Smith, father | 39 |

Variant caveat [API]: ids 38, 175, 338 etc. are other-dimension Beth/Jerry/Summer; use 1-5 for the "core" family.

Key recurring characters [API id / eps / species]:

| Character | id | eps | species | status | origin |
|---|---|---|---|---|---|
| Birdperson | 47 | 7 | Alien | Alive | Bird World |
| Mr. Poopybutthole | 244 | 7 | Poopybutthole | Alive | unknown |
| Mr. Meeseeks | 242 | 5 | Humanoid | unknown | Mr. Meeseeks Box |
| Squanchy | 331 | 3 | Alien | unknown | Planet Squanch |
| Evil Morty | 118 | 3 | Human | Alive | unknown |
| Rick Prime | 285 | 2 | Human | Dead | unknown |
| Tammy Guetermann | 344 | 5 | Human | Dead | Earth (Replacement Dimension) |
| Snuffles (Snowball) | 329 | 8 | Animal | Alive | Earth (C-137) |
| Abradolf Lincler | 7 | 2 | Human | unknown | Earth (Replacement Dimension) |
| Gazorpazorpfield | 136 | 2 | Alien | Alive | Gazorpazorp |
| Jessica | 180 | 12 | Human | Alive | Earth (Replacement Dimension) |
| Mr. Goldenfold | 240 | 10 | Human | Alive | Earth (Replacement Dimension) |
| Krombopulos Michael | 196 | 1 | Alien | Dead | unknown |
| Unity | 372 | 1 | Alien | Alive | unknown |
| Phoenixperson | 592 | 3 | Alien | Dead | Bird World |
| Arcade Alien | 23 | 5 | Alien | unknown | unknown |

Notes: Birdperson (47) is Rick's friend (later Phoenixperson 592 [GK]); Evil Morty 118 is the recurring villain (636 is a one-off variant in S04E06); Rick Prime 285 is the "true" antagonist from the Season 5 finale [GK]; Mr. Poopybutthole 244 and Snuffles/Snowball 329 are household recurring faces. Mr. Meeseeks 242.

## 3. Episodes

### S01-S05 from the API [API]

| id | code | title | air date | #chars |
|---|---|---|---|---|
| 1 | S01E01 | Pilot | December 2, 2013 | 19 |
| 2 | S01E02 | Lawnmower Dog | December 9, 2013 | 19 |
| 3 | S01E03 | Anatomy Park | December 16, 2013 | 24 |
| 4 | S01E04 | M. Night Shaym-Aliens! | January 13, 2014 | 13 |
| 5 | S01E05 | Meeseeks and Destroy | January 20, 2014 | 20 |
| 6 | S01E06 | Rick Potion #9 | January 27, 2014 | 24 |
| 7 | S01E07 | Raising Gazorpazorp | March 10, 2014 | 14 |
| 8 | S01E08 | Rixty Minutes | March 17, 2014 | 57 |
| 9 | S01E09 | Something Ricked This Way Comes | March 24, 2014 | 17 |
| 10 | S01E10 | Close Rick-counters of the Rick Kind | April 7, 2014 | 60 |
| 11 | S01E11 | Ricksy Business | April 14, 2014 | 30 |
| 12 | S02E01 | A Rickle in Time | July 26, 2015 | 13 |
| 13 | S02E02 | Mortynight Run | August 2, 2015 | 36 |
| 14 | S02E03 | Auto Erotic Assimilation | August 9, 2015 | 14 |
| 15 | S02E04 | Total Rickall | August 16, 2015 | 24 |
| 16 | S02E05 | Get Schwifty | August 23, 2015 | 31 |
| 17 | S02E06 | The Ricks Must Be Crazy | August 30, 2015 | 19 |
| 18 | S02E07 | Big Trouble in Little Sanchez | September 13, 2015 | 26 |
| 19 | S02E08 | Interdimensional Cable 2: Tempting Fate | September 20, 2015 | 40 |
| 20 | S02E09 | Look Who's Purging Now | September 27, 2015 | 10 |
| 21 | S02E10 | The Wedding Squanchers | October 4, 2015 | 29 |
| 22 | S03E01 | The Rickshank Rickdemption | April 1, 2017 | 44 |
| 23 | S03E02 | Rickmancing the Stone | July 30, 2017 | 18 |
| 24 | S03E03 | Pickle Rick | August 6, 2017 | 15 |
| 25 | S03E04 | Vindicators 3: The Return of Worldender | August 13, 2017 | 30 |
| 26 | S03E05 | The Whirly Dirly Conspiracy | August 20, 2017 | 21 |
| 27 | S03E06 | Rest and Ricklaxation | August 27, 2017 | 19 |
| 28 | S03E07 | The Ricklantis Mixup | September 10, 2017 | 65 |
| 29 | S03E08 | Morty's Mind Blowers | September 17, 2017 | 20 |
| 30 | S03E09 | The ABC's of Beth | September 24, 2017 | 18 |
| 31 | S03E10 | The Rickchurian Mortydate | October 1, 2017 | 14 |
| 32 | S04E01 | Edge of Tomorty: Rick, Die, Rickpeat | November 10, 2019 | 38 |
| 33 | S04E02 | The Old Man and the Seat | November 17, 2019 | 24 |
| 34 | S04E03 | One Crew Over the Crewcoo's Morty | November 24, 2019 | 23 |
| 35 | S04E04 | Claw and Hoarder: Special Ricktim's Morty | December 8, 2019 | 14 |
| 36 | S04E05 | Rattlestar Ricklactica | December 15, 2019 | 29 |
| 37 | S04E06 | Never Ricking Morty | May 3, 2020 | 49 |
| 38 | S04E07 | Promortyus | May 10, 2020 | 14 |
| 39 | S04E08 | The Vat of Acid Episode | May 17, 2020 | 21 |
| 40 | S04E09 | Childrick of Mort | May 24, 2020 | 10 |
| 41 | S04E10 | Star Mort: Rickturn of the Jerri | May 31, 2020 | 13 |
| 42 | S05E01 | Mort Dinner Rick Andre | June 20, 2021 | 21 |
| 43 | S05E02 | Mortyplicity | June 27, 2021 | 37 |
| 44 | S05E03 | A Rickconvenient Mort | July 4, 2021 | 17 |
| 45 | S05E04 | Rickdependence Spray | July 11, 2021 | 23 |
| 46 | S05E05 | Amortycan Grickfitti | July 18, 2021 | 18 |
| 47 | S05E06 | Rick & Morty's Thanksploitation Spectacular | July 25, 2021 | 23 |
| 48 | S05E07 | Gotron Jerrysis Rickvangelion | August 1, 2021 | 21 |
| 49 | S05E08 | Rickternal Friendshine of the Spotless Mort | August 8, 2021 | 16 |
| 50 | S05E09 | Forgetting Sarick Mortshall | September 5, 2021 | 10 |
| 51 | S05E10 | Rickmurai Jack | September 5, 2021 | 42 |

Biggest casts [API]: S03E07 Ricklantis Mixup 65, S01E10 Close Rick-counters 60, S01E08 Rixty Minutes 57. Smallest: S02E09, S04E09, S05E09 (10 each). Average 24.8 characters per episode. Season episode counts: S01 11, S02 10, S03 10, S04 10, S05 10.

### Later seasons [WEB unless tagged]

Not in the API; titles/dates are from web search results, which disagreed in places; verify before shipping any text.

| Season | Years / dates | Eps | Notable |
|---|---|---|---|
| S06 | Sep 4 - Dec 11, 2022 (6-week hiatus after Oct 9) | 10 | Solaricks (premiere); Rick: A Mort Well Lived (Die Hard homage); Bethic Twinstinct; Ricktional Mortpoon's Rickmas Mortcation (finale); Final DeSmithation (also seen as "Final Destination"); Juricksic Mort (dinosaur/Jurassic); Full Meta Jackrick (previously-on loop); Night Family; A Rick in King Mortur's Mort (medieval); Analyze Piss |
| S07 | Oct 15 - late Nov/Dec 2023 | 10 | How Poopy Got His Poop Back (Oct 15), The Jerrick Trap, Air Force Wong, That's Amorte, Unmortricken (Rick Prime showdown), Rickfending Your Mort (standalone), Wet Kuat Amortican Summer. Eps 8-10 not retrieved. New voice actors for Rick and Morty (replacing Roiland) [GK] |
| S08 | May 25 - Jul 27, 2025 (Adult Swim; streaming from Sep 1) | 10 | Summer of All Fears, Valkyrick, The Rick The Mort & The Ugly, Ricker Than Fiction, Nomortland, Morty Daddy, Hot Rick (eps 4-6 not retrieved) |
| S09 | Scheduled premiere May 24, 2026 | 10 | Trailer/first look released; marketed "no AI slop". Episode list not retrieved |
| Spin-off | Rick and Morty: The Anime | | Dir. Takashi Sano; Adult Swim dub premiered Aug 15, 2024; described as the second spin-off after the "Vindicators 3" webseries |
| Spin-off | A President Curtis (Keith David) spin-off | | Mentioned in one result; details unconfirmed |

Current status as of Dec 2, 2026 **[WEB, partial]**: The show is active. Season 9 was set to premiere May 24, 2026 with 10 episodes; one source says Adult Swim has renewed it through Season 12 (single-source, treat as unconfirmed). The search did not return a post-premiere article confirming how S09 aired or finished; assume it has aired (10 weekly episodes would end about late July 2026) but verify.

## 4. Stats from the data [API]

### Top 20 characters by episode count (ties by id)

| # | id | name | eps | species | status |
|---|---|---|---|---|---|
| 1 | 1 | Rick Sanchez | 51 | Human | Alive |
| 2 | 2 | Morty Smith | 51 | Human | Alive |
| 3 | 3 | Summer Smith | 42 | Human | Alive |
| 4 | 4 | Beth Smith | 42 | Human | Alive |
| 5 | 5 | Jerry Smith | 39 | Human | Alive |
| 6 | 180 | Jessica | 12 | Human | Alive |
| 7 | 240 | Mr. Goldenfold | 10 | Human | Alive |
| 8 | 38 | Beth Smith | 8 | Human | Alive |
| 9 | 181 | Jessica's Friend | 8 | Human | Alive |
| 10 | 329 | Snuffles (Snowball) | 8 | Animal | Alive |
| 11 | 47 | Birdperson | 7 | Alien | Alive |
| 12 | 175 | Jerry Smith | 7 | Human | Alive |
| 13 | 244 | Mr. Poopybutthole | 7 | Poopybutthole | Alive |
| 14 | 338 | Summer Smith | 7 | Human | Alive |
| 15 | 251 | Nancy | 6 | Human | Alive |
| 16 | 272 | Principal Vagina | 6 | Human | Alive |
| 17 | 23 | Arcade Alien | 5 | Alien | unknown |
| 18 | 242 | Mr. Meeseeks | 5 | Humanoid | unknown |
| 19 | 344 | Tammy Guetermann | 5 | Human | Dead |
| 20 | 347 | President Curtis | 5 | Human | Alive |

Heavy skew: 5 core family members dominate (39-51 eps); the 6th has 12. Most of the 826 are one-episode characters (see trivia caution).

Characters appearing in exactly one episode: 727 of 826 (88%).

### Species (826)

| species | count | % |
|---|---|---|
| Human | 366 | 44.3% |
| Alien | 205 | 24.8% |
| Humanoid | 68 | 8.2% |
| Animal | 55 | 6.7% |
| Robot | 51 | 6.2% |
| Mythological Creature | 46 | 5.6% |
| unknown | 13 | 1.6% |
| Poopybutthole | 8 | 1.0% |
| Cronenberg | 8 | 1.0% |
| Disease | 6 | 0.7% |

### Status

| status | count | % |
|---|---|---|
| Alive | 439 | 53.1% |
| Dead | 287 | 34.7% |
| unknown | 100 | 12.1% |

Gender: Male 610, Female 148, unknown 49, Genderless 19.
Common `type` values (401 empty): Soulless Puppet 46, Decoy 26, Parasite 19, Snake 14, Narnian 12, Clone 9, Demon 8, Glorzo 8.

### Top locations by residents (location with most `residents`)

| id | name | type | dimension | residents |
|---|---|---|---|---|
| 20 | Earth (Replacement Dimension) | Planet | Replacement Dimension | 230 |
| 3 | Citadel of Ricks | Space station | unknown | 101 |
| 6 | Interdimensional Cable | TV | unknown | 62 |
| 1 | Earth (C-137) | Planet | Dimension C-137 | 27 |
| 96 | Story Train | Diegesis | Replacement Dimension | 27 |
| 78 | Snake Planet | Planet | Replacement Dimension | 15 |
| 5 | Anatomy Park | Microverse | Dimension C-137 | 11 |
| 13 | Nuptia 4 | Planet | unknown | 11 |
| 35 | Planet Squanch | Planet | Replacement Dimension | 11 |
| 110 | Narnia Dimension | Dimension | Fantasy Dimension | 11 |
| 126 | Rick's Memories | Memory | (empty) | 11 |
| 8 | Post-Apocalyptic Earth | Planet | Post-Apocalyptic Dimension | 10 |

### Location types (126)

Planet 62, Space station 7, Dimension 4, Microverse 3, Diegesis 3, Dream 2, unknown 2, Spacecraft 2, Mount 2, Liquid 2, Consciousness 2, Cluster 1, TV 1, Resort 1, Fantasy town 1, Menagerie 1, Game 1, Customs 1, Daycare 1, Dwarf planet (Celestial Dwarf) 1, Miniverse 1, Teenyverse 1, Box 1, Artificially generated world 1, Machine 1, Arcade 1, Spa 1, Quadrant 1, Quasar 1, Convention 1, Woods 1, Non-Diegetic Alternative Reality 1, Nightmare 1, Asteroid 1, Acid Plant 1, Reality 1, Death Star 1, Base 1, Elemental Rings 1, Human 1, Space 1, Hell 1, Police Department 1,  1, Country 1, Memory 1.

Dimensions: Replacement Dimension 57, unknown 29, Dimension C-137 5, Fantasy Dimension 3, Unknown dimension 2, (empty) 2.
Most common character origins: unknown 300, Earth (Replacement Dimension) 155, Earth (C-137) 33, Story Train 29, Interdimensional Cable 16, Snake Planet 14.

## 5. Game-ready catalogue [API ids, verified]

Each episode id, a matching location id, and characters were checked to resolve in the JSON and the characters were confirmed to be in that episode's cast. The location is the one named by the episode characters' origin/location (it is an inference, not an API field). Hooks come from the episode premise [GK].

| ep id | code | title | loc id | location (type, dimension) | characters (id) | puzzle hook |
|---|---|---|---|---|---|---|
| 3 | S01E03 | Anatomy Park | 5 | Anatomy Park (Microverse, Dimension C-137) | Alexander (12), Dr. Xenon Bloom (108), Tuberculosis (96), E. Coli (101), Eric McMan (112) | Microverse inside a homeless man: navigate a theme park built in a body, quarantine/escape diseases as hazards. |
| 4 | S01E04 | M. Night Shaym-Aliens! | 46 | Zigerion's Base (Space station, Dimension C-137) | Prince Nebulon (270), Cynthia (87), Kevin (191), Stu (337), Mr. Marklovitz (241) | Reality may be a simulation: spot the glitches in a fake "home" and expose aliens harvesting a secret. |
| 5 | S01E05 | Meeseeks and Destroy | 48 | Fantasy World (Planet, Fantasy Dimension) | Mr. Meeseeks (242), Tammy Guetermann (343), Principal Vagina (271), King Jellybean (193), Giant Judge (400) | Summon a helper who exists to fulfil ONE task; badly specified tasks spiral. Fantasy World (48) is the quest area; Earth (C-137) is loc 1. |
| 8 | S01E08 | Rixty Minutes | 6 | Interdimensional Cable (TV, unknown) | David Letterman (91), Bobby Moynihan (54), Garmanarnar (134), Glenn (145), Beth Sanchez (37) | Interdimensional cable surfing: flip channels, each a mini-room with a rule; find the real clue among alternate-life glimpses. |
| 10 | S01E10 | Close Rick-counters of the Rick Kind | 3 | Citadel of Ricks (Space station, unknown) | Alien Morty (14), Antenna Rick (19), Cowboy Morty (77), Blue Shirt Morty (53), Crab Spider (79) | Citadel of Ricks full of Ricks/Mortys: tell the impostor from near-identical variants by attributes. |
| 15 | S02E04 | Total Rickall | 20 | Earth (Replacement Dimension) (Planet, Replacement Dimension) | Amish Cyborg (16), Sleepy Gary (324), Ghost in a Jar (141), Hamurai (154), Uncle Steve (391) | Parasite plants false memories: deduce which characters are fake vs real family (all 16 one-episode cast members are Dead in the data). |
| 28 | S03E07 | The Ricklantis Mixup | 3 | Citadel of Ricks (Space station, unknown) | Adjudicator Rick (8), Big Morty (43), Cool Rick (72), Campaign Manager Morty (61), Cop Morty (73) | Citadel society cross-section: many job-Mortys/Ricks, an election; route through districts, each NPC with a role. |
| 34 | S04E03 | One Crew Over the Crewcoo's Morty | 88 | Heist-Con (Convention, Replacement Dimension) | Angie Flint (546), The Shapeshiftress (553), Heistotron (554), Randotron (555), Miles Knightly (544) | Heist-Con convention: assemble a crew, solve a heist where a crew member is a traitor. |
| 38 | S04E07 | Promortyus | 101 | Glorzo Asteroid (Asteroid, Replacement Dimension) | Angry Glorzo (640), Bruce (641), Old Glorzo (644), Shane (645), Troy (647) | Glorzo asteroid face-hugger-style alien: parasite/escape-the-ship horror with a twist on who is the real monster. |
| 51 | S05E10 | Rickmurai Jack | 126 | Rick's Memories (Memory, n/a) | Evil Morty (118), Rick Prime (285), Beth Sanchez (807), Metaphor for Capitalism (806), 26 Years Old Morty (802) | Walk through Rick's Memories (loc 126): a memory-lane puzzle, unlock Citadel history; features Evil Morty (118) and Rick Prime (285). |

Design notes:
- Hub-and-spoke: Citadel of Ricks (3) hosts 101 residents and two of the picks, so it can be the hub world; Earth (Replacement Dimension) 20 is the 230-resident home map.
- Pickle Rick (S03E03, ep 24, char 265) and Get Schwifty (ep 16, location 43 Alphabetrium) are good additional worlds if 10 is too few.
- Heist-Con (88), Glorzo Asteroid (101) are single-episode places with small casts: cheap to build.
- Total Rickall (15): its 16 single-episode characters are all `Dead` (8 of 24 cast members are Alive), a ready-made "which of these is a parasite" signal.

## 6. Trivia generators (answerable from API fields only)

Rules: key every question on the **character/location id** and render the name; skip names that appear more than once unless the question is about the specific id. Answer sets use the actual field values. Distractors should be drawn from the same field's value set (species list, dimension list, etc.).

| # | template | example question | answer |
|---|---|---|---|
| 1 | What species is `{character.name}`? (`species`) | What species is Birdperson (47)? | Alien |
| 2 | Where does `{c.name}` come from? (`origin.name`) | Where does Rick Sanchez (1) come from? | Earth (C-137) |
| 3 | Is `{c.name}` alive, dead or unknown? (`status`) | What is the fate of Tammy Guetermann (344)? | Dead |
| 4 | In which episode did `{c.name}` first appear? (`min(episode)` -> episode name) | First appearance of Pickle Rick (265)? | S03E03 Pickle Rick |
| 5 | How many episodes does `{c.name}` appear in? (`len(episode)`) | In how many episodes (S01-S05) does Summer Smith (3) appear? | 42 |
| 6 | Which dimension is `{location.name}` in? (`dimension`) | Dimension of Anatomy Park (5)? | Dimension C-137 |
| 7 | Which place has the most residents? (`max len(residents)`) | Most-populated location in the data? | Earth (Replacement Dimension) (230) |
| 8 | Odd one out: three share a field value, one differs (`species`/`gender`/`type`) | Which is NOT a Disease: Tuberculosis, Gonorrhea, Bubonic Plague, Birdperson? | Birdperson (Alien) |
| 9 | Who was in `{episode.name}` AND at `{location}`? (episode.characters intersect location.residents) | Who is in Anatomy Park (ep 3) and lives at Anatomy Park (5)? | e.g. Alexander |

Cautions:
- Template 5 only counts S01-S05: phrase it "in the first five seasons" or the answer is wrong for post-S05 episodes (e.g. Rick is in all 51 API episodes but also many later ones).
- Templates 2 and 6: "unknown" origin/dimension is common (300 / 29); exclude those rows, or make "unknown" a valid answer on purpose.
- Template 3: status "unknown" is a legitimate answer (100 characters); avoid for riddles where the story outcome matters (many deaths are on-screen reversals/clones).
- Template 4: many characters share a first episode; ask it only for characters with a distinctive first appearance.
- Template 9 is the only one that needs a join: precompute and store.
- Ambiguous names: Beth Smith has ids 4, 38, 39 ... and "Summer Smith" 3, 338, 339; always show the `image` or variant context in UI.
