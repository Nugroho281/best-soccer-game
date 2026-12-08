// Keyboard + mouse input, read in logical 1280x720 coordinates. The mouse aims the shot;
// WASD/arrows move; hold SPACE to charge a shot and release to strike; X (or right click)
// passes; SHIFT sprints; P pauses; R restarts after full time; ENTER/click confirms.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_PASS = 4;
export const ACTION_SHOOT = 8;
export const ACTION_RESTART = 16;

export function createInput(canvas) {
  const keys = new Set();
  const mouse = { x: 640, y: 360, down: false };
  let queued = 0;
  let shootReleased = false;
  let shootCharge = 0;
  let passPressed = false;
  let charging = false;
  let chargeTime = 0;

  function toLogical(event) {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / 1280, rect.height / 720);
    const ox = (rect.width - 1280 * scale) / 2;
    const oy = (rect.height - 720 * scale) / 2;
    return {
      x: (event.clientX - rect.left - ox) / scale,
      y: (event.clientY - rect.top - oy) / scale,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === 'Space') {
      charging = true;
      chargeTime = 0;
      event.preventDefault();
    }
    if (event.code === 'Enter' || event.code === 'Space') queued |= ACTION_CONFIRM;
    if (event.code === 'KeyP' || event.code === 'Escape') queued |= ACTION_PAUSE;
    if (event.code === 'KeyX') {
      passPressed = true;
      queued |= ACTION_PASS;
    }
    if (event.code === 'KeyR') queued |= ACTION_RESTART;
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
    if (event.code === 'Space' && charging) {
      charging = false;
      shootReleased = true;
      shootCharge = Math.min(1, chargeTime / 0.9);
    }
  });
  canvas.addEventListener('mousemove', (event) => {
    const p = toLogical(event);
    mouse.x = p.x;
    mouse.y = p.y;
  });
  canvas.addEventListener('mousedown', (event) => {
    const p = toLogical(event);
    mouse.x = p.x;
    mouse.y = p.y;
    if (event.button === 0) {
      mouse.down = true;
      queued |= ACTION_CONFIRM;
    }
    if (event.button === 2) {
      passPressed = true;
      queued |= ACTION_PASS;
    }
  });
  window.addEventListener('mouseup', (event) => {
    if (event.button === 0) mouse.down = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  window.addEventListener('blur', () => {
    keys.clear();
    charging = false;
    mouse.down = false;
  });

  function moveVector() {
    let x = 0;
    let y = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
    if (x !== 0 && y !== 0) {
      const inv = 1 / Math.hypot(x, y);
      x *= inv;
      y *= inv;
    }
    return { x, y };
  }

  return {
    /** -1..1 steer applied to a shot in flight: A/D or mouse offset from the ball. */
    curveSteer(ballX) {
      let steer = 0;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) steer -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) steer += 1;
      if (steer === 0 && mouse.down) steer = Math.max(-1, Math.min(1, (mouse.x - ballX) / 160));
      return steer;
    },
    sprint() {
      return keys.has('ShiftLeft') || keys.has('ShiftRight');
    },
    takeFrame(dt) {
      if (charging) chargeTime += dt;
      const frame = {
        move: moveVector(),
        aim: { x: mouse.x, y: mouse.y },
        actions: queued,
        pass: passPressed,
        shoot: shootReleased,
        charge: shootReleased ? shootCharge : charging ? Math.min(1, chargeTime / 0.9) : 0,
        charging,
      };
      queued = 0;
      passPressed = false;
      shootReleased = false;
      shootCharge = 0;
      return frame;
    },
  };
}
