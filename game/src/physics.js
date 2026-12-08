// Ball flight only: gravity and bounce for height, friction on the ground, the curve that
// bends a shot in flight, and the goal-line test. Nothing here knows about players.

import { BALL, GOAL, PITCH } from './config.js';

/** Integrate one fixed step of the ball: x/y, height z, and the curve of a live shot. */
export function stepBall(ball, dt) {
  if (ball.shot) {
    ball.shot.t += dt;
    if (ball.shot.t <= BALL.curveWindow) {
      // Bend perpendicular to the shot direction, like a Magnus curve.
      const px = -ball.shot.dirY;
      const py = ball.shot.dirX;
      ball.vx += px * ball.shot.steer * BALL.curveAccel * dt;
      ball.vy += py * ball.shot.steer * BALL.curveAccel * dt;
      // The bend bleeds a little speed, so a curler arrives softer than a rocket.
      const sp = Math.hypot(ball.vx, ball.vy);
      if (sp > 1) {
        const keep = 1 - 0.12 * dt;
        ball.vx *= keep;
        ball.vy *= keep;
      }
    } else {
      ball.shot = null;
    }
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  if (ball.z > 0 || ball.vz !== 0) {
    ball.vz -= BALL.gravity * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      if (Math.abs(ball.vz) > 90) {
        ball.vz = -ball.vz * BALL.bounce;
      } else {
        ball.vz = 0;
      }
    }
  }
  const drag = ball.z > 0 ? BALL.airDrag : BALL.friction;
  const keep = Math.max(0, 1 - drag * dt);
  ball.vx *= keep;
  ball.vy *= keep;
  if (Math.hypot(ball.vx, ball.vy) < 4 && ball.z === 0) {
    ball.vx = 0;
    ball.vy = 0;
  }
}

/**
 * Bounce the ball off the pitch walls. Returns 'goal-home' when it crosses the right line
 * inside the mouth (home scores), 'goal-away' for the left line, or null. The goal mouths
 * are open; everywhere else the ball bounces back into play, arcade style.
 */
export function bounceWalls(ball) {
  const inMouth = ball.y > GOAL.mouthTop && ball.y < GOAL.mouthBottom;
  if (ball.x < PITCH.x0 - GOAL.depth && inMouth) return 'goal-away';
  if (ball.x > PITCH.x1 + GOAL.depth && inMouth) return 'goal-home';
  if (ball.x < PITCH.x0 - GOAL.depth) {
    ball.x = PITCH.x0 - GOAL.depth;
    ball.vx = Math.abs(ball.vx) * 0.55;
  }
  if (ball.x > PITCH.x1 + GOAL.depth) {
    ball.x = PITCH.x1 + GOAL.depth;
    ball.vx = -Math.abs(ball.vx) * 0.55;
  }
  if (ball.y < PITCH.y0) {
    ball.y = PITCH.y0;
    ball.vy = Math.abs(ball.vy) * 0.55;
  }
  if (ball.y > PITCH.y1) {
    ball.y = PITCH.y1;
    ball.vy = -Math.abs(ball.vy) * 0.55;
  }
  return null;
}

/** Deflect the ball off a keeper's gloves: away from goal, with pace killed. */
export function deflectBall(ball, fromX, fromY, power) {
  const dx = ball.x - fromX;
  const dy = ball.y - fromY;
  const len = Math.hypot(dx, dy) || 1;
  ball.vx = (dx / len) * 380 * power + (ball.vx * 0.2);
  ball.vy = (dy / len) * 380 * power + (ball.vy * 0.2);
  ball.vz = 140;
  ball.shot = null;
}

export function ballSpeed(ball) {
  return Math.hypot(ball.vx, ball.vy);
}
