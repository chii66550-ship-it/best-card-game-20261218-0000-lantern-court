// render.js — all painting for Lantern Court: the felt table, lanterns,
// portraits, cards (readable rank, suit, cost and effect on every face),
// life bars, score, log, and the title / help / win / loss screens.
// Everything is drawn with canvas paths and text; there are no image assets.

export const W = 1280, H = 720;
const GOLD = "#e8c578", CREAM = "#f7efdc", INK = "#1c2433", MUTED = "#9db8c4";

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, { size = 16, colour = CREAM, align = "left", weight = "", font = "Georgia, serif" } = {}) {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px ${font}`.trim();
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(str, x, y);
}

// Deterministic starfield / felt speckle so screenshots are stable.
function speckle(ctx, seed, count, colour, alpha) {
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  ctx.fillStyle = colour;
  for (let i = 0; i < count; i++) {
    ctx.globalAlpha = alpha * (0.4 + rnd() * 0.6);
    ctx.beginPath();
    ctx.arc(rnd() * W, rnd() * H, 0.8 + rnd() * 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function lantern(ctx, x, y, scale, hue, t, phase) {
  const sway = Math.sin(t / 900 + phase) * 4;
  const flicker = 0.85 + 0.15 * Math.sin(t / 130 + phase * 7);
  ctx.save();
  ctx.translate(x + sway, y);
  ctx.strokeStyle = "rgba(232,197,120,.55)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-sway, -y); ctx.lineTo(0, -34 * scale); ctx.stroke();
  const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 90 * scale);
  glow.addColorStop(0, `rgba(255,190,90,${0.5 * flicker})`);
  glow.addColorStop(1, "rgba(255,190,90,0)");
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, 0, 90 * scale, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = hue;
  roundRect(ctx, -17 * scale, -30 * scale, 34 * scale, 60 * scale, 15 * scale); ctx.fill();
  ctx.fillStyle = `rgba(255,236,190,${0.9 * flicker})`;
  roundRect(ctx, -10 * scale, -22 * scale, 20 * scale, 44 * scale, 10 * scale); ctx.fill();
  ctx.strokeStyle = "rgba(60,35,10,.65)"; ctx.lineWidth = 1.6;
  for (const dx of [-11, 0, 11]) {
    ctx.beginPath(); ctx.moveTo(dx * scale, -29 * scale); ctx.lineTo(dx * scale, 29 * scale); ctx.stroke();
  }
  ctx.fillStyle = "#5a3d16";
  roundRect(ctx, -13 * scale, -38 * scale, 26 * scale, 9 * scale, 3); ctx.fill();
  roundRect(ctx, -13 * scale, 29 * scale, 26 * scale, 9 * scale, 3); ctx.fill();
  ctx.restore();
}

export function drawBackdrop(ctx, t) {
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#0a2233"); bg.addColorStop(0.55, "#0d2f3a"); bg.addColorStop(1, "#081a26");
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  speckle(ctx, 12345, 130, "#cfe6f2", 0.5);
  // The court table: a deep-green felt oval with a gold rim.
  const felt = ctx.createRadialGradient(W / 2, H / 2, 80, W / 2, H / 2, 620);
  felt.addColorStop(0, "#17594a"); felt.addColorStop(0.75, "#11463c"); felt.addColorStop(1, "#0c332c");
  ctx.fillStyle = felt;
  ctx.beginPath(); ctx.ellipse(W / 2, H / 2 + 16, 560, 318, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(W / 2, H / 2 + 16, 560, 318, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = "rgba(232,197,120,.35)"; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.ellipse(W / 2, H / 2 + 16, 528, 290, 0, 0, Math.PI * 2); ctx.stroke();
  speckle(ctx, 777, 240, "#bfe8d8", 0.10);
  // A faint four-suit compass at the table's heart.
  ctx.save();
  ctx.globalAlpha = 0.13; ctx.fillStyle = CREAM;
  ctx.font = "64px Georgia, serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText("♠", W / 2, H / 2 - 52); ctx.fillText("♥", W / 2 + 62, H / 2 + 10);
  ctx.fillText("♦", W / 2, H / 2 + 72); ctx.fillText("♣", W / 2 - 62, H / 2 + 10);
  ctx.restore();
  lantern(ctx, 66, 118, 1, "#c96a2c", t, 0);
  lantern(ctx, 1214, 118, 1, "#c96a2c", t, 2.1);
  lantern(ctx, 52, 560, 0.8, "#8c4a8f", t, 4.2);
  lantern(ctx, 1228, 560, 0.8, "#2c7a8c", t, 1.3);
}

// One readable card face: rank + suit in both corners, a big centre glyph,
// the energy cost in a gold orb, the suit verb, and the printed effect.
export function drawCard(ctx, card, x, y, w, h, { faceDown = false, glow = false, dim = false, selected = false, angle = 0 } = {}) {
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(angle);
  ctx.translate(-w / 2, -h / 2);
  ctx.shadowColor = "rgba(0,0,0,.5)"; ctx.shadowBlur = 12; ctx.shadowOffsetY = 5;
  if (faceDown) {
    const back = ctx.createLinearGradient(0, 0, w, h);
    back.addColorStop(0, "#274b73"); back.addColorStop(1, "#16283f");
    ctx.fillStyle = back; roundRect(ctx, 0, 0, w, h, 10); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2; roundRect(ctx, 5, 5, w - 10, h - 10, 8); ctx.stroke();
    text(ctx, "✦", w / 2, h / 2 - 8, { size: w * 0.34, colour: GOLD, align: "center" });
    text(ctx, "LANTERN", w / 2, h / 2 + w * 0.26, { size: Math.max(8, w * 0.11), colour: GOLD, align: "center", weight: "bold" });
    text(ctx, "COURT", w / 2, h / 2 + w * 0.4, { size: Math.max(8, w * 0.11), colour: GOLD, align: "center", weight: "bold" });
    ctx.restore();
    return;
  }
  const paper = ctx.createLinearGradient(0, 0, 0, h);
  paper.addColorStop(0, "#fdf8ec"); paper.addColorStop(1, "#f0e3c8");
  ctx.fillStyle = paper; roundRect(ctx, 0, 0, w, h, 10); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = selected ? "#ffd76b" : card.suit.colour;
  ctx.lineWidth = selected ? 4 : 2;
  roundRect(ctx, 1.5, 1.5, w - 3, h - 3, 9); ctx.stroke();
  if (glow) {
    ctx.strokeStyle = "rgba(255,215,107,.85)"; ctx.lineWidth = 3;
    roundRect(ctx, -4, -4, w + 8, h + 8, 13); ctx.stroke();
  }
  const c = card.suit.colour;
  const corner = Math.max(15, w * 0.21);
  text(ctx, card.rank, 8, corner * 0.72, { size: corner, colour: c, weight: "bold" });
  text(ctx, card.suit.glyph, 8, corner * 1.55, { size: corner * 0.92, colour: c });
  // Cost orb, top right.
  ctx.fillStyle = "#d99a26";
  ctx.beginPath(); ctx.arc(w - 17, 19, 14, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#8a5c10"; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, String(card.cost), w - 17, 20, { size: 17, colour: "#fff8e6", align: "center", weight: "bold" });
  // Centre glyph and court flourish.
  text(ctx, card.suit.glyph, w / 2, h * 0.42, { size: w * 0.52, colour: c, align: "center" });
  if ("JQKA".includes(card.rank)) {
    text(ctx, card.rank, w / 2, h * 0.42, { size: w * 0.3, colour: "#fdf8ec", align: "center", weight: "bold" });
  }
  text(ctx, card.suit.verb.toUpperCase(), w / 2, h * 0.635, { size: Math.max(10, w * 0.13), colour: c, align: "center", weight: "bold" });
  const lines = wrap(card.effect.text, Math.max(10, Math.floor(w / 7.2)));
  lines.slice(0, 2).forEach((line, i) =>
    text(ctx, line, w / 2, h * (lines.length > 1 ? 0.725 : 0.76) + i * (w * 0.125), { size: Math.max(9.5, w * 0.11), colour: INK, align: "center" }));
  if (card.effect.flourish && w >= 100) {
    text(ctx, card.effect.flourish, w / 2, h * 0.93, { size: 10.5, colour: "#7a5a1e", align: "center", weight: "italic" });
  }
  if (dim) { ctx.fillStyle = "rgba(10,25,35,.26)"; roundRect(ctx, 0, 0, w, h, 10); ctx.fill(); }
  ctx.restore();
}

function wrap(str, max) {
  const words = str.split(" ");
  const lines = []; let line = "";
  for (const word of words) {
    if ((line + " " + word).trim().length > max && line) { lines.push(line); line = word; }
    else line = (line + " " + word).trim();
  }
  if (line) lines.push(line);
  return lines;
}

// Original geometric portraits: a masked medallion per duelist.
export function drawPortrait(ctx, kind, x, y, r, hue) {
  ctx.save();
  ctx.translate(x, y);
  const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.2, 0, 0, r);
  g.addColorStop(0, "#2c4a5e"); g.addColorStop(1, "#12242f");
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = hue;
  if (kind === "mira") {          // wide cartographer's hat + compass rose
    ctx.beginPath(); ctx.ellipse(0, -r * 0.28, r * 0.78, r * 0.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -r * 0.3, r * 0.42, Math.PI, 0); ctx.fill();
    ctx.fillStyle = "#f2d7ae"; ctx.beginPath(); ctx.arc(0, r * 0.12, r * 0.4, 0, Math.PI * 2); ctx.fill();
    text(ctx, "✦", 0, -r * 0.52, { size: r * 0.42, colour: "#fff3d6", align: "center" });
  } else if (kind === "brine") {  // captain's cap, beard of waves
    ctx.beginPath(); ctx.arc(0, -r * 0.22, r * 0.55, Math.PI, 0); ctx.fill();
    ctx.fillRect(-r * 0.62, -r * 0.28, r * 1.24, r * 0.14);
    ctx.fillStyle = "#e8c39a"; ctx.beginPath(); ctx.arc(0, r * 0.05, r * 0.42, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#dfe9ec";
    ctx.beginPath();
    ctx.moveTo(-r * 0.42, r * 0.18);
    for (let i = 0; i <= 6; i++) ctx.lineTo(-r * 0.42 + (i * r * 0.84) / 6, r * (0.55 + (i % 2) * 0.16));
    ctx.lineTo(r * 0.42, r * 0.18); ctx.closePath(); ctx.fill();
    text(ctx, "⚓", 0, -r * 0.48, { size: r * 0.4, colour: "#fff3d6", align: "center" });
  } else if (kind === "keeper") { // hooded keeper with a lantern
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.85);
    ctx.quadraticCurveTo(r * 0.72, -r * 0.3, r * 0.55, r * 0.75);
    ctx.lineTo(-r * 0.55, r * 0.75);
    ctx.quadraticCurveTo(-r * 0.72, -r * 0.3, 0, -r * 0.85);
    ctx.fill();
    ctx.fillStyle = "#1a1426"; ctx.beginPath(); ctx.ellipse(0, -r * 0.05, r * 0.34, r * 0.44, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffd76b";
    ctx.beginPath(); ctx.arc(-r * 0.13, -r * 0.12, r * 0.055, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(r * 0.13, -r * 0.12, r * 0.055, 0, Math.PI * 2); ctx.fill();
    lantern(ctx, r * 0.62, r * 0.42, 0.42, "#b388ff", 0, 0);
  } else {                        // the player: a duelist's circlet
    ctx.fillStyle = "#e8c39a"; ctx.beginPath(); ctx.arc(0, r * 0.08, r * 0.44, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = hue;
    ctx.beginPath(); ctx.arc(0, -r * 0.12, r * 0.5, Math.PI * 1.05, Math.PI * 1.95); ctx.lineTo(r * 0.5, -r * 0.3); ctx.lineTo(-r * 0.5, -r * 0.3); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = r * 0.09;
    ctx.beginPath(); ctx.arc(0, -r * 0.05, r * 0.46, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
    text(ctx, "✦", 0, -r * 0.52, { size: r * 0.36, colour: GOLD, align: "center" });
  }
  // Eyes for the human faces.
  if (kind !== "keeper") {
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.arc(-r * 0.16, r * 0.05, r * 0.045, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(r * 0.16, r * 0.05, r * 0.045, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, r * 0.2, r * 0.16, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  }
  ctx.restore();
}

function lifeBar(ctx, x, y, w, hp, maxHp, colour) {
  ctx.fillStyle = "rgba(0,0,0,.45)"; roundRect(ctx, x, y, w, 17, 8); ctx.fill();
  const frac = Math.max(0, Math.min(1, hp / maxHp));
  const g = ctx.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(0, colour); g.addColorStop(1, "#ffd76b");
  ctx.fillStyle = g;
  if (frac > 0) { roundRect(ctx, x + 2, y + 2, Math.max(13, (w - 4) * frac), 13, 6); ctx.fill(); }
  text(ctx, `♥ ${Math.max(0, hp)} / ${maxHp}`, x + w / 2, y + 9, { size: 13, colour: "#fff8e6", align: "center", weight: "bold" });
}

function energyOrbs(ctx, x, y, energy, maxEnergy) {
  for (let i = 0; i < maxEnergy; i++) {
    ctx.beginPath(); ctx.arc(x + i * 24, y, 9, 0, Math.PI * 2);
    ctx.fillStyle = i < energy ? "#ffb62e" : "rgba(255,255,255,.14)";
    ctx.fill();
    ctx.strokeStyle = i < energy ? "#8a5c10" : "rgba(255,255,255,.3)"; ctx.lineWidth = 1.6; ctx.stroke();
    if (i < energy) text(ctx, "✦", x + i * 24, y + 1, { size: 11, colour: "#fff8e6", align: "center" });
  }
}

// A duelist plate: portrait, name, life total, guard, energy.
export function drawPlate(ctx, side, who, x, y) {
  ctx.fillStyle = "rgba(6,22,32,.78)"; roundRect(ctx, x, y, 292, 104, 14); ctx.fill();
  ctx.strokeStyle = who.active ? "#ffd76b" : "rgba(232,197,120,.45)";
  ctx.lineWidth = who.active ? 3 : 1.6;
  roundRect(ctx, x, y, 292, 104, 14); ctx.stroke();
  drawPortrait(ctx, who.mask, x + 52, y + 52, 42, who.hue);
  text(ctx, who.name, x + 106, y + 24, { size: 19, colour: CREAM, weight: "bold" });
  text(ctx, who.title, x + 106, y + 45, { size: 12.5, colour: MUTED, weight: "italic" });
  lifeBar(ctx, x + 106, y + 56, 168, who.hp, who.maxHp, side === "foe" ? "#c0392b" : "#2e9e6b");
  if (who.block > 0) {
    ctx.fillStyle = "#2c6e9e"; roundRect(ctx, x + 232, y + 78, 52, 20, 9); ctx.fill();
    text(ctx, `🛡 ${who.block}`, x + 258, y + 89, { size: 13, colour: "#eaf6ff", align: "center", weight: "bold" });
  }
  energyOrbs(ctx, x + 116, y + 88, who.energy, who.maxEnergy);
}

export function drawButton(ctx, rect, label, { primary = false, hover = false, disabled = false } = {}) {
  const { x, y, w, h } = rect;
  ctx.save();
  if (disabled) ctx.globalAlpha = 0.45;
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  if (primary) { g.addColorStop(0, hover ? "#f2c14e" : "#e0a92e"); g.addColorStop(1, "#b57e16"); }
  else { g.addColorStop(0, hover ? "#2a4d63" : "#1d3a4d"); g.addColorStop(1, "#12242f"); }
  ctx.fillStyle = g; roundRect(ctx, x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2; roundRect(ctx, x, y, w, h, 12); ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, {
    size: 19, colour: primary ? "#2a1c05" : CREAM, align: "center", weight: "bold",
  });
  ctx.restore();
}

export function panel(ctx, x, y, w, h) {
  ctx.fillStyle = "rgba(6,22,32,.86)"; roundRect(ctx, x, y, w, h, 18); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2.5; roundRect(ctx, x, y, w, h, 18); ctx.stroke();
  ctx.strokeStyle = "rgba(232,197,120,.35)"; ctx.lineWidth = 1;
  roundRect(ctx, x + 7, y + 7, w - 14, h - 14, 13); ctx.stroke();
}

export { text, GOLD, CREAM, INK, MUTED };
