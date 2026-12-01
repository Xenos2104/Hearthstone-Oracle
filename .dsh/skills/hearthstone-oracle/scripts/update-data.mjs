// Download and compact the HearthstoneJSON snapshot into data/cards.json.
// Run: node scripts/update-data.mjs [--out <data-dir>]
//
// No dependencies; uses global fetch (Node 18+).

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SKILL_DIR = dirname(dirname(fileURLToPath(import.meta.url)));
const SOURCE = 'https://api.hearthstonejson.com/v1/latest';

// Card sets that hold game modes or cosmetics rather than constructed cards.
const NON_CONSTRUCTED_SETS = ['HERO_SKINS', 'BATTLEGROUNDS', 'LETTUCE', 'TB'];

const SET_NAMES = {
  BASIC: 'Basic', EXPERT1: 'Classic', LEGACY: 'Legacy', VANILLA: 'Vanilla',
  CORE: 'Core', CORE_HIDDEN: 'Core (hidden)',
  NAXX: 'Curse of Naxxramas', GVG: 'Goblins vs Gnomes', BRM: 'Blackrock Mountain',
  TGT: 'The Grand Tournament', LOE: 'The League of Explorers',
  OG: 'Whispers of the Old Gods', KARA: 'One Night in Karazhan',
  GANGS: 'Mean Streets of Gadgetzan', UNGORO: "Journey to Un'Goro",
  ICECROWN: 'Knights of the Frozen Throne', LOOTAPALOOZA: 'Kobolds & Catacombs',
  GILNEAS: 'The Witchwood', BOOMSDAY: 'The Boomsday Project',
  TROLL: "Rastakhan's Rumble", DALARAN: 'Rise of Shadows',
  ULDUM: 'Saviors of Uldum', DRAGONS: 'Descent of Dragons',
  YEAR_OF_THE_DRAGON: 'Year of the Dragon', BLACK_TEMPLE: 'Ashes of Outland',
  SCHOLOMANCE: 'Scholomance Academy', DARKMOON_FAIRE: 'Madness at the Darkmoon Faire',
  THE_BARRENS: 'Forged in the Barrens', STORMWIND: 'United in Stormwind',
  ALTERAC_VALLEY: 'Fractured in Alterac Valley',
  THE_SUNKEN_CITY: 'Voyage to the Sunken City',
  REVENDRETH: 'Murder at Castle Nathria', PATH_OF_ARTHAS: 'March of the Lich King',
  TITANS: 'TITANS', WILD_WEST: 'Showdown in the Badlands',
  BATTLE_OF_THE_BANDS: 'Festival of Legends',
  WHIZBANGS_WORKSHOP: "Whizbang's Workshop",
  ISLAND_VACATION: 'Perils in Paradise', SPACE: 'The Great Dark Beyond',
  THE_LOST_CITY: "The Lost City of Un'Goro", EMERALD_DREAM: 'Into the Emerald Dream',
  TAVERNS_OF_TIME: 'Taverns of Time', DEMON_HUNTER_INITIATE: 'Demon Hunter Initiate',
  BATTLEGROUNDS: 'Battlegrounds', LETTUCE: 'Mercenaries', TB: 'Tavern Brawl',
  HERO_SKINS: 'Hero Skins', MISSIONS: 'Missions', TUTORIAL: 'Tutorial',
  CREDITS: 'Credits', PET: 'Pets', EVENT: 'Event',
};

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--out') out.out = argv[++i];
    else if (arg === '--help' || arg === '-h') out.help = true;
  }
  return out;
}

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`);
  return res.json();
}

function compact(card, zh) {
  const row = { dbfId: card.dbfId, id: card.id, name: card.name };
  if (zh?.name && zh.name !== card.name) row.nameZh = zh.name;
  if (card.cost != null) row.cost = card.cost;
  if (card.type) row.type = card.type;
  if (card.cardClass) row.class = card.cardClass;
  if (card.rarity) row.rarity = card.rarity;
  if (card.set) row.set = card.set;
  if (card.attack != null) row.attack = card.attack;
  if (card.health != null) row.health = card.health;
  if (card.durability != null) row.durability = card.durability;
  if (card.armor != null) row.armor = card.armor;
  if (card.race) row.race = card.race;
  if (card.spellSchool) row.spellSchool = card.spellSchool;
  if (card.mechanics?.length) row.mechanics = card.mechanics;
  if (card.text) row.text = card.text;
  if (zh?.text && zh.text !== card.text) row.textZh = zh.text;
  if (card.collectible) row.collectible = true;
  if (card.elite) row.elite = true;
  if (card.set && NON_CONSTRUCTED_SETS.includes(card.set)) row.nonConstructed = true;
  return row;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log('Usage: node scripts/update-data.mjs [--out <data-dir>]');
    return;
  }

  const dataDir = args.out ? resolve(args.out) : join(SKILL_DIR, 'data');
  mkdirSync(dataDir, { recursive: true });

  console.log(`Fetching enUS + zhCN snapshots from ${SOURCE} ...`);
  const [en, zh] = await Promise.all([
    fetchJson(`${SOURCE}/enUS/cards.json`),
    fetchJson(`${SOURCE}/zhCN/cards.json`).catch((err) => {
      console.warn(`zhCN unavailable (${err.message}); writing English-only data`);
      return [];
    }),
  ]);

  const zhById = new Map(zh.map((card) => [card.dbfId, card]));
  const cards = en.map((card) => compact(card, zhById.get(card.dbfId)));

  const meta = {
    generatedAt: new Date().toISOString(),
    source: SOURCE,
    locales: zh.length ? ['enUS', 'zhCN'] : ['enUS'],
    cardCount: cards.length,
    collectibleCount: cards.filter((c) => c.collectible).length,
    sets: SET_NAMES,
  };

  const cardsPath = join(dataDir, 'cards.json');
  const metaPath = join(dataDir, 'meta.json');
  writeFileSync(cardsPath, JSON.stringify(cards));
  writeFileSync(metaPath, JSON.stringify(meta, null, 2));

  const mb = (JSON.stringify(cards).length / 1e6).toFixed(2);
  console.log(`Wrote ${cards.length} cards (${mb} MB) -> ${cardsPath}`);
  console.log(`Wrote metadata -> ${metaPath}`);
}

await main();
