// cards.js — the deck, the four suits, and what every card does when played.
// Lantern Court is played with a standard 52-card deck, but each suit is a
// verb: spades strike, hearts mend, diamonds enrich, clubs guard. A card's
// energy cost grows with its rank, so a hand is always a small budgeting
// puzzle: one king, or a three and a seven with a combo between them?

export const SUITS = [
  { id: "spades",   glyph: "♠", name: "Spades",   verb: "Strike",  colour: "#22304a", accent: "#7fb2e5" },
  { id: "hearts",   glyph: "♥", name: "Hearts",   verb: "Mend",    colour: "#a4232e", accent: "#ff9d9d" },
  { id: "diamonds", glyph: "♦", name: "Diamonds", verb: "Fortune", colour: "#b3541e", accent: "#ffc46b" },
  { id: "clubs",    glyph: "♣", name: "Clubs",    verb: "Guard",   colour: "#1e5c46", accent: "#8fe3bb" },
];

export const RANKS = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"];
export const rankValue = (rank) => RANKS.indexOf(rank) + 2; // 2..14, ace high
export const cardCost = (rank) => Math.min(5, Math.max(1, Math.ceil(rankValue(rank) / 3)));

let nextId = 1;
export function makeCard(suitIndex, rank) {
  const suit = SUITS[suitIndex];
  const value = rankValue(rank);
  return {
    id: nextId++, suit, rank, value, cost: cardCost(rank),
    label: `${rank}${suit.glyph}`,
    effect: effectOf(suit.id, rank, value),
  };
}

export function buildDeck(rng) {
  const deck = [];
  for (let s = 0; s < 4; s++) for (const rank of RANKS) deck.push(makeCard(s, rank));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

// The printed effect of a card. `text` is what the card face shows, so the
// player can plan from the hand alone; the numbers are what resolveCard uses.
export function effectOf(suitId, rank, value) {
  const e = { damage: 0, heal: 0, block: 0, energy: 0, draw: 0, text: "" };
  if (suitId === "spades") {
    e.damage = value;
    e.text = `Strike ${value}`;
  } else if (suitId === "hearts") {
    e.heal = Math.ceil(value / 2);
    e.damage = Math.ceil(value / 3);
    e.text = `Mend ${e.heal} · Hit ${e.damage}`;
  } else if (suitId === "diamonds") {
    e.energy = Math.ceil(value / 4);
    e.damage = Math.ceil(value / 3);
    if (value >= 10) e.draw = 1;
    e.text = `+${e.energy} energy · Hit ${e.damage}` + (e.draw ? " · Draw 1" : "");
  } else {
    e.block = value;
    e.damage = Math.ceil(value / 4);
    e.text = `Guard ${value} · Hit ${e.damage}`;
  }
  // Court cards carry a named flourish on top of their suit effect.
  if (rank === "J") { e.draw += 1; e.flourish = "Trick: draw 1"; }
  if (rank === "Q") { e.heal += 3; e.flourish = "Grace: mend 3"; }
  if (rank === "K") { e.block += 4; e.flourish = "Edict: guard 4"; }
  if (rank === "A") { e.damage += 4; e.flourish = "Lantern: +4 strike"; }
  return e;
}

// A one-line valuation the AI (and the hint glow) use to rank a card in a
// given situation: finishing blows and survival plays outrank raw numbers.
export function cardWorth(card, self, foe) {
  const e = card.effect;
  let worth = e.damage * 1.15 + e.block * 0.72 + e.heal * 0.95 + e.energy * 2.1 + e.draw * 2.4;
  if (e.damage >= foe.hp + foe.block) worth += 60;              // lethal
  if (self.hp <= 10) worth += e.heal * 1.6 + e.block * 0.9;     // desperate
  if (foe.hp <= 12) worth += e.damage * 0.8;                    // closing in
  return worth / (0.55 + card.cost * 0.45);                     // per energy
}
