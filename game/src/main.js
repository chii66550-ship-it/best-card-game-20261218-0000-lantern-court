// main.js — Lantern Court: a duelling card game against three lantern
// keepers. You and your foe each hold a hand from your own 52-card deck.
// Every turn your energy refills and grows; play cards whose gold cost you
// can pay — spades strike, hearts mend, diamonds refund energy and draw,
// clubs raise guard that soaks the foe's next turn. Repeating a suit in one
// turn builds a combo strike. Bring the keeper's life to zero before yours.
//
// Controls: click a card (or 1–7 / ← → to choose, Enter to play),
// Space or E ends the turn, R redraws your hand for 1 energy,
// H help, P pause, M sound. A showcase mode stages exact screens for
// screenshots: ?shot=title|play|win|loss (real renders of this same code).

import { buildDeck, makeCard, cardWorth, SUITS } from "./cards.js";
import { FOES, DIFFICULTIES, choosePlays } from "./foes.js";
import { ensureAudio, setMuted, isMuted, sfx, startMusic } from "./audio.js";
import {
  W, H, drawBackdrop, drawCard, drawPlate, drawButton, drawPortrait,
  panel, roundRect, text, GOLD, CREAM, MUTED,
} from "./render.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const params = new URLSearchParams(location.search);
const shot = params.get("shot");

// Seeded RNG so staged screens and tests are reproducible.
let seed = Number(params.get("seed") || 20261218) >>> 0;
function rng() {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const store = {
  get best() { try { return Number(localStorage.getItem("lantern-court-best") || 0); } catch { return 0; } },
  set best(v) { try { localStorage.setItem("lantern-court-best", String(v)); } catch { /* private mode */ } },
};

const G = {
  screen: "title",            // title | play | win | loss
  overlay: null,              // help | pause
  difficulty: 1,
  foeIndex: 0,
  round: 1,
  score: 0,
  turn: "player",
  busy: false,
  selected: 0,
  hover: -1,
  hoverButton: null,
  redrawUsed: false,
  combo: 0,
  suitsThisTurn: {},
  lastPlayed: null,
  lastBy: null,
  log: [],
  particles: [],
  floaters: [],
  flyers: [],
  banner: "",
  bannerUntil: 0,
  stats: { played: 0, damage: 0, bestCombo: 0, turns: 0 },
  finalWin: false,
  mouse: { x: 0, y: 0 },
};

function newDuelist(name, title, mask, hue, hp, baseEnergy) {
  return {
    name, title, mask, hue, hp, maxHp: hp, block: 0,
    energy: baseEnergy, maxEnergy: baseEnergy, baseEnergy,
    hand: [], deck: [], discard: [], active: false,
  };
}
let player = newDuelist("You", "Challenger of the Court", "you", "#2e9e6b", 30, 3);
let foe = newDuelist(FOES[0].name, FOES[0].title, FOES[0].mask, FOES[0].hue, FOES[0].hp, FOES[0].energy);

function log(line) {
  G.log.push(line);
  if (G.log.length > 7) G.log.shift();
}

function drawCards(who, n) {
  for (let i = 0; i < n && who.hand.length < 7; i++) {
    if (!who.deck.length) {
      who.deck = who.discard.splice(0);
      for (let j = who.deck.length - 1; j > 0; j--) {
        const k = Math.floor(rng() * (j + 1));
        [who.deck[j], who.deck[k]] = [who.deck[k], who.deck[j]];
      }
      if (who.deck.length) log(`${who === player ? "You shuffle" : foe.name + " shuffles"} the discard back in.`);
    }
    if (!who.deck.length) break;
    who.hand.push(who.deck.pop());
  }
}

function startCampaign() {
  const diff = DIFFICULTIES[G.difficulty];
  G.foeIndex = 0; G.score = 0;
  G.stats = { played: 0, damage: 0, bestCombo: 0, turns: 0 };
  player = newDuelist("You", "Challenger of the Court", "you", "#2e9e6b", diff.playerHp, 3);
  startDuel(true);
}

function startDuel(fresh) {
  const spec = FOES[G.foeIndex];
  const diff = DIFFICULTIES[G.difficulty];
  const foeHp = Math.round(spec.hp * diff.foeHp);
  foe = newDuelist(spec.name, spec.title, spec.mask, spec.hue, foeHp, spec.energy);
  foe.block = spec.startBlock || 0;
  if (!fresh) player.hp = Math.min(player.maxHp, player.hp + Math.ceil(player.maxHp * 0.4));
  player.block = 0;
  player.deck = buildDeck(rng); player.discard = []; player.hand = [];
  foe.deck = buildDeck(rng); foe.discard = []; foe.hand = [];
  drawCards(player, 5); drawCards(foe, 5);
  G.round = 1; G.turn = "player"; G.busy = false; G.selected = 0;
  G.lastPlayed = null; G.combo = 0; G.suitsThisTurn = {}; G.redrawUsed = false;
  G.log = [`${spec.name}: “${spec.taunt}”`, "Your turn — play cards, then end the turn."];
  beginTurn(player, true);
  G.screen = "play"; G.overlay = null;
  showBanner(`${spec.name}`);
}

function showBanner(str) { G.banner = str; G.bannerUntil = performance.now() + 1600; }

function beginTurn(who, first = false) {
  who.active = true;
  (who === player ? foe : player).active = false;
  if (!first) who.block = 0;                       // guard only lasts one foe turn
  who.maxEnergy = Math.min(7, who.baseEnergy + Math.floor((G.round - 1) / 2));
  who.energy = who.maxEnergy;
  drawCards(who, Math.max(0, 5 - who.hand.length));
  G.suitsThisTurn = {}; G.combo = 0;
  if (who === player) { G.redrawUsed = false; G.selected = 0; }
}

function burst(x, y, colour, n = 16, speed = 2.6) {
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2, v = (0.4 + rng()) * speed;
    G.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1, life: 1, colour, r: 2 + rng() * 3 });
  }
}
function floater(x, y, str, colour) {
  G.floaters.push({ x, y, str, colour, life: 1 });
}

