// Search the bundled Hearthstone card snapshot.
// Run: node scripts/search.mjs --q "fireball" [filters]
//
// No dependencies. Data comes from data/cards.json, written by update-data.mjs.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SKILL_DIR = dirname(dirname(fileURLToPath(import.meta.url)));
const DATA_DIR = join(SKILL_DIR, 'data');

const USAGE = `Usage: node scripts/search.mjs [options]

Search
  --q <text>          Match name, Chinese name, card text, or mechanic
  --name <text>       Match the card name only (English or Chinese)
  --keyword <MECH>    Require a mechanic, e.g. BATTLECRY, DEATHRATTLE, TAUNT

Filters
  --class <CLASS>     e.g. MAGE, WARRIOR, NEUTRAL
  --type <TYPE>       e.g. MINION, SPELL, WEAPON, HERO, LOCATION
  --rarity <R>        FREE, COMMON, RARE, EPIC, LEGENDARY
  --set <CODE>        Set code, e.g. CORE, THE_BARRENS
  --race <RACE>       e.g. BEAST, DRAGON, MURLOC
  --spell-school <S>  e.g. FIRE, FROST, HOLY
  --cost <n>          Exact mana cost
  --cost-min <n>      Minimum mana cost
  --cost-max <n>      Maximum mana cost
  --attack <n>        Exact attack
  --health <n>        Exact health

Output
  --limit <n>         Max results (default 10, max 40)
  --all               Include non-collectible and non-constructed cards
  --prints            Show every printing of a card instead of one per name
  --lang <en|zh|both> Card name language in text output (default both)
  --json              Print matching cards as JSON
  --stats             Print dataset statistics instead of searching
  --help              Show this message

Examples
  node scripts/search.mjs --name "Fireball"
  node scripts/search.mjs --q "战吼 龙" --class PALADIN --limit 5
  node scripts/search.mjs --keyword TAUNT --cost-max 3 --json
`;

function parseArgs(argv) {
  const out = { flags: new Set() };
  const takesValue = new Set([
    'q', 'name', 'keyword', 'class', 'type', 'rarity', 'set', 'race',
    'spell-school', 'cost', 'cost-min', 'cost-max', 'attack', 'health',
    'limit', 'lang',
  ]);
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith('--')) throw new Error(`Unexpected argument: ${arg}`);
    const key = arg.slice(2);
    if (takesValue.has(key)) {
      const value = argv[++i];
      if (value === undefined) throw new Error(`Missing value for --${key}`);
      out[key] = value;
    } else {
      out.flags.add(key);
    }
  }
  return out;
}

function loadData() {
  let cards, meta;
  try {
    cards = JSON.parse(readFileSync(join(DATA_DIR, 'cards.json'), 'utf8'));
    meta = JSON.parse(readFileSync(join(DATA_DIR, 'meta.json'), 'utf8'));
  } catch {
    throw new Error(
      `Card data not found in ${DATA_DIR}. Run: node scripts/update-data.mjs`,
    );
  }
  return { cards, meta };
}

const lower = (value) => (typeof value === 'string' ? value.toLowerCase() : '');

function terms(text) {
  return text.toLowerCase().split(/\s+/).filter(Boolean);
}

/** Every term must appear in at least one of this card's searchable fields. */
function matchesAll(haystacks, queryTerms) {
  return queryTerms.every((term) => haystacks.some((hay) => hay.includes(term)));
}

function scoreCard(card, nameHaystacks, textHaystacks, queryTerms) {
  if (!matchesAll([...nameHaystacks, ...textHaystacks], queryTerms)) return -1;

  const joinedName = nameHaystacks.join(' ');
  let score = 0;
  if (queryTerms.length === 1) {
    if (nameHaystacks.some((hay) => hay === queryTerms[0])) score = 1000;
    else if (nameHaystacks.some((hay) => hay.startsWith(queryTerms[0]))) score = 500;
  }
  if (score === 0) score = joinedName.includes(queryTerms.join(' ')) ? 300 : 100;

  if (card.collectible) score += 10;
  if (!card.nonConstructed) score += 5;
  return score;
}

function toHaystacks(card) {
  const name = [lower(card.name), lower(card.nameZh)];
  const text = [lower(card.text), lower(card.textZh), lower((card.mechanics ?? []).join(' '))];
  return { name, text };
}

function formatCard(card, lang, sets) {
  const setName = sets[card.set] ?? card.set ?? '?';

  const name =
    lang === 'zh' ? card.nameZh ?? card.name
    : lang === 'en' ? card.name
    : card.nameZh && card.nameZh !== card.name ? `${card.name} / ${card.nameZh}` : card.name;

  const head = [];
  if (card.cost != null) head.push(`${card.cost} mana`);
  head.push([card.rarity, card.type].filter(Boolean).join(' ') || 'CARD');
  if (card.class) head.push(card.class);
  head.push(`${card.set} (${setName})`);
  if (card.attack != null && card.health != null) head.push(`${card.attack}/${card.health}`);
  else if (card.attack != null && card.durability != null) head.push(`${card.attack}/${card.durability}`);
  else if (card.armor != null) head.push(`${card.armor} armor`);

  const lines = [`${name} — ${head.join(' · ')}`];
  const text = (lang === 'zh' ? card.textZh ?? card.text : card.text) ?? '';
  if (text) {
    const flat = text.replace(/<[^>]+>/g, '').replace(/\s*\n\s*/g, ' ');
    lines.push(`  ${flat.length > 180 ? `${flat.slice(0, 177)}...` : flat}`);
  }
  if (card.mechanics?.length) lines.push(`  [${card.mechanics.join(', ')}]`);
  return lines.join('\n');
}

