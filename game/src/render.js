// Drawing only: the match state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred. One identity throughout: a night
// stadium in the rain, floodlights, and one strong accent colour from the mode.

import { FIELD, FONT, GOAL, MODES, PALETTE, PITCH, TEAMS } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();
  let confetti = [];
  let confettiKey = '';

  // The crowd: fixed dots in the stands, each with its own jump phase.
  const crowd = [];
  {
    let seed = 1234567;
    const rnd = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    for (let i = 0; i < 520; i += 1) {
      const top = rnd() < 0.5;
      crowd.push({
        x: 20 + rnd() * (FIELD.width - 40),
        y: top ? 10 + rnd() * 62 : FIELD.height - 72 + rnd() * 62,
        r: 2.2 + rnd() * 2.4,
        c: ['#E8ECF5', '#C7D0E4', '#8B98B5', '#FFD34D', '#B8FF29', '#FF4D6D'][Math.floor(rnd() * 6)],
        ph: rnd() * Math.PI * 2,
      });
    }
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, weight) {
    const key = `${size}:${weight || ''}`;
    if (!fonts.has(key)) fonts.set(key, `${weight || ''} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  function drawStands(state, now) {
    context.fillStyle = PALETTE.stands;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Roof line and floodlight masts.
    context.fillStyle = PALETTE.standRoof;
    context.fillRect(0, 0, FIELD.width, 8);
    context.fillRect(0, FIELD.height - 8, FIELD.width, 8);
    const exc = state.excitement;
    for (const dot of crowd) {
      const jump = Math.max(0, Math.sin(now * 9 + dot.ph)) * exc * 7;
      context.fillStyle = dot.c;
      context.globalAlpha = 0.55 + exc * 0.45;
      context.beginPath();
      context.arc(dot.x, dot.y - jump, dot.r, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
    // Floodlight cones from the four corners.
    context.save();
    context.globalCompositeOperation = 'lighter';
    for (const [fx, fy] of [[60, 10], [1220, 10], [60, 710], [1220, 710]]) {
      const g = context.createRadialGradient(fx, fy, 10, fx, fy, 420);
      g.addColorStop(0, 'rgba(255,250,220,0.20)');
      g.addColorStop(1, 'rgba(255,250,220,0)');
      context.fillStyle = g;
      context.fillRect(fx - 420, fy - 420, 840, 840);
    }
    context.restore();
  }

  function drawPitch() {
    const { x0, y0, x1, y1 } = PITCH;
    // Mowing stripes.
    const bands = 12;
    for (let i = 0; i < bands; i += 1) {
      context.fillStyle = i % 2 === 0 ? PALETTE.pitchA : PALETTE.pitchB;
      context.fillRect(x0 + (i * (x1 - x0)) / bands, y0, (x1 - x0) / bands + 1, y1 - y0);
    }
    context.strokeStyle = PALETTE.pitchLine;
    context.lineWidth = 2;
    context.strokeRect(x0, y0, x1 - x0, y1 - y0);
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    // Halfway line and centre circle.
    context.beginPath();
    context.moveTo(cx, y0);
    context.lineTo(cx, y1);
    context.stroke();
    context.beginPath();
    context.arc(cx, cy, 74, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = PALETTE.pitchLine;
    context.beginPath();
    context.arc(cx, cy, 4, 0, Math.PI * 2);
    context.fill();
    // Penalty boxes and arcs, both ends.
    for (const side of [1, -1]) {
      const gx = side === 1 ? x0 : x1;
      const dir = side === 1 ? 1 : -1;
      context.strokeRect(Math.min(gx, gx + dir * 150), cy - 150, 150, 300);
      context.strokeRect(Math.min(gx, gx + dir * 64), cy - 84, 64, 168);
      context.beginPath();
      context.arc(gx + dir * 150, cy, 66, side === 1 ? -0.9 : Math.PI - 0.9, side === 1 ? 0.9 : Math.PI + 0.9);
      context.stroke();
      context.beginPath();
      context.arc(gx + dir * 108, cy, 3.5, 0, Math.PI * 2);
      context.fill();
    }
    // Corner arcs.
    for (const [ccx, ccy, a0] of [[x0, y0, 0], [x1, y0, Math.PI / 2], [x1, y1, Math.PI], [x0, y1, -Math.PI / 2]]) {
      context.beginPath();
      context.arc(ccx, ccy, 16, a0, a0 + Math.PI / 2);
      context.stroke();
    }
  }

  function drawGoals() {
    const { x0, x1 } = PITCH;
    for (const [gx, dir] of [[x0, -1], [x1, 1]]) {
      const netX = gx + dir * GOAL.depth;
      // Net: translucent box with a grid.
      context.fillStyle = 'rgba(255,255,255,0.10)';
      context.fillRect(Math.min(gx, netX), GOAL.mouthTop, GOAL.depth, GOAL.mouthBottom - GOAL.mouthTop);
      context.strokeStyle = 'rgba(255,255,255,0.35)';
      context.lineWidth = 1;
      for (let y = GOAL.mouthTop; y <= GOAL.mouthBottom; y += 12) {
        context.beginPath();
        context.moveTo(Math.min(gx, netX), y);
        context.lineTo(Math.max(gx, netX), y);
        context.stroke();
      }
      for (let x = Math.min(gx, netX); x <= Math.max(gx, netX); x += 10) {
        context.beginPath();
        context.moveTo(x, GOAL.mouthTop);
        context.lineTo(x, GOAL.mouthBottom);
        context.stroke();
      }
      // Posts and bar.
      context.strokeStyle = '#FFFFFF';
      context.lineWidth = 5;
      context.beginPath();
      context.moveTo(gx, GOAL.mouthTop);
      context.lineTo(gx, GOAL.mouthBottom);
      context.stroke();
      context.beginPath();
      context.moveTo(gx, GOAL.mouthTop);
      context.lineTo(netX, GOAL.mouthTop);
      context.stroke();
      context.beginPath();
      context.moveTo(gx, GOAL.mouthBottom);
      context.lineTo(netX, GOAL.mouthBottom);
      context.stroke();
    }
  }

  function drawRain(state) {
    context.strokeStyle = PALETTE.rain;
    context.lineWidth = 1.4;
    context.beginPath();
    for (const drop of state.rain) {
      context.moveTo(drop.x, drop.y);
      context.lineTo(drop.x - drop.len * 0.22, drop.y + drop.len);
    }
    context.stroke();
  }

  function drawPlayers(state, now, accent) {
    const ball = state.ball;
    // The controlled player is drawn last, on top of any opponent marking them.
    const ordered = [...state.players].sort((a, b) => (a.controlled ? 1 : 0) - (b.controlled ? 1 : 0));
    for (const p of ordered) {
      const team = TEAMS[p.team];
      // Shadow.
      context.fillStyle = 'rgba(0,0,0,0.35)';
      context.beginPath();
      context.ellipse(p.x, p.y + 12, 14, 5, 0, 0, Math.PI * 2);
      context.fill();
      // Body.
      context.fillStyle = team.color;
      context.beginPath();
      context.arc(p.x, p.y, 13, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = team.dark;
      context.beginPath();
      context.arc(p.x, p.y, 13, 0, Math.PI * 2);
      context.lineWidth = 2.5;
      context.strokeStyle = team.dark;
      context.stroke();
      // Number.
      text(String(p.num), p.x, p.y + 4.5, 12, team.trim, 'center', '700');
      // Facing tick.
      context.strokeStyle = team.trim;
      context.lineWidth = 2.5;
      context.beginPath();
      context.moveTo(p.x + p.faceX * 13, p.y + p.faceY * 13);
      context.lineTo(p.x + p.faceX * 19, p.y + p.faceY * 19);
      context.stroke();
      // Keeper gloves.
      if (p.role === 'GK') {
        context.fillStyle = '#FFFFFF';
        context.beginPath();
        context.arc(p.x - 5, p.y - 14, 3.4, 0, Math.PI * 2);
        context.arc(p.x + 5, p.y - 14, 3.4, 0, Math.PI * 2);
        context.fill();
      }
      if (p.controlled) {
        const pulse = 2 + Math.sin(now * 5) * 1.2;
        context.strokeStyle = accent;
        context.lineWidth = 3;
        context.beginPath();
        context.arc(p.x, p.y, 19 + pulse, 0, Math.PI * 2);
        context.stroke();
        // Stamina bar above the controlled player.
        const w = 40;
        context.fillStyle = 'rgba(0,0,0,0.55)';
        context.fillRect(p.x - w / 2, p.y - 32, w, 5);
        context.fillStyle = p.stamina > 30 ? accent : '#FF5A5A';
        context.fillRect(p.x - w / 2, p.y - 32, (w * p.stamina) / 100, 5);
      }
    }
    // Ball trail, then the ball with its height shadow.
    if (!ball.owner) {
      context.fillStyle = 'rgba(255,255,255,0.25)';
      for (let i = 0; i < ball.trail.length; i += 1) {
        const t = ball.trail[i];
        const a = (i / ball.trail.length) * 0.5;
        context.globalAlpha = a;
        context.beginPath();
        context.arc(t.x, t.y, 4 + i * 0.25, 0, Math.PI * 2);
        context.fill();
      }
      context.globalAlpha = 1;
    }
    const shadowScale = clamp(1 - ball.z / 260, 0.45, 1);
    context.fillStyle = 'rgba(0,0,0,0.4)';
    context.beginPath();
    context.ellipse(ball.x, ball.y + 8, 9 * shadowScale, 3.6 * shadowScale, 0, 0, Math.PI * 2);
    context.fill();
    const by = ball.y - ball.z;
    context.fillStyle = '#FFFFFF';
    context.beginPath();
    context.arc(ball.x, by, 8, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#1B2436';
    context.beginPath();
    context.arc(ball.x, by, 3, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = 'rgba(27,36,54,0.7)';
    context.lineWidth = 1.2;
    context.beginPath();
    context.arc(ball.x, by, 5.6, 0.4, 2.2);
    context.stroke();
  }

  function drawAim(state, ui, accent) {
    const ball = state.ball;
    if (state.phase !== 'play' || !ball.owner || ball.owner.team !== 'home' || !ball.owner.controlled) return;
    const ax = ui.aim.x;
    const ay = ui.aim.y;
    const dx = ax - ball.x;
    const dy = ay - ball.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    // Dashed aim line.
    context.strokeStyle = accent;
    context.lineWidth = 2;
    context.setLineDash([8, 7]);
    context.beginPath();
    context.moveTo(ball.x + ux * 22, ball.y + uy * 22);
    context.lineTo(ball.x + ux * 130, ball.y + uy * 130);
    context.stroke();
    context.setLineDash([]);
    // Curve preview: the bend the shot will take if steered now.
    if (state.mode === 'curve') {
      const steer = ui.steer || 0;
      const bend = steer * 90;
      const mx = ball.x + ux * 130 - uy * bend * 0.5;
      const my = ball.y + uy * 130 + ux * bend * 0.5;
      const ex = ball.x + ux * 230 - uy * bend;
      const ey = ball.y + uy * 230 + ux * bend;
      context.strokeStyle = 'rgba(255,255,255,0.75)';
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(ball.x + ux * 130, ball.y + uy * 130);
      context.quadraticCurveTo(mx, my, ex, ey);
      context.stroke();
      context.fillStyle = '#FFFFFF';
      context.beginPath();
      context.arc(ex, ey, 3.5, 0, Math.PI * 2);
      context.fill();
    }
    // Charge bar while winding up a shot.
    if (ui.charging || ui.charge > 0) {
      const w = 120;
      const x = ball.x - w / 2;
      const y = ball.y - 52;
      context.fillStyle = 'rgba(0,0,0,0.6)';
      roundRect(x, y, w, 10, 5);
      context.fill();
      context.fillStyle = ui.charge > 0.66 ? '#FF5A5A' : accent;
      roundRect(x, y, w * clamp(ui.charge, 0, 1), 10, 5);
      context.fill();
      text('POWER', ball.x, y - 6, 11, '#FFFFFF', 'center', '700');
    }
  }

  function clockText(state) {
    if (state.overtime) return 'GG';
    const s = Math.max(0, Math.ceil(state.clock));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  function drawHud(state, ui, accent) {
    const mode = MODES[state.mode];
    // Scoreboard pill.
    const w = 430;
    const x = (FIELD.width - w) / 2;
    context.fillStyle = PALETTE.hud;
    roundRect(x, 14, w, 52, 12);
    context.fill();
    context.fillStyle = TEAMS.home.color;
    context.fillRect(x + 12, 26, 10, 28);
    context.fillStyle = TEAMS.away.color;
    context.fillRect(x + w - 22, 26, 10, 28);
    text('VOL', x + 34, 48, 22, '#FFFFFF', 'left', '800');
    text(String(state.score.home), x + 128, 50, 30, '#FFFFFF', 'center', '800');
    text('–', x + w / 2, 50, 26, PALETTE.muted, 'center', '700');
    text(String(state.score.away), x + w - 128, 50, 30, '#FFFFFF', 'center', '800');
    text('EMB', x + w - 34, 48, 22, '#FFFFFF', 'right', '800');
    text(clockText(state), x + w / 2, 30, 15, state.overtime ? PALETTE.gold : PALETTE.muted, 'center', '700');
    // Mode tag under the scoreboard.
    text(mode.name, FIELD.width / 2, 84, 13, accent, 'center', '800');
    // FLOW meter.
    if (state.mode === 'flow' && state.flow > 0) {
      const label = `FLOW x${state.flow}`;
      text(label, FIELD.width / 2, 108, 20, accent, 'center', '800');
    }
    if (state.overtime) {
      text('GOLDEN GOAL — NEXT GOAL WINS', FIELD.width / 2, 108, 18, PALETTE.gold, 'center', '800');
    }
    // Stamina readout, bottom left.
    const p = state.controlled;
    if (p) {
      text('SPRINT', 24, FIELD.height - 52, 12, PALETTE.muted, 'left', '700');
      context.fillStyle = 'rgba(0,0,0,0.55)';
      roundRect(24, FIELD.height - 46, 150, 9, 4);
      context.fill();
      context.fillStyle = p.stamina > 30 ? accent : '#FF5A5A';
      roundRect(24, FIELD.height - 46, 150 * clamp(p.stamina / 100, 0, 1), 9, 4);
      context.fill();
    }
    // Controls hint, bottom right.
    text('WASD move · mouse aim · hold SPACE shoot, steer it in flight · X pass · SHIFT sprint', FIELD.width - 24, FIELD.height - 24, 13, 'rgba(242,246,255,0.75)', 'right');
  }

  function drawGoalBurst(state, now) {
    const key = `${state.scorer}:${state.score.home}:${state.score.away}`;
    if (key !== confettiKey) {
      confettiKey = key;
      confetti = [];
      let seed = 987654;
      const rnd = () => {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        return seed / 0x7fffffff;
      };
      for (let i = 0; i < 140; i += 1) {
        confetti.push({
          x: 200 + rnd() * 880, y: -20 - rnd() * 160, vy: 120 + rnd() * 160,
          c: [TEAMS.home.color, TEAMS.away.color, '#FFFFFF', PALETTE.gold][Math.floor(rnd() * 4)],
          s: 4 + rnd() * 5, ph: rnd() * Math.PI * 2,
        });
      }
    }
    for (const c of confetti) {
      c.y += c.vy * 0.016;
      c.x += Math.sin(now * 3 + c.ph) * 1.2;
      if (c.y > FIELD.height + 10) c.y = -10;
      context.fillStyle = c.c;
      context.fillRect(c.x, c.y, c.s, c.s * 0.6);
    }
    // Big GOAL banner.
    context.fillStyle = 'rgba(5,10,20,0.55)';
    context.fillRect(0, 250, FIELD.width, 150);
    const accent = MODES[state.mode].accent;
    text('GOAL!', FIELD.width / 2, 350, 92, accent, 'center', '900');
    text(state.message, FIELD.width / 2, 392, 26, '#FFFFFF', 'center', '700');
    text(`${TEAMS.home.short} ${state.score.home} – ${state.score.away} ${TEAMS.away.short}`, FIELD.width / 2, 428, 22, PALETTE.muted, 'center', '700');
  }

  function drawPanel(title, lines, prompt, accent) {
    const w = 640;
    const h = 150 + lines.length * 34 + 60;
    const x = (FIELD.width - w) / 2;
    const y = (FIELD.height - h) / 2;
    context.fillStyle = 'rgba(5,10,20,0.88)';
    roundRect(x, y, w, h, 16);
    context.fill();
    context.strokeStyle = accent;
    context.lineWidth = 2;
    roundRect(x, y, w, h, 16);
    context.stroke();
    text(title, FIELD.width / 2, y + 74, 44, '#FFFFFF', 'center', '900');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, y + 122 + i * 34, 20, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + h - 30, 20, accent, 'center', '700');
  }

  /** Paint one frame. `ui` carries the live input (aim, charge, steer) and the best result. */
  function draw(state, screen, ui) {
    const now = performance.now() / 1000;
    const accent = MODES[state.mode].accent;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawStands(state, now);
    drawPitch();
    drawGoals();
    drawPlayers(state, now, accent);
    drawRain(state);
    if (screen === SCREEN_TITLE) {
      drawHud(state, ui, accent);
      const mode = MODES[state.mode];
      drawPanel(mode.name, [mode.tagline, mode.matchLine, 'Move WASD · aim with the mouse', 'Hold SPACE to shoot — steer it in flight · X passes · SHIFT sprints'], 'Press SPACE or click to kick off', accent);
      return;
    }
    drawAim(state, ui, accent);
    drawHud(state, ui, accent);
    if (state.phase === 'goal') drawGoalBurst(state, now);
    else if (state.messageTimer > 0 && state.message && state.phase === 'play') {
      text(state.message, FIELD.width / 2, 150, 26, PALETTE.gold, 'center', '800');
    }
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The rain keeps falling. The match waits.'], 'Press P to resume', accent);
    } else if (screen === SCREEN_OVER) {
      const home = state.score.home;
      const away = state.score.away;
      const result = home > away ? 'VOLT WIN THE NIGHT' : away > home ? 'EMBER WIN THE NIGHT' : 'A RAINY DRAW';
      drawPanel('FULL TIME', [result, `${TEAMS.home.name} ${home} – ${away} ${TEAMS.away.name}`, `Shots ${state.stats.shots} · Passes ${state.stats.passes} · Saves ${state.stats.saves} · Tackles ${state.stats.tackles}`], 'Press R to play again', accent);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