// Resolve one played card: combo bonus, guard soaking, score, sounds, log.
function resolveCard(card, who) {
  const other = who === player ? foe : player;
  const e = card.effect;
  const repeat = G.suitsThisTurn[card.suit.id] || 0;
  G.suitsThisTurn[card.suit.id] = repeat + 1;
  G.combo = repeat > 0 ? G.combo + 1 : 0;
  const comboBonus = repeat > 0 ? 2 : 0;
  const mine = who === player;
  const atFoe = mine ? { x: 640, y: 150 } : { x: 640, y: 520 };
  const atSelf = mine ? { x: 170, y: 610 } : { x: 170, y: 80 };

  if (e.damage + comboBonus > 0) {
    let dmg = e.damage + comboBonus;
    const soaked = Math.min(other.block, dmg);
    other.block -= soaked; dmg -= soaked;
    other.hp -= dmg;
    if (mine) { G.score += dmg * 10 + soaked * 3; G.stats.damage += dmg; }
    floater(atFoe.x, atFoe.y, soaked && !dmg ? `🛡 blocked ${soaked}` : `−${dmg} ♥`, soaked && !dmg ? "#9fd0ff" : "#ff8f8f");
    burst(atFoe.x, atFoe.y + 30, card.suit.accent, 18, 3);
    if (dmg > 0) { sfx.strike(); if (!mine) sfx.hurt(); } else sfx.blocked();
  }
  if (e.heal > 0 && who.hp > 0) {
    const healed = Math.min(who.maxHp - who.hp, e.heal);
    who.hp += healed;
    if (mine) G.score += healed * 6;
    if (healed) { floater(atSelf.x, atSelf.y, `+${healed} ♥`, "#8fe3bb"); sfx.mend(); }
  }
  if (e.block > 0) {
    who.block += e.block;
    if (mine) G.score += e.block * 4;
    floater(atSelf.x, atSelf.y - 26, `🛡 +${e.block}`, "#9fd0ff");
    sfx.guard();
  }
  if (e.energy > 0) { who.energy += e.energy; sfx.fortune(); }
  if (e.draw > 0) { drawCards(who, e.draw); sfx.draw(); }
  if (comboBonus) {
    if (mine) { G.score += 50; G.stats.bestCombo = Math.max(G.stats.bestCombo, G.combo + 1); }
    floater(640, 300, `COMBO ×${G.combo + 1}  +2 strike`, "#ffd76b");
    sfx.combo(G.combo);
  }
  log(`${mine ? "You play" : foe.name + " plays"} ${card.label} — ${e.text}${comboBonus ? " (combo +2)" : ""}.`);
  G.lastPlayed = card; G.lastBy = mine ? "you" : "foe";
  if (mine) G.stats.played++;
  who.discard.push(card);
}

