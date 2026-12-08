// The match: 5-a-side soccer in the rain. State, possession, passing, the curving shot,
// tackles, keepers, goals, the clock and kickoffs. No drawing and no browser in here:
// step() advances one fixed step and returns what happened as bit flags.

import { BALL, FIELD, GOAL, GOLDEN_SECONDS, KEEPER, MATCH_SECONDS, MODES, PITCH, PLAYER, TEAMS } from './config.js';
import { ballSpeed, bounceWalls, deflectBall, stepBall } from './physics.js';
import { formationSpot, keeperSpeed, updateAI } from './ai.js';

export const EVENT_GOAL = 1;
export const EVENT_FULLTIME = 2;
export const EVENT_SHOT = 4;
export const EVENT_SAVE = 8;
export const EVENT_PASS = 16;
export const EVENT_TACKLE = 32;

const ROLES = ['GK', 'DF', 'DF', 'MF', 'FW'];
const LANES = [0, -1, 1, 0, 0];
const NUMBERS = { home: [1, 2, 5, 8, 9], away: [1, 3, 4, 6, 10] };

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function createMatch(random, modeId) {
  const mode = MODES[modeId] || MODES.curve;
  const players = [];
  for (const team of ['home', 'away']) {
    for (let i = 0; i < 5; i += 1) {
      players.push({
        team, role: ROLES[i], lane: LANES[i], num: NUMBERS[team][i],
        x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0,
        faceX: team === 'home' ? 1 : -1, faceY: 0,
        stamina: PLAYER.staminaMax, wantSprint: false, dive: false,
        controlled: false, stealTimer: 0,
      });
    }
  }
  const ball = { x: 640, y: 360, z: 0, vx: 0, vy: 0, vz: 0, owner: null, shot: null, trail: [], kickTimer: 0 };
  const rain = [];
  for (let i = 0; i < 130; i += 1) {
    rain.push({ x: random.range(0, FIELD.width), y: random.range(0, FIELD.height), len: random.range(10, 22), speed: random.range(520, 760) });
  }
  const state = {
    mode: mode.id,
    players, ball, rain,
    score: { home: 0, away: 0 },
    clock: mode.id === 'golden' ? GOLDEN_SECONDS : MATCH_SECONDS,
    overtime: false,
    phase: 'kickoff',
    phaseTimer: 0.7,
    flow: 0,
    flowTimer: 0,
    passGrace: 0,
    excitement: 0.3,
    stats: { shots: 0, passes: 0, saves: 0, tackles: 0 },
    scorer: null,
    goldenWinner: null,
    message: '',
    messageTimer: 0,
    kickoffTeam: 'home',
    controlled: null,
    selectTimer: 0,
  };

  function placeForKickoff(team) {
    const cx = (PITCH.x0 + PITCH.x1) / 2;
    const cy = (PITCH.y0 + PITCH.y1) / 2;
    for (const p of players) {
      const spot = formationSpot(p.team, p.role, cx, cy, p.lane);
      p.x = spot.x;
      p.y = spot.y;
      p.vx = 0;
      p.vy = 0;
      p.stamina = PLAYER.staminaMax;
      p.stealTimer = 0;
    }
    const kicker = players.find((p) => p.team === team && p.role === 'FW');
    kicker.x = cx - (team === 'home' ? 26 : -26);
    kicker.y = cy;
    ball.x = cx;
    ball.y = cy;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.owner = kicker;
    ball.shot = null;
    ball.trail.length = 0;
    state.kickoffTeam = team;
    state.phase = 'kickoff';
    state.phaseTimer = 0.7;
  }

  function resetMatch() {
    state.score.home = 0;
    state.score.away = 0;
    state.clock = mode.id === 'golden' ? GOLDEN_SECONDS : MATCH_SECONDS;
    state.overtime = false;
    state.flow = 0;
    state.flowTimer = 0;
    state.excitement = 0.3;
    state.stats.shots = 0;
    state.stats.passes = 0;
    state.stats.saves = 0;
    state.stats.tackles = 0;
    state.scorer = null;
    state.goldenWinner = null;
    state.message = '';
    placeForKickoff('home');
  }

  function nearestHomeOutfield() {
    let best = null;
    let bestD = Infinity;
    for (const p of players) {
      if (p.team !== 'home' || p.role === 'GK') continue;
      const d = Math.hypot(p.x - ball.x, p.y - ball.y);
      if (d < bestD) { bestD = d; best = p; }
    }
    return best;
  }

  function pickPassTarget(carrier, aim) {
    const dx = aim.x - ball.x;
    const dy = aim.y - ball.y;
    const len = Math.hypot(dx, dy) || 1;
    const ax = dx / len;
    const ay = dy / len;
    let best = null;
    let bestScore = -Infinity;
    for (const p of players) {
      if (p.team !== carrier.team || p === carrier) continue;
      const px = p.x - ball.x;
      const py = p.y - ball.y;
      const dist = Math.hypot(px, py);
      if (dist < 30) continue;
      const align = (px * ax + py * ay) / (dist || 1);
      const forward = (p.team === 'home' ? px : -px) / (dist || 1);
      // A pass needs room to travel: a five-metre tap just ping-pongs back.
      const spacing = dist < 120 ? -(120 - dist) / 60 : 0;
      let nearestOpp = Infinity;
      for (const o of players) {
        if (o.team === p.team) continue;
        nearestOpp = Math.min(nearestOpp, Math.hypot(o.x - p.x, o.y - p.y));
      }
      const score = align * 2 + forward * 0.7 + Math.min(nearestOpp, 160) / 160 - dist / 900 + spacing;
      if (score > bestScore) { bestScore = score; best = p; }
    }
    return best;
  }

  function doPass(carrier, aim) {
    const target = pickPassTarget(carrier, aim);
    if (!target) return false;
    const leadX = target.x + target.vx * 0.25;
    const leadY = target.y + target.vy * 0.25;
    const dx = leadX - ball.x;
    const dy = leadY - ball.y;
    const dist = Math.hypot(dx, dy) || 1;
    ball.vx = (dx / dist) * BALL.passSpeed;
    ball.vy = (dy / dist) * BALL.passSpeed;
    ball.vz = 0;
    ball.owner = null;
    ball.shot = null;
    ball.kickTimer = 0.3;
    state.stats.passes += 1;
    // First-touch grace: nobody can be tackled for half a second after a pass, so the
    // receiver gets a touch instead of the ball ping-ponging between pressed players.
    state.passGrace = 0.5;
    if (carrier.team === 'home' && mode.id === 'flow') {
      state.flow = Math.min(5, state.flow + 1);
      state.flowTimer = 6;
    }
    return true;
  }

  function doShoot(carrier, aim, charge) {
    const dx = aim.x - ball.x;
    const dy = aim.y - ball.y;
    const len = Math.hypot(dx, dy) || 1;
    let power = 0.35 + 0.65 * charge;
    let speed = BALL.shotMinSpeed + (BALL.shotMaxSpeed - BALL.shotMinSpeed) * power;
    if (mode.id === 'flow' && carrier.team === 'home') speed *= 1 + 0.09 * state.flow;
    if (mode.id === 'golden') {
      const goalX = carrier.team === 'home' ? PITCH.x1 : PITCH.x0;
      if (Math.abs(goalX - ball.x) > 350) speed *= 1.08;
    }
    ball.vx = (dx / len) * speed;
    ball.vy = (dy / len) * speed;
    ball.vz = BALL.shotRise * power;
    ball.owner = null;
    ball.kickTimer = 0.3;
    // An AI strike bends a little on its own, so the keeper cannot read every shot.
    ball.shot = { t: 0, dirX: dx / len, dirY: dy / len, steer: carrier.team === 'away' ? (random.next() - 0.5) * 0.9 : 0, team: carrier.team };
    state.stats.shots += 1;
    state.excitement = Math.min(1, state.excitement + 0.35);
    return true;
  }

  function goalScored(team) {
    state.score[team] += 1;
    state.scorer = team;
    state.excitement = 1;
    state.flow = 0;
    if (state.overtime) state.goldenWinner = team;
    state.phase = 'goal';
    state.phaseTimer = 2.0;
    state.message = team === 'home' ? 'GOAL! VOLT scores!' : 'GOAL! EMBER scores!';
    state.messageTimer = 2.0;
  }

  function movePlayer(p, dt, wantX, wantY, sprint) {
    const speed = p.role === 'GK' ? keeperSpeed(p) : sprint && p.stamina > 1 ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
    const want = Math.hypot(wantX, wantY);
    let tx = 0;
    let ty = 0;
    if (want > 0.01) {
      tx = (wantX / want) * speed;
      ty = (wantY / want) * speed;
    }
    p.vx += (tx - p.vx) * Math.min(1, (PLAYER.accel / speed) * dt);
    p.vy += (ty - p.vy) * Math.min(1, (PLAYER.accel / speed) * dt);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.x = clamp(p.x, PITCH.x0 - 14, PITCH.x1 + 14);
    p.y = clamp(p.y, PITCH.y0 - 14, PITCH.y1 + 14);
    if (Math.hypot(p.vx, p.vy) > 20) {
      const l = Math.hypot(p.vx, p.vy);
      p.faceX = p.vx / l;
      p.faceY = p.vy / l;
    }
    if (sprint && want > 0.01) p.stamina = Math.max(0, p.stamina - PLAYER.staminaDrain * dt);
    else p.stamina = Math.min(PLAYER.staminaMax, p.stamina + PLAYER.staminaRegen * dt * (p.role === 'GK' ? 2 : 1));
  }

  function step(dt, ctl) {
    let events = 0;
    for (const drop of state.rain) {
      drop.y += drop.speed * dt;
      drop.x += drop.speed * 0.22 * dt;
      if (drop.y > FIELD.height) {
        drop.y = -20;
        drop.x = random.range(-40, FIELD.width);
      }
    }
    state.excitement = Math.max(0.3, state.excitement - 0.12 * dt);
    if (state.messageTimer > 0) state.messageTimer -= dt;
    if (state.flowTimer > 0) {
      state.flowTimer -= dt;
      if (state.flowTimer <= 0) state.flow = 0;
    }
    if (state.passGrace > 0) state.passGrace -= dt;

    if (state.phase === 'fulltime') return 0;
    if (state.phase === 'goal') {
      state.phaseTimer -= dt;
      // The ball dies in the net while the crowd jumps: kill its pace and keep it inside.
      ball.vx *= Math.max(0, 1 - 7 * dt);
      ball.vy *= Math.max(0, 1 - 7 * dt);
      stepBall(ball, dt);
      const netLo = state.scorer === 'home' ? PITCH.x1 : PITCH.x0 - GOAL.depth;
      const netHi = state.scorer === 'home' ? PITCH.x1 + GOAL.depth : PITCH.x0;
      ball.x = clamp(ball.x, netLo, netHi);
      ball.y = clamp(ball.y, GOAL.mouthTop + 6, GOAL.mouthBottom - 6);
      if (state.phaseTimer <= 0) {
        if (state.goldenWinner) {
          state.phase = 'fulltime';
          events |= EVENT_FULLTIME;
        } else {
          placeForKickoff(state.scorer === 'home' ? 'away' : 'home');
        }
      }
      return events;
    }
    if (state.phase === 'kickoff') {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) state.phase = 'play';
    }

    // The clock runs only in open play.
    state.clock -= dt;
    if (state.clock <= 0 && state.phase === 'play') {
      if (mode.id === 'golden' && !state.overtime && state.score.home === state.score.away) {
        state.overtime = true;
        state.message = 'GOLDEN GOAL — next goal wins!';
        state.messageTimer = 2.5;
      } else {
        state.phase = 'fulltime';
        return EVENT_FULLTIME;
      }
    }

    // Pick who the human drives: the home outfield player nearest the ball.
    state.selectTimer -= dt;
    if (state.selectTimer <= 0 || !state.controlled) {
      state.selectTimer = 0.25;
      const next = nearestHomeOutfield();
      if (next !== state.controlled) {
        if (state.controlled) state.controlled.controlled = false;
        state.controlled = next;
        if (next) next.controlled = true;
      }
    }
    const controlled = state.controlled;

    updateAI({ state }, controlled);

    // Move the human's player from the input; everyone else chases their AI target.
    for (const p of players) {
      if (p === controlled) {
        const sprint = ctl.sprint && p.stamina > 1;
        movePlayer(p, dt, ctl.move.x, ctl.move.y, sprint);
      } else {
        movePlayer(p, dt, p.tx - p.x, p.ty - p.y, p.wantSprint);
      }
    }

    const carrier = ball.owner;
    if (carrier) {
      // Dribble: the ball rides a step ahead of the carrier, slightly slowed.
      carrier.vx *= 0.94;
      carrier.vy *= 0.94;
      ball.x = carrier.x + carrier.faceX * 16;
      ball.y = carrier.y + carrier.faceY * 16;
      ball.z = 0;
      ball.vx = 0;
      ball.vy = 0;

      // Tackles: a defender glued to the carrier steals it after a short press —
      // never during the first-touch grace after a pass.
      for (const p of players) {
        if (p.team === carrier.team) continue;
        const d = Math.hypot(p.x - ball.x, p.y - ball.y);
        if (d < PLAYER.tackleRadius && state.passGrace <= 0) {
          p.stealTimer += dt;
          if (p.stealTimer * PLAYER.stealPerSecond >= 1) {
            ball.owner = p;
            p.stealTimer = 0;
            state.stats.tackles += 1;
            state.flow = 0;
            events |= EVENT_TACKLE;
            break;
          }
        } else {
          p.stealTimer = 0;
        }
      }

      // The human's pass and shot; the AI carrier passes under pressure and shoots close in.
      if (carrier === controlled) {
        if (ctl.pass && doPass(carrier, ctl.aim)) events |= EVENT_PASS;
        else if (ctl.shoot && doShoot(carrier, ctl.aim, ctl.charge)) events |= EVENT_SHOT;
      } else if (carrier.team === 'away') {
        const goalX = PITCH.x0;
        const distGoal = Math.hypot(goalX - ball.x, 360 - ball.y);
        let pressed = false;
        for (const p of players) {
          if (p.team === 'home' && Math.hypot(p.x - ball.x, p.y - ball.y) < 34) pressed = true;
        }
        // Cornered behind the goal line with no lane: cut the ball back out, don't hug the corner.
        if (ball.x < PITCH.x0 + 70 && Math.abs(ball.y - 360) > 110 && state.passGrace <= 0) {
          if (doPass(carrier, { x: 420, y: 360 })) events |= EVENT_PASS;
        } else if (pressed && state.passGrace <= 0 && random.next() < dt * 0.8) {
          if (doPass(carrier, { x: goalX + 260, y: 360 + random.range(-160, 160) })) events |= EVENT_PASS;
        } else if (distGoal < 330 && random.next() < dt * 0.55) {
          const aim = { x: goalX, y: 360 + random.range(-55, 55) };
          if (doShoot(carrier, aim, random.range(0.45, 0.9))) events |= EVENT_SHOT;
        }
      } else if (carrier.team === 'home') {
        let pressed = false;
        for (const p of players) {
          if (p.team === 'away' && Math.hypot(p.x - ball.x, p.y - ball.y) < 30) pressed = true;
        }
        if (ball.x > PITCH.x1 - 70 && Math.abs(ball.y - 360) > 110 && state.passGrace <= 0) {
          if (doPass(carrier, { x: 860, y: 360 })) events |= EVENT_PASS;
        } else if (pressed && state.passGrace <= 0 && random.next() < dt * 0.9) {
          if (doPass(carrier, { x: PITCH.x1 - 200, y: 360 + random.range(-180, 180) })) events |= EVENT_PASS;
        }
      }
    } else {
      // A loose ball: the first player close enough traps it — never in the first
      // instants after a kick, or the shooter would catch their own shot.
      if (ball.kickTimer > 0) ball.kickTimer -= dt;
      else {
        for (const p of players) {
          if (Math.hypot(p.x - ball.x, p.y - ball.y) < 17 && ball.z < 26) {
            ball.owner = p;
            ball.vx = 0;
            ball.vy = 0;
            ball.vz = 0;
            ball.shot = null;
            if (p.team === 'away') state.flow = 0;
            break;
          }
        }
      }
      if (ball.shot && ball.shot.team === 'home') ball.shot.steer = ctl.steer || 0;
      stepBall(ball, dt);
      const goal = bounceWalls(ball);
      if (goal === 'goal-home') {
        goalScored('home');
        events |= EVENT_GOAL;
        return events;
      }
      if (goal === 'goal-away') {
        goalScored('away');
        events |= EVENT_GOAL;
        return events;
      }
      // Keeper save: gloves on a live shot, close to the ball and low enough.
      if (ball.shot) {
        for (const p of players) {
          if (p.role !== 'GK') continue;
          const defendsLeft = p.team === 'home';
          const flyingAt = (defendsLeft && ball.vx < -120) || (!defendsLeft && ball.vx > 120);
          if (flyingAt && ball.z < 60 && Math.hypot(p.x - ball.x, p.y - ball.y) < KEEPER.saveRadius) {
            deflectBall(ball, p.x, p.y, 1);
            state.stats.saves += 1;
            state.excitement = Math.min(1, state.excitement + 0.25);
            events |= EVENT_SAVE;
            break;
          }
        }
      }
      ball.trail.push({ x: ball.x, y: ball.y });
      if (ball.trail.length > 12) ball.trail.shift();
    }
    return events;
  }

  resetMatch();
  return { state, mode, step, resetMatch, placeForKickoff, doShoot, doPass };
}
