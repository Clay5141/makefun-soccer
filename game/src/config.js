// Golden Boot Derby: the numbers that shape the match. One pitch, two five-a-side
// teams, a two-minute match. Everything is in pitch units (a 1050 x 680 field)
// so the renderer can scale the same world to any canvas size.
export const PITCH = { width: 1050, height: 680, margin: 46 };
export const GOAL = { halfWidth: 62, depth: 26 };
export const MATCH_SECONDS = 120;
export const STEP = 1 / 60;

// The two clubs. Original names, original kits: the Harbor Gulls in sea blue
// attack left to right; the Ember Foxes in ember orange defend that goal first.
export const TEAMS = [
  { name: 'Harbor Gulls', short: 'GUL', shirt: '#2f7fd0', shorts: '#ffffff', trim: '#bfe0ff', attacksRight: true },
  { name: 'Ember Foxes', short: 'FOX', shirt: '#e8641e', shorts: '#1d2733', trim: '#ffd28a', attacksRight: false },
];

export const PLAYER = {
  radius: 15,
  accel: 1500,
  maxSpeed: 235,
  sprintSpeed: 305,
  friction: 0.86,
  kickPower: 620,
  shotPower: 880,
  passPower: 470,
  staminaDrain: 26,
  staminaRegen: 15,
  tackleRange: 30,
  controlRadius: 26,
};

export const BALL = {
  radius: 9,
  friction: 0.985,
  stopSpeed: 6,
  maxSpeed: 1150,
};

export const SCREENS = { TITLE: 'title', PLAY: 'play', GOAL: 'goal', FULLTIME: 'fulltime' };
export const EVENTS = { NONE: 0, GOAL: 1, FULLTIME: 2, KICKOFF: 4, SAVE: 8 };

// Formation spots, in fractions of the pitch from the team's own goal line.
export const FORMATION = [
  { role: 'GK', x: 0.05, y: 0.5 },
  { role: 'DF', x: 0.28, y: 0.28 },
  { role: 'DF', x: 0.28, y: 0.72 },
  { role: 'FW', x: 0.52, y: 0.3 },
  { role: 'FW', x: 0.52, y: 0.7 },
];