function checkEnd() {
  if (foe.hp <= 0) {
    foe.hp = 0;
    G.score += 500 + player.hp * 10;
    G.finalWin = G.foeIndex >= FOES.length - 1;
    if (G.score > store.best) store.best = G.score;
    G.screen = "win"; G.busy = false;
    sfx.win();
    burst(640, 300, "#ffd76b", 60, 4.5);
    return true;
  }
  if (player.hp <= 0) {
    player.hp = 0;
    if (G.score > store.best) store.best = G.score;
    G.screen = "loss"; G.busy = false;
    sfx.lose();
    return true;
  }
  return false;
}

// Fly a card from a hand to the table centre, then resolve it.
function playCard(card, who, fromRect, done) {
  const i = who.hand.indexOf(card);
  if (i < 0) { done && done(); return; }
  who.hand.splice(i, 1);
  who.energy -= card.cost;
  sfx.play();
  G.flyers.push({
    card, x: fromRect.x, y: fromRect.y, w: fromRect.w, h: fromRect.h,
    tx: 585, ty: 252, t: 0, dur: 340,
    onDone: () => { resolveCard(card, who); done && done(); },
  });
}

function playerPlay(index) {
  if (G.screen !== "play" || G.overlay || G.turn !== "player" || G.busy) return;
  const card = player.hand[index];
  if (!card) return;
  if (card.cost > player.energy) {
    sfx.denied();
    floater(640, 470, `Needs ${card.cost} energy — you have ${player.energy}`, "#ffb3b3");
    return;
  }
  G.busy = true;
  const rect = handRects(player.hand.length, true)[index];
  playCard(card, player, rect, () => {
    G.busy = false;
    G.selected = Math.min(G.selected, Math.max(0, player.hand.length - 1));
    checkEnd();
  });
}

function endPlayerTurn() {
  if (G.screen !== "play" || G.overlay || G.turn !== "player" || G.busy) return;
  G.turn = "foe"; G.busy = true; G.stats.turns++;
  sfx.turn();
  log("— " + foe.name + "'s turn —");
  setTimeout(() => {
    if (G.screen !== "play") return;
    beginTurn(foe);
    const line = choosePlays(foe.hand, foe.energy, foe, player, FOES[G.foeIndex].skill, rng);
    if (!line.length) log(foe.name + " studies the lanterns and passes.");
    let step = 0;
    const next = () => {
      if (G.screen !== "play") return;
      if (checkEnd()) return;
      if (step >= line.length) {
        G.round++;
        G.turn = "player"; G.busy = false;
        beginTurn(player);
        log(`Round ${G.round} — your turn. Energy ${player.energy}.`);
        sfx.turn();
        return;
      }
      const card = line[step++];
      const idx = foe.hand.indexOf(card);
      const rect = handRects(foe.hand.length, false)[Math.max(0, idx)];
      playCard(card, foe, rect, () => setTimeout(next, 420));
    };
    setTimeout(next, 450);
  }, 550);
}

function redrawHand() {
  if (G.screen !== "play" || G.turn !== "player" || G.busy || G.redrawUsed) return;
  if (player.energy < 1) { sfx.denied(); return; }
  player.energy -= 1; G.redrawUsed = true;
  player.discard.push(...player.hand.splice(0));
  drawCards(player, 5);
  G.selected = 0;
  sfx.draw();
  log("You redraw your hand (−1 energy).");
}

// ---- geometry shared by painting and clicking ----
function handRects(count, mine) {
  const w = mine ? 122 : 92, h = mine ? 172 : 130;
  const gap = mine ? Math.min(108, 760 / Math.max(1, count)) : Math.min(82, 580 / Math.max(1, count));
  const total = gap * (count - 1) + w;
  const startX = (mine ? 700 : 660) - total / 2;
  const y = mine ? 530 : 26;
  return Array.from({ length: count }, (_, i) => ({ x: startX + i * gap, y, w, h }));
}
const BUTTONS = {
  endTurn: { x: 1086, y: 612, w: 168, h: 58 },
  redraw: { x: 1086, y: 544, w: 168, h: 52 },
  help: { x: 1150, y: 178, w: 104, h: 40 },
  sound: { x: 1150, y: 226, w: 104, h: 40 },
  start: { x: 490, y: 512, w: 300, h: 56 },
  how: { x: 490, y: 576, w: 300, h: 46 },
  difficulty: { x: 490, y: 630, w: 300, h: 42 },
  next: { x: 490, y: 520, w: 300, h: 60 },
  again: { x: 490, y: 592, w: 300, h: 52 },
  close: { x: 540, y: 600, w: 200, h: 50 },
};
const inRect = (mx, my, r) => mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h;