function printStats(cards, meta) {
  const count = (key) => {
    const map = new Map();
    for (const card of cards) {
      const value = card[key] ?? '(none)';
      map.set(value, (map.get(value) ?? 0) + 1);
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  };
  const show = (label, rows, max = 10) =>
    console.log(`${label}: ${rows.slice(0, max).map(([k, n]) => `${k}=${n}`).join(', ')}`);

  console.log(`snapshot   : ${meta.generatedAt} (${meta.locales.join(', ')})`);
  console.log(`cards      : ${cards.length} total, ${cards.filter((c) => c.collectible).length} collectible`);
  console.log(`source     : ${meta.source}`);
  show('sets       ', count('set'), 12);
  show('types      ', count('type'), 12);
  show('classes    ', count('class'), 12);
  show('rarities   ', count('rarity'), 8);
  const mechanics = new Map();
  for (const card of cards) for (const m of card.mechanics ?? []) mechanics.set(m, (mechanics.get(m) ?? 0) + 1);
  show('mechanics  ', [...mechanics.entries()].sort((a, b) => b[1] - a[1]), 12);
}

function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`${err.message}\n\n${USAGE}`);
    process.exit(2);
  }

  if (args.flags.has('help')) {
    console.log(USAGE);
    return;
  }

  const { cards, meta } = loadData();
  const sets = meta.sets ?? {};

  if (args.flags.has('stats')) {
    printStats(cards, meta);
    return;
  }

  const lang = args.lang ?? 'both';
  const limit = Math.min(Math.max(Number(args.limit ?? 10) || 10, 1), 40);
  const includeAll = args.flags.has('all');

  const query = args.name ?? args.q;
  const queryTerms = query ? terms(query) : [];
  const nameOnly = args.name != null;

  const results = [];
  for (const card of cards) {
    if (!includeAll && !card.collectible) continue;
    if (!includeAll && card.nonConstructed) continue;

    if (args.class && lower(card.class) !== lower(args.class)) continue;
    if (args.type && lower(card.type) !== lower(args.type)) continue;
    if (args.rarity && lower(card.rarity) !== lower(args.rarity)) continue;
    if (args.set && lower(card.set) !== lower(args.set)) continue;
    if (args.race && lower(card.race) !== lower(args.race)) continue;
    if (args['spell-school'] && lower(card.spellSchool) !== lower(args['spell-school'])) continue;
    if (args.cost != null && card.cost != Number(args.cost)) continue;
    if (args['cost-min'] != null && (card.cost ?? -1) < Number(args['cost-min'])) continue;
    if (args['cost-max'] != null && (card.cost ?? 99) > Number(args['cost-max'])) continue;
    if (args.attack != null && card.attack !== Number(args.attack)) continue;
    if (args.health != null && card.health !== Number(args.health)) continue;
    if (args.keyword && !(card.mechanics ?? []).some((m) => lower(m) === lower(args.keyword))) continue;

    let score = 0;
    if (queryTerms.length > 0) {
      const { name, text } = toHaystacks(card);
      score = scoreCard(card, name, nameOnly ? [] : text, queryTerms);
      if (score < 0) continue;
    }

    results.push({ card, score });
  }

  const byScore = (a, b) =>
    b.score - a.score ||
    (a.card.cost ?? 99) - (b.card.cost ?? 99) ||
    a.card.name.localeCompare(b.card.name);

  results.sort(byScore);

  // The same card exists as several printings (Classic / Core / Wild). Keep the
  // best-scored, newest one unless the caller asks for every printing.
  let matches = results;
  if (!args.flags.has('prints')) {
    const best = new Map();
    for (const entry of results) {
      const key = entry.card.name.toLowerCase();
      const current = best.get(key);
      if (
        !current ||
        entry.score > current.score ||
        (entry.score === current.score && entry.card.dbfId > current.card.dbfId)
      ) {
        best.set(key, entry);
      }
    }
    matches = [...best.values()].sort(byScore);
  }

  const shown = matches.slice(0, limit);

  if (args.flags.has('json')) {
    console.log(JSON.stringify({
      total: matches.length,
      shown: shown.length,
      snapshot: meta.generatedAt,
      cards: shown.map(({ card }) => card),
    }, null, 2));
    return;
  }

  if (matches.length === 0) {
    console.log(`No cards matched. (snapshot ${meta.generatedAt.slice(0, 10)}, ${cards.length} cards)`);
    return;
  }

  console.log(
    `Found ${matches.length} card(s), showing ${shown.length} — snapshot ${meta.generatedAt.slice(0, 10)}`,
  );
  console.log('');
  for (const { card } of shown) {
    console.log(formatCard(card, lang, sets));
  }
  if (matches.length > shown.length) {
    console.log(`\n... ${matches.length - shown.length} more (raise --limit or narrow the filters)`);
  }
}

try {
  main();
} catch (err) {
  console.error(`Error: ${err.message}`);
  process.exit(1);
}
