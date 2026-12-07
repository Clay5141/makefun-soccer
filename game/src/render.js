// Everything the eye sees: the striped pitch with its markings, both goals, the
// two kits, a ball that reads at speed (with a shadow when a shot rises), the
// scoreboard and clock, the goal banner, the title screen and the full-time
// result. All drawn with canvas paths — no images, no fonts from the network.
import { BALL, GOAL, MATCH_SECONDS, PITCH, PLAYER, TEAMS } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_GOAL = 'goal';
export const SCREEN_FULLTIME = 'fulltime';

const STRIPES = ['#3f9e4d', '#379247'];

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function formatClock(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function fit() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(320, Math.floor(rect.width * dpr));
    const h = Math.max(240, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    return { w, h, dpr };
  }

  /** Map a pitch point to canvas pixels; returns the transform for the caller. */
  function view() {
    const { w, h } = fit();
    const fieldW = PITCH.width + PITCH.margin * 2 + GOAL.depth * 2 + 30;
    const fieldH = PITCH.height + PITCH.margin * 2 + 30;
    const scale = Math.min(w / fieldW, h / fieldH);
    const ox = (w - fieldW * scale) / 2;
    const oy = (h - fieldH * scale) / 2;
    return { w, h, scale, ox, oy };
  }

  function drawPitch(v, field) {
    const { scale, ox, oy } = v;
    const X = (x) => ox + x * scale;
    const Y = (y) => oy + y * scale;
    const W = (n) => n * scale;
    // Surround: dark green apron, then the striped grass.
    ctx.fillStyle = '#1d5c2a';
    ctx.fillRect(0, 0, v.w, v.h);
    for (let i = 0; i < 14; i += 1) {
      ctx.fillStyle = STRIPES[i % 2];
      ctx.fillRect(X(field.left + (i * PITCH.width) / 14), Y(field.top), W(PITCH.width / 14) + 1, W(PITCH.height));
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = Math.max(1.5, 2 * scale);
    ctx.strokeRect(X(field.left), Y(field.top), W(PITCH.width), W(PITCH.height));
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(X(field.left + PITCH.width / 2), Y(field.top));
    ctx.lineTo(X(field.left + PITCH.width / 2), Y(field.top + PITCH.height));
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(X(field.left + PITCH.width / 2), Y(field.top + PITCH.height / 2), W(78), 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(X(field.left + PITCH.width / 2), Y(field.top + PITCH.height / 2), W(4), 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes, six-yard boxes and penalty spots, both ends.
    for (const side of [0, 1]) {
      const x0 = side === 0 ? field.left : field.right;
      const dir = side === 0 ? 1 : -1;
      ctx.strokeRect(X(x0 + (dir < 0 ? -150 : 0)), Y(field.top + PITCH.height / 2 - 150), W(150), W(300));
      ctx.strokeRect(X(x0 + (dir < 0 ? -62 : 0)), Y(field.top + PITCH.height / 2 - 96), W(62), W(192));
      ctx.beginPath();
      ctx.arc(X(x0 + dir * 104), Y(field.top + PITCH.height / 2), W(4), 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(X(x0), Y(field.top + PITCH.height / 2), W(62), side === 0 ? -Math.PI / 2 : Math.PI / 2, side === 0 ? Math.PI / 2 : Math.PI * 1.5);
      ctx.stroke();
      // Corner arcs.
      const cx = side === 0 ? field.left : field.right;
      for (const cy of [field.top, field.top + PITCH.height]) {
        ctx.beginPath();
        ctx.arc(X(cx), Y(cy), W(14), 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  function drawGoals(v, field, goalTop, goalBottom) {
    const { scale, ox, oy } = v;
    const X = (x) => ox + x * scale;
    const Y = (y) => oy + y * scale;
    const W = (n) => n * scale;
    for (const side of [0, 1]) {
      const x0 = side === 0 ? field.left : field.right;
      const dir = side === 0 ? -1 : 1;
      // Net box behind the line.
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(X(x0 + (dir < 0 ? -GOAL.depth : 0)), Y(goalTop), W(GOAL.depth), W(goalBottom - goalTop));
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(2, 3 * scale);
      ctx.strokeRect(X(x0 + (dir < 0 ? -GOAL.depth : 0)), Y(goalTop), W(GOAL.depth), W(goalBottom - goalTop));
      // Posts and crossbar.
      ctx.fillStyle = '#f8f8f8';
      ctx.beginPath();
      ctx.arc(X(x0), Y(goalTop), W(6), 0, Math.PI * 2);
      ctx.arc(X(x0), Y(goalBottom), W(6), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(X(x0 - W(3)), Y(goalTop - W(3)), W(6), W(goalBottom - goalTop + 6));
      // Net mesh.
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 4; i += 1) {
        ctx.beginPath();
        ctx.moveTo(X(x0 + (dir * GOAL.depth * i) / 4), Y(goalTop));
        ctx.lineTo(X(x0 + (dir * GOAL.depth * i) / 4), Y(goalBottom));
        ctx.stroke();
      }
    }
  }

  function drawPlayer(v, player, isControlled, isOwner) {
    const { scale, ox, oy } = v;
    const X = (x) => ox + x * scale;
    const Y = (y) => oy + y * scale;
    const W = (n) => n * scale;
    const team = TEAMS[player.team];
    const r = W(PLAYER.radius);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(X(player.x), Y(player.y) + r * 0.9, r * 0.9, r * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();
    // Controlled-player ring.
    if (isControlled) {
      ctx.strokeStyle = '#ffe14d';
      ctx.lineWidth = Math.max(2, 2.5 * scale);
      ctx.beginPath();
      ctx.arc(X(player.x), Y(player.y), r + W(6), 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffe14d';
      ctx.beginPath();
      ctx.moveTo(X(player.x), Y(player.y) - r - W(16));
      ctx.lineTo(X(player.x) - W(7), Y(player.y) - r - W(6));
      ctx.lineTo(X(player.x) + W(7), Y(player.y) - r - W(6));
      ctx.closePath();
      ctx.fill();
    }
    // Body: shirt circle, shorts arc, head.
    ctx.fillStyle = team.shirt;
    ctx.beginPath();
    ctx.arc(X(player.x), Y(player.y), r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = Math.max(1.5, 2 * scale);
    ctx.beginPath();
    ctx.arc(X(player.x), Y(player.y), r, 0, Math.PI * 2);
    ctx.stroke();
    // Direction tick: which way the player faces.
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = Math.max(2, 3 * scale);
    ctx.beginPath();
    ctx.moveTo(X(player.x), Y(player.y));
    ctx.lineTo(X(player.x) + Math.cos(player.facing) * r, Y(player.y) + Math.sin(player.facing) * r);
    ctx.stroke();
    // Shirt number.
    ctx.fillStyle = team.shorts === '#ffffff' ? '#10233a' : '#ffffff';
    ctx.font = `bold ${Math.max(9, Math.round(r * 0.95))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(player.slot + 1), X(player.x), Y(player.y) + 0.5);
    // Ball at the feet reads as a small white dot under the carrier.
    if (isOwner) {
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.arc(X(player.x) + Math.cos(player.facing) * r * 1.15, Y(player.y) + Math.sin(player.facing) * r * 1.15, W(4), 0, Math.PI * 2);
      ctx.fill();
    }
    // Stamina bar under the controlled player.
    if (isControlled) {
      const bw = W(44);
      const bx = X(player.x) - bw / 2;
      const by = Y(player.y) + r + W(8);
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      roundRect(ctx, bx, by, bw, W(5), W(2.5));
      ctx.fill();
      ctx.fillStyle = player.stamina > 30 ? '#7ee787' : '#ffb224';
      roundRect(ctx, bx, by, bw * (player.stamina / 100), W(5), W(2.5));
      ctx.fill();
    }
  }

  function drawBall(v, ball) {
    const { scale, ox, oy } = v;
    const X = (x) => ox + x * scale;
    const Y = (y) => oy + y * scale;
    const W = (n) => n * scale;
    const lift = W(ball.z * 0.45);
    const speed = Math.hypot(ball.vx, ball.vy);
    // Shadow shrinks as the ball rises.
    const shrink = Math.max(0.35, 1 - ball.z / 220);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(X(ball.x), Y(ball.y) + W(BALL.radius) * 0.7, W(BALL.radius) * shrink, W(BALL.radius) * 0.35 * shrink, 0, 0, Math.PI * 2);
    ctx.fill();
    // The ball: white with a dark pentagon and a motion streak at speed.
    if (speed > 500) {
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = W(3);
      ctx.beginPath();
      ctx.moveTo(X(ball.x) - (ball.vx / speed) * W(26), Y(ball.y) - lift - (ball.vy / speed) * W(26));
      ctx.lineTo(X(ball.x), Y(ball.y) - lift);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(X(ball.x), Y(ball.y) - lift, W(BALL.radius), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#222';
    ctx.lineWidth = Math.max(1, 1.2 * scale);
    ctx.beginPath();
    ctx.arc(X(ball.x), Y(ball.y) - lift, W(BALL.radius), 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#222';
    ctx.beginPath();
    ctx.arc(X(ball.x), Y(ball.y) - lift, W(3.4), 0, Math.PI * 2);
    ctx.fill();
  }

  function drawScoreboard(v, state) {
    const { scale, w } = v;
    const bw = Math.min(560, w * 0.62) * 1;
    const bh = 54 * scale * 1.35;
    const bx = (w - bw) / 2;
    const by = 10;
    ctx.fillStyle = 'rgba(8,20,32,0.88)';
    roundRect(ctx, bx, by, bw, bh, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, bx, by, bw, bh, 10);
    ctx.stroke();
    const fs = Math.max(13, Math.round(17 * scale * 1.2));
    ctx.font = `bold ${fs}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const midY = by + bh / 2;
    ctx.fillStyle = TEAMS[0].shirt;
    ctx.fillText(`${TEAMS[0].short}  ${state.score[0]}`, bx + bw * 0.22, midY);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('—', bx + bw * 0.5, midY);
    ctx.fillStyle = TEAMS[1].shirt;
    ctx.fillText(`${state.score[1]}  ${TEAMS[1].short}`, bx + bw * 0.78, midY);
    // Clock sits under the score, readable at a glance.
    ctx.fillStyle = '#ffe14d';
    ctx.font = `bold ${Math.max(12, Math.round(15 * scale * 1.2))}px system-ui, sans-serif`;
    ctx.fillText(`${formatClock(state.clock)}  •  ${state.phase === 'fulltime' ? 'FULL TIME' : '2:00 MATCH'}`, bx + bw * 0.5, by + bh + 16 * scale);
  }

  function drawBanner(v, text, sub) {
    const { w, h } = v;
    ctx.fillStyle = 'rgba(8,20,32,0.82)';
    ctx.fillRect(0, h * 0.36, w, h * 0.2);
    ctx.fillStyle = '#ffe14d';
    ctx.font = `bold ${Math.max(28, Math.round(h * 0.09))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h * 0.43);
    if (sub) {
      ctx.fillStyle = '#ffffff';
      ctx.font = `${Math.max(14, Math.round(h * 0.03))}px system-ui, sans-serif`;
      ctx.fillText(sub, w / 2, h * 0.51);
    }
  }

  function drawTitle(v, state, best) {
    const { w, h } = v;
    ctx.fillStyle = 'rgba(6,16,26,0.72)';
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffe14d';
    ctx.font = `bold ${Math.max(30, Math.round(h * 0.085))}px system-ui, sans-serif`;
    ctx.fillText('GOLDEN BOOT DERBY', w / 2, h * 0.2);
    ctx.fillStyle = '#ffffff';
    ctx.font = `${Math.max(15, Math.round(h * 0.032))}px system-ui, sans-serif`;
    ctx.fillText(`${TEAMS[0].name}  vs  ${TEAMS[1].name}   •   5-a-side   •   2:00 match`, w / 2, h * 0.3);
    ctx.fillStyle = '#bfe0ff';
    ctx.font = `${Math.max(13, Math.round(h * 0.026))}px system-ui, sans-serif`;
    const lines = [
      'Move: WASD or Arrow keys   •   Sprint: Shift (drains stamina)',
      'Pass / tackle: X   •   Shoot: Space   •   Click: pass toward the click, shoot near goal',
      'Switch player: Tab or Q   •   Pause: P   •   Mute: M',
      '',
      'Press ENTER to kick off',
    ];
    lines.forEach((line, i) => ctx.fillText(line, w / 2, h * (0.44 + i * 0.055)));
    if (best > 0) {
      ctx.fillStyle = '#ffe14d';
      ctx.fillText(`Best result: Gulls ${best} — Foxes ?  (your last win is remembered)`, w / 2, h * 0.78);
    }
  }

  function drawFullTime(v, state) {
    const { w, h } = v;
    ctx.fillStyle = 'rgba(6,16,26,0.78)';
    ctx.fillRect(0, 0, w, h);
    const gulls = state.score[0];
    const foxes = state.score[1];
    const result = gulls > foxes ? 'HARBOR GULLS WIN!' : foxes > gulls ? 'EMBER FOXES WIN!' : 'IT IS A DRAW!';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffe14d';
    ctx.font = `bold ${Math.max(30, Math.round(h * 0.08))}px system-ui, sans-serif`;
    ctx.fillText('FULL TIME', w / 2, h * 0.24);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${Math.max(24, Math.round(h * 0.06))}px system-ui, sans-serif`;
    ctx.fillText(result, w / 2, h * 0.36);
    ctx.font = `bold ${Math.max(20, Math.round(h * 0.05))}px system-ui, sans-serif`;
    ctx.fillText(`${TEAMS[0].name}  ${gulls} — ${foxes}  ${TEAMS[1].name}`, w / 2, h * 0.48);
    ctx.fillStyle = '#bfe0ff';
    ctx.font = `${Math.max(14, Math.round(h * 0.028))}px system-ui, sans-serif`;
    ctx.fillText('Press R or ENTER for a rematch', w / 2, h * 0.62);
  }

  function drawCrowd(v, state, time) {
    // A one-row crowd strip along the top and bottom edges that jumps when a
    // goal goes in: cheap, lively, and it sells the goal moment.
    const { w, h, scale } = v;
    const excited = state.phase === 'goal' ? 1 : 0.25;
    const cols = Math.floor(w / 14);
    for (let row = 0; row < 2; row += 1) {
      for (let i = 0; i < cols; i += 1) {
        const seed = Math.sin(i * 12.9898 + row * 78.233) * 43758.5453;
        const frac = seed - Math.floor(seed);
        const bounce = excited * Math.abs(Math.sin(time * 6 + i * 0.7)) * 5;
        const y = row === 0 ? 4 - bounce : h - 12 + bounce * 0.4;
        ctx.fillStyle = `hsl(${Math.floor(frac * 360)}, 65%, ${45 + frac * 25}%)`;
        ctx.beginPath();
        ctx.arc(7 + i * 14, y + 5, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    void scale;
  }

  function draw(state, screen, time) {
    const v = view();
    const field = { left: PITCH.margin, top: PITCH.margin, right: PITCH.margin + PITCH.width, bottom: PITCH.margin + PITCH.height };
    ctx.clearRect(0, 0, v.w, v.h);
    drawPitch(v, field);
    drawGoals(v, field, field.top + PITCH.height / 2 - GOAL.halfWidth, field.top + PITCH.height / 2 + GOAL.halfWidth);
    // Players sorted by y so nearer ones draw on top.
    const players = [...state.players].sort((a, b) => a.y - b.y);
    for (const player of players) {
      const isControlled = player.team === 0 && player.slot === state.controlled;
      drawPlayer(v, player, isControlled, state.ball.owner === player);
    }
    drawBall(v, state.ball);
    drawScoreboard(v, state);
    if (screen === SCREEN_TITLE) drawTitle(v, state, 0);
    if (screen === SCREEN_GOAL || state.phase === 'goal') {
      const scorer = TEAMS[state.goalScorer ?? 0];
      drawBanner(v, 'GOAL!', `${scorer.name} score — ${state.score[0]} : ${state.score[1]}`);
    }
    if (screen === SCREEN_FULLTIME) drawFullTime(v, state);
    drawCrowd(v, state, time);
    // Hint bar during play.
    if (screen === SCREEN_PLAY) {
      ctx.fillStyle = 'rgba(8,20,32,0.65)';
      ctx.font = `${Math.max(11, Math.round(12 * v.scale * 1.2))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('WASD move • Shift sprint • X pass • Space shoot • Click to pass • Tab switch • P pause', v.w / 2, v.h - 26);
    }
    return v;
  }

  return { draw, view, formatClock };
}