// ---- painting ----
function drawScorePlate() {
  ctx.fillStyle = "rgba(6,22,32,.78)"; roundRect(ctx, 1010, 24, 244, 140, 14); ctx.fill();
  ctx.strokeStyle = "rgba(232,197,120,.45)"; ctx.lineWidth = 1.6; roundRect(ctx, 1010, 24, 244, 140, 14); ctx.stroke();
  text(ctx, "SCORE", 1030, 46, { size: 13, colour: MUTED, weight: "bold" });
  text(ctx, String(G.score), 1234, 48, { size: 30, colour: GOLD, align: "right", weight: "bold" });
  text(ctx, `Round ${G.round} · Keeper ${G.foeIndex + 1} of 3`, 1030, 82, { size: 15, colour: CREAM });
  text(ctx, `Best ${Math.max(store.best, G.score)} · ${DIFFICULTIES[G.difficulty].label}`, 1030, 106, { size: 14, colour: MUTED });
  text(ctx, `Deck ${player.deck.length} · Discard ${player.discard.length}`, 1030, 130, { size: 14, colour: MUTED });
  text(ctx, `Foe deck ${foe.deck.length} · hand ${foe.hand.length}`, 1030, 150, { size: 14, colour: MUTED });
}

function drawLog() {
  ctx.fillStyle = "rgba(6,22,32,.62)"; roundRect(ctx, 24, 300, 300, 196, 12); ctx.fill();
  ctx.strokeStyle = "rgba(232,197,120,.3)"; ctx.lineWidth = 1.2; roundRect(ctx, 24, 300, 300, 196, 12); ctx.stroke();
  text(ctx, "DUEL LOG", 40, 320, { size: 12, colour: MUTED, weight: "bold" });
  G.log.forEach((line, i) => {
    const shown = line.length > 44 ? line.slice(0, 43) + "…" : line;
    text(ctx, shown, 40, 346 + i * 21, { size: 13.5, colour: i === G.log.length - 1 ? CREAM : MUTED });
  });
}

