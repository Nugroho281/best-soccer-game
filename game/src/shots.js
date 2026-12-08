// The screenshot scenes behind ?shot=cover|play|goal (with &mode= and &seed=). Each one
// plays the real rules forward from a fresh match, steered by an autopilot that chases the
// ball, passes under pressure and shoots with a bend — so the frame is what a short game
// really looks like, and the same seed always gives the same frame.

import { EVENT_GOAL, EVENT_SHOT } from './match.js';
import { PITCH, STEP } from './config.js';
import { SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const GOAL_X = PITCH.x1;
const GOAL_Y = 360;

/**
 * The steer that bends a live shot: aim at a corner, then bend it back toward the middle
 * of the mouth. The keeper commits to the line the ball was on when they reacted, so a
 * ball that bends after that point crosses somewhere the keeper is not. The bend is
 * strongest when the ball is far from the middle and fades as it comes on target.
 */
function curveSteerFor(ball) {
  if (!ball.shot || Math.abs(ball.vx) < 50) return 0;
  const t = (GOAL_X - ball.x) / ball.vx;
  if (t <= 0 || t > 1.2) return 0;
  const predY = ball.y + ball.vy * t;
  const dir = ball.vx > 0 ? 1 : -1;
  return Math.max(-1, Math.min(1, (GOAL_Y - predY) / 70)) * dir;
}

function neutralCtl() {
  return {
    move: { x: 0, y: 0 }, aim: { x: GOAL_X, y: GOAL_Y }, sprint: false,
    pass: false, shoot: false, charge: 0, charging: false, steer: 0, actions: 0,
  };
}

/** The autopilot's brain: one controller object that keeps its charge state between steps. */
function createAutopilot(match) {
  let chargeTime = 0;
  return function autopilot(dt) {
    const state = match.state;
    const ball = state.ball;
    const me = state.controlled;
    const ctl = neutralCtl();
    if (!me) return ctl;
    ctl.aim = { x: GOAL_X, y: GOAL_Y - 40 };
    // Bend the shot in flight, around the keeper and back toward the mouth.
    ctl.steer = curveSteerFor(ball);
    if (ball.owner === me) {
      const distGoal = Math.hypot(GOAL_X - ball.x, GOAL_Y - ball.y);
      let pressed = false;
      for (const p of state.players) {
        if (p.team === 'away' && Math.hypot(p.x - ball.x, p.y - ball.y) < 28) pressed = true;
      }
      if (pressed && distGoal > 200 && state.passGrace <= 0) {
        ctl.pass = true;
        ctl.aim = { x: GOAL_X - 260, y: GOAL_Y + 120 };
        chargeTime = 0;
        return ctl;
      }
      if (distGoal < 420) {
        if (chargeTime < 0.4) {
          chargeTime += dt;
          ctl.charging = true;
          ctl.charge = Math.min(1, chargeTime / 0.9);
          // Keep dribbling toward goal while winding up: a rooted shooter gets tackled.
          const dx = GOAL_X - me.x;
          const dy = GOAL_Y - me.y;
          const len = Math.hypot(dx, dy) || 1;
          ctl.move = { x: dx / len, y: dy / len };
          return ctl;
        }
        ctl.shoot = true;
        ctl.charge = 0.85;
        ctl.aim = { x: GOAL_X + 10, y: GOAL_Y - 62 };
        chargeTime = 0;
        return ctl;
      }
      // Dribble upfield toward the goal.
      const dx = GOAL_X - me.x;
      const dy = GOAL_Y - me.y;
      const len = Math.hypot(dx, dy) || 1;
      ctl.move = { x: dx / len, y: dy / len };
      ctl.sprint = distGoal > 500;
      chargeTime = 0;
      return ctl;
    }
    // Off the ball: chase it.
    const dx = ball.x - me.x;
    const dy = ball.y - me.y;
    const len = Math.hypot(dx, dy) || 1;
    ctl.move = { x: dx / len, y: dy / len };
    ctl.sprint = len > 160;
    ctl.aim = { x: ball.x, y: ball.y };
    chargeTime = 0;
    return ctl;
  };
}

/**
 * Set `match` to the named scene (cover, play or goal; any other name is cover) and return
 * the screen to draw over it and the live-input view the renderer needs.
 */
export function stageShot(name, match) {
  const pilot = createAutopilot(match);
  const ui = { aim: { x: GOAL_X, y: GOAL_Y }, charge: 0, charging: false, steer: 0, best: 0 };
  match.resetMatch();
  if (name !== 'play' && name !== 'goal') {
    for (let i = 0; i < 1.0 / STEP; i += 1) match.step(STEP, neutralCtl());
    return { screen: SCREEN_TITLE, ui };
  }
  if (name === 'play') {
    for (let i = 0; i < 60 / STEP; i += 1) {
      const events = match.step(STEP, pilot(STEP));
      // Freeze only on OUR curler in flight, not on an opponent's shot.
      if ((events & EVENT_SHOT) && match.state.ball.shot && match.state.ball.shot.team === 'home') {
        // Let the curler fly a beat, then freeze it mid-bend.
        for (let j = 0; j < 0.35 / STEP; j += 1) match.step(STEP, pilot(STEP));
        ui.steer = curveSteerFor(match.state.ball);
        return { screen: SCREEN_PLAY, ui };
      }
      if (match.state.phase === 'fulltime') break;
    }
    return { screen: SCREEN_PLAY, ui };
  }
  // Goal: play until a real goal happens, then sit in the celebration.
  for (let i = 0; i < 150 / STEP; i += 1) {
    const events = match.step(STEP, pilot(STEP));
    if (events & EVENT_GOAL) {
      for (let j = 0; j < 0.9 / STEP; j += 1) match.step(STEP, neutralCtl());
      return { screen: SCREEN_PLAY, ui };
    }
    if (match.state.phase === 'fulltime') break;
  }
  // Set piece fallback: strike from 200 out at each corner until one beats the keeper.
  const corners = [296, 424, 306, 414];
  for (const cornerY of corners) {
    match.placeForKickoff('home');
    match.state.clock = 12;
    const fw = match.state.players.find((p) => p.team === 'home' && p.role === 'FW');
    fw.x = PITCH.x1 - 200;
    fw.y = 360;
    fw.faceX = 1;
    fw.faceY = 0;
    match.state.ball.owner = fw;
    match.state.ball.x = fw.x + 16;
    match.state.ball.y = fw.y;
    match.state.phase = 'play';
    match.doShoot(fw, { x: PITCH.x1 + 10, y: cornerY }, 0.95);
    for (let i = 0; i < 3 / STEP; i += 1) {
      const ctl = neutralCtl();
      ctl.steer = curveSteerFor(match.state.ball);
      const events = match.step(STEP, ctl);
      if (events & EVENT_GOAL) {
        for (let j = 0; j < 0.9 / STEP; j += 1) match.step(STEP, neutralCtl());
        return { screen: SCREEN_PLAY, ui };
      }
      if (match.state.phase !== 'play') break;
    }
  }
  return { screen: SCREEN_PLAY, ui };
}
