// The brains of everyone the player does not control: teammates hold a shape and offer
// passing lanes, opponents press the carrier, and keepers guard their line and dive at
// shots. Every player gets a target point and a sprint flag; match.js does the moving.

import { GOAL, KEEPER, PITCH } from './config.js';
function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

/** Anchor spots for a 5-a-side shape, mirrored per team (home attacks right). */
export function formationSpot(team, role, ballX, ballY, lane = 0) {
  const attack = team === 'home' ? 1 : -1;
  const cx = (PITCH.x0 + PITCH.x1) / 2;
  const cy = (PITCH.y0 + PITCH.y1) / 2;
  const shift = clamp((ballX - cx) / (PITCH.x1 - PITCH.x0), -1, 1) * 90 * attack;
  const yShift = clamp((ballY - cy) / (PITCH.y1 - PITCH.y0), -1, 1) * 40;
  switch (role) {
    case 'GK': return { x: team === 'home' ? PITCH.x0 + 26 : PITCH.x1 - 26, y: cy + (ballY - cy) * 0.28 };
    case 'DF': return { x: cx - 210 * attack + shift * 0.6, y: cy - 110 + yShift + lane * 130 };
    case 'MF': return { x: cx - 40 * attack + shift, y: cy + 120 + yShift };
    case 'FW': return { x: cx + 190 * attack + shift, y: cy - 60 + yShift + lane * 90 };
    default: return { x: cx, y: cy };
  }
}

/**
 * Decide every AI player's target. `controlled` is the player the human drives (skipped).
 * Returns nothing; writes p.tx, p.ty and p.wantSprint on each AI player.
 */
export function updateAI(match, controlled) {
  const { players, ball } = match.state;
  const carrier = ball.owner;
  const ballX = ball.x;
  const ballY = ball.y;
  const homeHasIt = carrier && carrier.team === 'home';

  // Who presses the carrier on each team: the closest outfield player.
  let presserHome = null;
  let presserAway = null;
  let bestHome = Infinity;
  let bestAway = Infinity;
  for (const p of players) {
    if (p.role === 'GK') continue;
    const d = Math.hypot(p.x - ballX, p.y - ballY);
    if (p.team === 'home' && d < bestHome) { bestHome = d; presserHome = p; }
    if (p.team === 'away' && d < bestAway) { bestAway = d; presserAway = p; }
  }

  for (const p of players) {
    if (p === controlled) continue;
    const attack = p.team === 'home' ? 1 : -1;
    const ownGoalX = p.team === 'home' ? PITCH.x0 : PITCH.x1;
    if (p.role === 'GK') {
      const spot = formationSpot(p.team, 'GK', ballX, ballY);
      p.tx = spot.x;
      p.ty = spot.y;
      p.wantSprint = false;
      // A shot flying at this keeper's goal: dive to cut it off, after a beat of reaction.
      // The dive COMMITS to the line the ball was on when the keeper reacted: a shot that
      // bends after that point leaves the keeper diving at the wrong spot.
      if (!ball.shot) p.diveTarget = null;
      if (ball.shot && !ball.owner && ball.shot.t > KEEPER.reaction) {
        const flyingAtMe = (p.team === 'home' && ball.vx < -120) || (p.team === 'away' && ball.vx > 120);
        if (flyingAtMe) {
          if (!p.diveTarget) {
            const t = (ownGoalX - ball.x) / (ball.vx || 1);
            const meetY = t > 0 && t < 0.9 ? ball.y + ball.vy * t : ball.y;
            p.diveTarget = {
              x: ownGoalX + (p.team === 'home' ? 6 : -6),
              y: clamp(meetY, GOAL.mouthTop + 10, GOAL.mouthBottom - 10),
            };
          }
          p.tx = p.diveTarget.x;
          p.ty = p.diveTarget.y;
          p.wantSprint = true;
          p.dive = true;
        } else {
          p.diveTarget = null;
          p.dive = false;
        }
      } else {
        p.dive = false;
      }
      continue;
    }
    p.dive = false;
    const myTeamHasIt = (p.team === 'home') === homeHasIt;
    const presser = p.team === 'home' ? presserHome : presserAway;
    if (!myTeamHasIt && carrier && p === presser) {
      // Press the carrier, aiming a step ahead of them.
      p.tx = ballX + (carrier.vx || 0) * 0.12;
      p.ty = ballY + (carrier.vy || 0) * 0.12;
      p.wantSprint = Math.hypot(p.x - ballX, p.y - ballY) > 90;
    } else if (!myTeamHasIt && !carrier) {
      // Loose ball: the presser chases it, the rest fall back goalside.
      if (p === presser) {
        p.tx = ballX;
        p.ty = ballY;
        p.wantSprint = true;
      } else {
        const spot = formationSpot(p.team, p.role, ballX, ballY, p.lane);
        p.tx = (spot.x + ownGoalX) / 2;
        p.ty = spot.y;
        p.wantSprint = false;
      }
    } else if (myTeamHasIt && carrier === p) {
      // The AI carrier dribbles upfield, away from the nearest opponent.
      let nx = 0;
      let ny = 0;
      for (const o of players) {
        if (o.team === p.team) continue;
        const d = Math.hypot(o.x - p.x, o.y - p.y);
        if (d < 130 && d > 1) {
          nx += (p.x - o.x) / d;
          ny += (p.y - o.y) / d;
        }
      }
      p.tx = p.x + attack * 160 + nx * 90;
      p.ty = p.y + ny * 90;
      p.wantSprint = false;
    } else {
      // Off the ball with possession: hold shape, drift into space.
      const spot = formationSpot(p.team, p.role, ballX, ballY, p.lane);
      p.tx = spot.x;
      p.ty = spot.y;
      p.wantSprint = false;
    }
    p.tx = clamp(p.tx, PITCH.x0 - 10, PITCH.x1 + 10);
    p.ty = clamp(p.ty, PITCH.y0 - 10, PITCH.y1 + 10);
  }
}

/** Keeper burst speed while diving, so a dive visibly beats a normal run. */
export function keeperSpeed(p) {
  return p.dive ? KEEPER.diveSpeed : 235;
}