function drawPlay(t) {
  drawPlate(ctx, "foe", foe, 24, 24);
  drawPlate(ctx, "you", player, 24, 592);
  drawScorePlate();
  // Opponent's hand, face up: the court duels with open hands.
  handRects(foe.hand.length, false).forEach((r, i) =>
    drawCard(ctx, foe.hand[i], r.x, r.y, r.w, r.h, { dim: G.turn === "player" }));
  text(ctx, `${foe.name}'s hand`, 660, 162, { size: 13, colour: MUTED, align: "center", weight: "italic" });
  // Table centre: the last card played, turn and combo.
  if (G.lastPlayed && !G.flyers.length) {
    drawCard(ctx, G.lastPlayed, 585, 252, 110, 154, {});
    text(ctx, G.lastBy === "you" ? "your last card" : "foe's last card", 640, 424,
      { size: 13, colour: MUTED, align: "center", weight: "italic" });
  } else if (!G.flyers.length) {
    ctx.strokeStyle = "rgba(232,197,120,.4)"; ctx.setLineDash([6, 6]); ctx.lineWidth = 2;
    roundRect(ctx, 585, 252, 110, 154, 10); ctx.stroke(); ctx.setLineDash([]);
    text(ctx, "play a card", 640, 329, { size: 14, colour: MUTED, align: "center", weight: "italic" });
  }
  const turnLabel = G.turn === "player" ? "YOUR TURN" : `${foe.name.toUpperCase()} IS PLAYING…`;
  text(ctx, turnLabel, 640, 206, { size: 21, colour: G.turn === "player" ? "#ffd76b" : "#ff9d9d", align: "center", weight: "bold" });
  if (G.combo > 0) text(ctx, `Combo ×${G.combo + 1} — same suit strikes +2`, 640, 232, { size: 15, colour: GOLD, align: "center" });
  drawLog();
  // Your hand, with the affordable hint glow and keyboard selection.
  const rects = handRects(player.hand.length, true);
  let bestIdx = -1, bestWorth = -1;
  player.hand.forEach((card, i) => {
    if (card.cost <= player.energy) {
      const worth = cardWorth(card, player, foe);
      if (worth > bestWorth) { bestWorth = worth; bestIdx = i; }
    }
  });
  rects.forEach((r, i) => {
    const lift = i === G.hover || i === G.selected ? 22 : 0;
    const card = player.hand[i];
    drawCard(ctx, card, r.x, r.y - lift, r.w, r.h, {
      glow: i === bestIdx && G.turn === "player" && !G.busy,
      dim: card.cost > player.energy || G.turn !== "player",
      selected: i === G.selected && G.turn === "player",
      angle: (i - (player.hand.length - 1) / 2) * 0.02,
    });
    text(ctx, String(i + 1), r.x + r.w / 2, r.y - lift - 14, { size: 13, colour: MUTED, align: "center", weight: "bold" });
  });
  text(ctx, `Your hand — energy ${player.energy}/${player.maxEnergy} · click a card or press its number`,
    700, 478, { size: 14, colour: MUTED, align: "center", weight: "italic" });
  drawButton(ctx, BUTTONS.endTurn, "End Turn ⏎", {
    primary: true, hover: G.hoverButton === "endTurn",
    disabled: G.turn !== "player" || G.busy,
  });
  drawButton(ctx, BUTTONS.redraw, "Redraw −1 ✦", {
    hover: G.hoverButton === "redraw",
    disabled: G.turn !== "player" || G.busy || G.redrawUsed || player.energy < 1,
  });
  drawButton(ctx, BUTTONS.help, "Help (H)", { hover: G.hoverButton === "help" });
  drawButton(ctx, BUTTONS.sound, isMuted() ? "Sound Off" : "Sound On", { hover: G.hoverButton === "sound" });
  if (performance.now() < G.bannerUntil) {
    ctx.fillStyle = "rgba(6,22,32,.72)"; roundRect(ctx, 390, 300, 500, 74, 16); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2; roundRect(ctx, 390, 300, 500, 74, 16); ctx.stroke();
    text(ctx, G.banner, 640, 338, { size: 34, colour: CREAM, align: "center", weight: "bold" });
  }
}

function drawTitle(t) {
  text(ctx, "✦  THE  ✦", 640, 92, { size: 20, colour: GOLD, align: "center", weight: "bold" });
  text(ctx, "LANTERN COURT", 640, 150, { size: 76, colour: CREAM, align: "center", weight: "bold" });
  text(ctx, "Duel of the Four Suits", 640, 202, { size: 30, colour: GOLD, align: "center", weight: "italic" });
  text(ctx, "Out-play three lantern keepers. Spades strike · hearts mend · diamonds enrich · clubs guard.",
    640, 240, { size: 17, colour: MUTED, align: "center" });
  // A fan of the four suit aces.
  const aces = [makeCard(0, "A"), makeCard(1, "K"), makeCard(2, "Q"), makeCard(3, "J")];
  aces.forEach((card, i) => {
    const x = 640 + (i - 1.5) * 128 - 56;
    drawCard(ctx, card, x, 258 + Math.abs(i - 1.5) * 10, 112, 156, { angle: (i - 1.5) * 0.09 });
  });
  // The three keepers awaiting.
  FOES.forEach((spec, i) => {
    const x = 300 + i * 340;
    drawPortrait(ctx, spec.mask, x, 442, 24, spec.hue);
    text(ctx, spec.name, x, 494, { size: 16, colour: CREAM, align: "center", weight: "bold" });
    text(ctx, `♥ ${spec.hp} · energy ${spec.energy}`, x, 476, { size: 13.5, colour: MUTED, align: "center" });
  });
  drawButton(ctx, BUTTONS.start, "Begin the Duel", { primary: true, hover: G.hoverButton === "start" });
  drawButton(ctx, BUTTONS.how, "How to Play", { hover: G.hoverButton === "how" });
  drawButton(ctx, BUTTONS.difficulty, `Difficulty: ${DIFFICULTIES[G.difficulty].label}  (click to change)`,
    { hover: G.hoverButton === "difficulty" });
  if (store.best > 0) text(ctx, `Best score ${store.best}`, 1240, 40, { size: 15, colour: MUTED, align: "right" });
}

