// Boot and the one loop: input is read every frame, the match advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and full time.
//
// ?mode=curve|flow|golden picks the variant. ?seed=N fixes the match. ?shot=cover|play|goal
// (with &mode= and &seed=) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.
import { MATCH_SECONDS, MODES, STEP } from './config.js';
import { createRandom } from './random.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { EVENT_FULLTIME, EVENT_GOAL, EVENT_SAVE, EVENT_SHOT, createMatch } from './match.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const modeParam = params.get('mode');
const modeId = MODES[modeParam] ? modeParam : 'curve';
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const match = createMatch(createRandom(seed), modeId);
const renderer = createRenderer(canvas);
const audio = createAudio();

function runShot(name) {
  const scene = stageShot(name, match);
  let painted = 0;
  function paint() {
    renderer.draw(match.state, scene.screen, scene.ui);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();
  const ui = { aim: { x: 640, y: 360 }, charge: 0, charging: false, steer: 0, best: 0 };

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    audio.click();
    match.resetMatch();
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.whistle(1);
    announce(`Kick off. ${MODES[modeId].name}. Two minutes.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    audio.whistle(3);
    const s = match.state.score;
    announce(`Full time. Volt ${s.home}, Ember ${s.away}.`);
  }

  function handleFrame(frame) {
    if (frame.actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (frame.actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (frame.actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (frame.actions & ACTION_RESTART && screen === SCREEN_OVER) startGame();
  }

  function step(frame) {
    if (screen === SCREEN_TITLE) {
      // Attract mode: the match plays itself behind the title; the clock is pinned so the
      // game is always fresh when the player kicks off.
      match.step(STEP, { move: { x: 0, y: 0 }, aim: { x: 1184, y: 360 }, sprint: false, pass: false, shoot: false, charge: 0, charging: false, steer: 0, actions: 0 });
      match.state.clock = MATCH_SECONDS;
      if (match.state.phase === 'fulltime') match.resetMatch();
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const events = match.step(STEP, frame);
    if (events & EVENT_GOAL) {
      audio.goalCheer();
      announce(match.state.message);
    }
    if (events & EVENT_SHOT) audio.kick(frame.charge);
    if (events & EVENT_SAVE) announce('Saved by the keeper!');
    if (events & EVENT_FULLTIME) endGame();
    audio.setCrowd(match.state.excitement);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const inputFrame = input.takeFrame(Math.min((now - last) / 1000 || STEP, MAX_FRAME));
    ui.aim = inputFrame.aim;
    ui.charge = inputFrame.charge;
    ui.charging = inputFrame.charging;
    ui.steer = input.curveSteer(match.state.ball.x);
    inputFrame.steer = ui.steer;
    handleFrame(inputFrame);
    while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
      step(inputFrame);
      accumulator -= STEP;
      if (screen !== SCREEN_TITLE && screen !== SCREEN_PLAY) break;
    }
    if (screen !== SCREEN_TITLE && screen !== SCREEN_PLAY) accumulator = 0;
    renderer.draw(match.state, screen, ui);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce(`${MODES[modeId].name}. Press Space or click to kick off.`);
  requestAnimationFrame(frame);
}

// For automated playtests and screenshots: the live match, screen and state.
window.__game = {
  match,
  get screen() {
    return document.title;
  },
  state: match.state,
};

if (shot) runShot(shot);
else runGame();
