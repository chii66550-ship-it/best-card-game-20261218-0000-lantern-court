// foes.js — the three duelists of the Lantern Court campaign, and the brain
// that plays their hands. The AI searches every subset of its hand it can
// afford this turn and picks the line with the best total worth, including
// the same-suit combo bonus — so it genuinely finds lethal and defensive
// lines instead of playing cards at random. Lower foes occasionally settle
// for a merely good line, which reads as character rather than mercy.

import { cardWorth } from "./cards.js";

export const FOES = [
  {
    name: "Mira the Cartographer", title: "Keeper of the First Lantern",
    hp: 24, energy: 3, skill: 0.72, hue: "#e8a13a", mask: "mira",
    taunt: "Every road on my map ends at this table.",
    beaten: "Then draw the road beyond it, duelist.",
  },
  {
    name: "Captain Brine", title: "Keeper of the Second Lantern",
    hp: 32, energy: 4, skill: 0.88, hue: "#3aa6c9", mask: "brine",
    taunt: "I've out-sailed storms. You are weather.",
    beaten: "Fair winds, then. The Keeper is worse weather.",
  },
  {
    name: "The Lantern Keeper", title: "Keeper of the Last Lantern",
    hp: 42, energy: 4, skill: 1, hue: "#b388ff", mask: "keeper", startBlock: 6,
    taunt: "Win, and the court lights itself for you.",
    beaten: "Then let every lantern in the court burn bright.",
  },
];

export const DIFFICULTIES = [
  { id: "gentle", label: "Gentle", foeHp: 0.85, playerHp: 34 },
  { id: "court", label: "Court", foeHp: 1, playerHp: 30 },
  { id: "keeper", label: "Keeper", foeHp: 1.15, playerHp: 28 },
];

// Best affordable line of plays from `hand` with `energy`, as an ordered
// list of cards. Combo: the 2nd and later card of a suit in one turn deals
// +2, so the search rewards grouping suits. Diamonds refund energy mid-line,
// which the search models by letting a line's budget grow as it is played.
export function choosePlays(hand, energy, self, foe, skill, rng) {
  const lines = [];
  const n = hand.length;
  for (let mask = 1; mask < (1 << n); mask++) {
    const cards = hand.filter((_, i) => mask & (1 << i));
    // Play diamonds first (they fund the rest), then the heaviest hitters.
    cards.sort((a, b) =>
      (b.effect.energy - a.effect.energy) || (cardWorth(b, self, foe) - cardWorth(a, self, foe)));
    let budget = energy, spent = 0, ok = true;
    const suitsSeen = {};
    let worth = 0;
    for (const card of cards) {
      if (card.cost > budget) { ok = false; break; }
      budget -= card.cost; spent += card.cost;
      budget += card.effect.energy;
      worth += cardWorth(card, self, foe) * (0.55 + card.cost * 0.45);
      if (suitsSeen[card.suit.id]) worth += 2.3; // combo strike
      suitsSeen[card.suit.id] = true;
      if (card.effect.damage && worth > 55) break; // lethal found, stop valuing
    }
    if (ok) lines.push({ cards, worth: worth - spent * 0.12 });
  }
  if (!lines.length) return [];
  lines.sort((a, b) => b.worth - a.worth);
  // Skill < 1: sometimes take a near-best line instead of the perfect one.
  if (skill < 1 && lines.length > 2 && rng() > skill) {
    const pick = lines[Math.min(lines.length - 1, 1 + Math.floor(rng() * 3))];
    if (pick.worth > lines[0].worth * 0.55) return pick.cards;
  }
  return lines[0].cards;
}