function drawHelp() {
  ctx.fillStyle = "rgba(4,14,22,.78)"; ctx.fillRect(0, 0, W, H);
  panel(ctx, 240, 56, 800, 608);
  text(ctx, "How to Play", 640, 104, { size: 38, colour: CREAM, align: "center", weight: "bold" });
  const lines = [
    "Each turn your energy refills — and grows every second round, up to 7.",
    "Play any cards whose gold cost you can pay, then end your turn.",
    "Guard (🛡) soaks damage on the foe's turn, then fades. Hands refill to 5.",
    "Repeat a suit in one turn for a combo: +2 strike and +50 score.",
    "Beat all three keepers. Between duels you mend 40% of your life.",
  ];
  lines.forEach((line, i) => text(ctx, line, 640, 150 + i * 27, { size: 17, colour: CREAM, align: "center" }));
  const examples = [makeCard(0, "10"), makeCard(1, "9"), makeCard(2, "J"), makeCard(3, "K")];
  examples.forEach((card, i) => {
    const x = 330 + i * 165;
    drawCard(ctx, card, x, 300, 118, 164, {});
    const blurb = ["Strike for its rank", "Mend + small hit", "Energy, draw, hit", "Guard + small hit"][i];
    text(ctx, blurb, x + 59, 488, { size: 13.5, colour: MUTED, align: "center" });
  });
  text(ctx, "Court flourishes — J draws · Q mends 3 · K guards 4 · A strikes +4",
    640, 528, { size: 16, colour: GOLD, align: "center", weight: "italic" });
  text(ctx, "Mouse: click a card.  Keys: 1–7 / ← → choose · Enter play · Space end turn · R redraw · P pause · M sound",
    640, 560, { size: 15, colour: MUTED, align: "center" });
  drawButton(ctx, BUTTONS.close, "Close (H)", { primary: true, hover: G.hoverButton === "close" });
}

function drawEnd(win) {
  const spec = FOES[G.foeIndex];
  panel(ctx, 330, 96, 620, 540);
  drawPortrait(ctx, win ? "you" : spec.mask, 640, 208, 62, win ? "#2e9e6b" : spec.hue);
  const headline = win
    ? (G.finalWin ? "🏮 THE COURT IS LIT!" : "✦ KEEPER DEFEATED ✦")
    : "🌑 THE LANTERN GUTTERS…";
  text(ctx, headline, 640, 312, { size: 40, colour: win ? "#ffd76b" : "#ff9d9d", align: "center", weight: "bold" });
  const sub = win
    ? (G.finalWin
      ? "All three keepers bow. Every lantern in the court burns for you."
      : `${spec.name} bows: “${spec.beaten}”`)
    : `${spec.name} keeps the lantern — this time. “${spec.taunt}”`;
  text(ctx, sub, 640, 356, { size: 17, colour: CREAM, align: "center", weight: "italic" });
  const rows = [
    ["Score", String(G.score)], ["Best score", String(Math.max(store.best, G.score))],
    ["Your life", `${player.hp} / ${player.maxHp}`], ["Cards played", String(G.stats.played)],
    ["Damage dealt", String(G.stats.damage)], ["Best combo", `×${Math.max(1, G.stats.bestCombo)}`],
    ["Rounds", String(G.round)], ["Keeper", `${G.foeIndex + 1} of 3`],
  ];
  rows.forEach(([k, v], i) => {
    const x = 430 + (i % 2) * 300, y = 404 + Math.floor(i / 2) * 30;
    text(ctx, k, x, y, { size: 15, colour: MUTED });
    text(ctx, v, x + 190, y, { size: 16, colour: CREAM, align: "right", weight: "bold" });
  });
  if (win && !G.finalWin) {
    drawButton(ctx, BUTTONS.next, `Face ${FOES[G.foeIndex + 1].name} →`, { primary: true, hover: G.hoverButton === "next" });
    drawButton(ctx, BUTTONS.again, "Back to Title", { hover: G.hoverButton === "again" });
  } else {
    drawButton(ctx, BUTTONS.next, win ? "Play Again" : "Retry this Keeper", { primary: true, hover: G.hoverButton === "next" });
    drawButton(ctx, BUTTONS.again, "Back to Title", { hover: G.hoverButton === "again" });
  }
}

