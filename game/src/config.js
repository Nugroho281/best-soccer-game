// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on screen size.
// One visual identity: a night stadium in the rain, one strong accent per mode.

export const FIELD = { width: 1280, height: 720 };

/** The pitch rectangle and the goal mouths on its left/right ends. */
export const PITCH = { x0: 96, y0: 96, x1: 1184, y1: 624 };
export const GOAL = { mouthTop: 288, mouthBottom: 432, depth: 26 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A full match lasts 2 minutes of play; golden mode plays 60 s then golden goal. */
export const MATCH_SECONDS = 120;
export const GOLDEN_SECONDS = 60;

/** The three playable variants. Only one ships as the entry; the mode flag picks it. */
export const MODES = {
  curve: {
    id: 'curve',
    name: 'KNUCKLEBALL RAIN',
    tagline: 'Bend every shot through the storm',
    matchLine: '5-a-side · 2-minute match · bend it past the keeper',
    accent: '#B8FF29',
    accentDark: '#7AB800',
  },
  flow: {
    id: 'flow',
    name: 'FLOW FOOTBALL',
    tagline: 'Pass chains that charge thunder shots',
    matchLine: '5-a-side · 2-minute match · pass chains charge thunder shots',
    accent: '#35E0FF',
    accentDark: '#1899B8',
  },
  golden: {
    id: 'golden',
    name: 'GOLDEN-GOAL RAIN',
    tagline: 'Sixty seconds. Next goal wins.',
    matchLine: '5-a-side · 60-second match · next goal wins',
    accent: '#FFB020',
    accentDark: '#B87A00',
  },
};

export const TEAMS = {
  home: { name: 'VOLT', short: 'VOL', color: '#B8FF29', dark: '#5E8F00', trim: '#0C1F00' },
  away: { name: 'EMBER', short: 'EMB', color: '#FF4D6D', dark: '#A31336', trim: '#2A000A' },
};

export const PLAYER = {
  radius: 13,
  walkSpeed: 235,
  sprintSpeed: 335,
  accel: 2600,
  staminaMax: 100,
  staminaDrain: 34,
  staminaRegen: 22,
  tackleRadius: 20,
  stealPerSecond: 1.4,
};

export const BALL = {
  radius: 8,
  friction: 0.9,
  airDrag: 0.12,
  gravity: 1500,
  bounce: 0.45,
  passSpeed: 540,
  shotMinSpeed: 430,
  shotMaxSpeed: 860,
  shotRise: 300,
  /** Seconds after a shot during which the shooter can bend it in flight. */
  curveWindow: 0.9,
  /** Lateral acceleration per unit of curve steer while bending a shot. */
  curveAccel: 980,
};

export const KEEPER = {
  diveSpeed: 380,
  saveRadius: 26,
  /** Reaction delay after a shot is struck before the keeper commits to a dive. Short:
      the keeper reads the ball early, so a shot that bends late beats the dive. */
  reaction: 0.06,
};

export const PALETTE = {
  backdrop: '#070B16',
  stands: '#0B1020',
  standRoof: '#101830',
  pitchA: '#14602F',
  pitchB: '#0F4E26',
  pitchLine: 'rgba(255,255,255,0.85)',
  rain: 'rgba(180,210,255,0.35)',
  hud: 'rgba(5,10,20,0.72)',
  text: '#F2F6FF',
  muted: '#9AA7C2',
  gold: '#FFD34D',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