function drawPause() {
  ctx.fillStyle = "rgba(4,14,22,.72)"; ctx.fillRect(0, 0, W, H);
  panel(ctx, 440, 230, 400, 260);
  text(ctx, "Paused", 640, 300, { size: 42, colour: CREAM, align: "center", weight: "bold" });
  text(ctx, "The lanterns wait for you.", 640, 348, { size: 17, colour: MUTED, align: "center", weight: "italic" });
  drawButton(ctx, BUTTONS.close, "Resume (P)", { primary: true, hover: G.hoverButton === "close" });
}

function frame(t) {
  drawBackdrop(ctx, t);
  if (G.screen === "title") drawTitle(t);
  else if (G.screen === "play") drawPlay(t);
  else drawEnd(G.screen === "win");
  // Flying cards.
  for (const f of G.flyers) {
    const k = Math.min(1, f.t / f.dur);
    const ease = 1 - Math.pow(1 - k, 3);
    const x = f.x + (f.tx - f.x) * ease;
    const y = f.y + (f.ty - f.y) * ease - Math.sin(k * Math.PI) * 46;
    const w = f.w + (110 - f.w) * ease, h = f.h + (154 - f.h) * ease;
    drawCard(ctx, f.card, x, y, w, h, { angle: Math.sin(k * Math.PI) * 0.12 });
  }
  // Particles and floating numbers.
  for (const p of G.particles) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.colour;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of G.floaters) {
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life * 1.6));
    text(ctx, f.str, f.x, f.y, { size: 24, colour: f.colour, align: "center", weight: "bold" });
  }
  ctx.globalAlpha = 1;
  if (G.overlay === "help") drawHelp();
  if (G.overlay === "pause") drawPause();
}

let lastT = performance.now();
function loop(t) {
  const dt = Math.min(50, t - lastT); lastT = t;
  for (const f of G.flyers) f.t += dt;
  const landed = G.flyers.filter((f) => f.t >= f.dur);
  G.flyers = G.flyers.filter((f) => f.t < f.dur);
  landed.forEach((f) => f.onDone && f.onDone());
  for (const p of G.particles) { p.x += p.vx; p.y += p.vy; p.vy += 0.05; p.life -= dt / 800; }
  G.particles = G.particles.filter((p) => p.life > 0);
  for (const f of G.floaters) { f.y -= dt / 22; f.life -= dt / 1500; }
  G.floaters = G.floaters.filter((f) => f.life > 0);
  frame(t);
  requestAnimationFrame(loop);
}

// ---- input ----
function toGame(ev) {
  const r = canvas.getBoundingClientRect();
  return { x: (ev.clientX - r.left) * (W / r.width), y: (ev.clientY - r.top) * (H / r.height) };
}
function buttonAt(x, y) {
  const names = G.overlay ? ["close"]
    : G.screen === "title" ? ["start", "how", "difficulty"]
    : G.screen === "play" ? ["endTurn", "redraw", "help", "sound"]
    : ["next", "again"];
  return names.find((name) => inRect(x, y, BUTTONS[name])) || null;
}
canvas.addEventListener("mousemove", (ev) => {
  const { x, y } = toGame(ev);
  G.mouse = { x, y };
  G.hoverButton = buttonAt(x, y);
  G.hover = -1;
  if (G.screen === "play" && !G.overlay) {
    const rects = handRects(player.hand.length, true);
    for (let i = rects.length - 1; i >= 0; i--) {
      const r = { ...rects[i], y: rects[i].y - 22 };
      if (inRect(x, y, r)) { G.hover = i; G.selected = i; break; }
    }
  }
  canvas.style.cursor = G.hoverButton || G.hover >= 0 ? "pointer" : "default";
});
canvas.addEventListener("click", (ev) => {
  ensureAudio(); startMusic();
  const { x, y } = toGame(ev);
  const button = buttonAt(x, y);
  if (button) { pressButton(button); return; }
  if (G.screen === "play" && !G.overlay && G.hover >= 0) playerPlay(G.hover);
});

function pressButton(name) {
  ensureAudio(); startMusic();
  if (name === "start") { sfx.turn(); startCampaign(); }
  else if (name === "how" || name === "help") G.overlay = "help";
  else if (name === "close") G.overlay = null;
  else if (name === "difficulty") { G.difficulty = (G.difficulty + 1) % DIFFICULTIES.length; sfx.draw(); }
  else if (name === "endTurn") endPlayerTurn();
  else if (name === "redraw") redrawHand();
  else if (name === "sound") setMuted(!isMuted());
  else if (name === "next") {
    if (G.screen === "win" && !G.finalWin) { G.foeIndex++; startDuel(false); }
    else if (G.screen === "loss") { player.hp = player.maxHp; startDuel(false); player.hp = player.maxHp; }
    else startCampaign();
  } else if (name === "again") { G.screen = "title"; G.overlay = null; }
}

window.addEventListener("keydown", (ev) => {
  ensureAudio();
  const key = ev.key.toLowerCase();
  if (key === "m") { setMuted(!isMuted()); return; }
  if (key === "h") { G.overlay = G.overlay === "help" ? null : "help"; return; }
  if (key === "p" || key === "escape") {
    if (G.screen === "play") G.overlay = G.overlay === "pause" ? null : "pause";
    else G.overlay = null;
    return;
  }
  if (G.overlay) { if (key === "enter" || key === " ") G.overlay = null; return; }
  if (G.screen === "title") {
    if (key === "enter" || key === " ") { startMusic(); startCampaign(); }
    if (key === "d") G.difficulty = (G.difficulty + 1) % DIFFICULTIES.length;
    return;
  }
  if (G.screen === "win" || G.screen === "loss") {
    if (key === "enter" || key === " ") pressButton("next");
    return;
  }
  if (/^[1-7]$/.test(key)) {
    const i = Number(key) - 1;
    if (player.hand[i]) { G.selected = i; playerPlay(i); }
  } else if (key === "arrowleft") G.selected = Math.max(0, G.selected - 1);
  else if (key === "arrowright") G.selected = Math.min(player.hand.length - 1, G.selected + 1);
  else if (key === "enter") playerPlay(G.selected);
  else if (key === " " || key === "e") { ev.preventDefault(); endPlayerTurn(); }
  else if (key === "r") redrawHand();
});

// ---- showcase staging for screenshots (real renders, exact states) ----
function stageShot() {
  if (!shot) return;
  if (shot === "title") { G.screen = "title"; return; }
  startCampaign();
  if (shot === "play") {
    G.foeIndex = 1; startDuel(false);
    foe.hp = 18; foe.block = 5; foe.energy = 2; foe.maxEnergy = 5;
    player.hp = 23; player.block = 6; player.energy = 4; player.maxEnergy = 5;
    G.round = 4; G.score = 1240; G.combo = 1; G.turn = "player"; G.busy = false;
    player.hand = [makeCard(0, "K"), makeCard(1, "9"), makeCard(2, "J"), makeCard(3, "8"), makeCard(0, "7")];
    foe.hand = [makeCard(1, "Q"), makeCard(0, "10"), makeCard(3, "6"), makeCard(2, "5")];
    G.lastPlayed = makeCard(0, "9"); G.lastBy = "you";
    G.suitsThisTurn = { spades: 1 };
    G.log = [
      "Captain Brine: “I've out-sailed storms.”",
      "Captain Brine plays 8♣ — Guard 8 · Hit 2.",
      "Round 4 — your turn. Energy 5.",
      "You play 9♠ — Strike 9 (combo +2).",
      "Glow = strongest play. K♠ is lethal soon!",
    ];
    G.bannerUntil = 0; G.selected = 0; G.hover = 0;
  } else if (shot === "win") {
    G.foeIndex = 2; startDuel(false);
    foe.hp = 0; player.hp = 17; G.score = 4380; G.round = 9; G.finalWin = true;
    G.stats = { played: 31, damage: 96, bestCombo: 3, turns: 14 };
    G.screen = "win"; G.bannerUntil = 0;
  } else if (shot === "loss") {
    G.foeIndex = 1; startDuel(false);
    player.hp = 0; foe.hp = 9; G.score = 1610; G.round = 7; G.finalWin = false;
    G.stats = { played: 19, damage: 41, bestCombo: 2, turns: 7 };
    G.screen = "loss"; G.bannerUntil = 0;
  }
}
stageShot();
requestAnimationFrame(loop);
