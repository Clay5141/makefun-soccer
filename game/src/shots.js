// The screenshot scenes behind ?shot=kickoff|play|goal|fulltime. Each one plays
// the real match forward from a fresh world for a fixed time, steered by a
// simple autopilot that plays the human's role (chase the ball, pass when
// pressed, shoot in range), so every frame is what a real game looks like and
// the same seed always gives the same frame.
import { EVENTS, STEP } from './config.js';
import { SCREEN_FULLTIME, SCREEN_GOAL, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const SAMPLE = STEP;
const PLAY_SECONDS = 38;
const GOAL_LIMIT_SECONDS = 110;
const FULLTIME_SECONDS = 130;

/** The autopilot's input, shaped like the human input main.js feeds the world. */
function autopilotInput(world) {
  const state = world.state;
  const controlled = state.players[state.controlled];
  const ball = state.ball;
  const pressed = new Set();
  let moveX = 0;
  let moveY = 0;
  if (controlled && ball.owner !== controlled) {
    const dx = ball.x - controlled.x;
    const dy = ball.y - controlled.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d > 18) {
      moveX = dx / d;
      moveY = dy / d;
    }
  } else if (controlled && ball.owner === controlled) {
    // Dribble toward the Foxes' goal; shoot inside the box.
    const goalX = 46 + 1050;
    const goalY = 46 + 340;
    const dx = goalX - controlled.x;
    const dy = goalY - controlled.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d < 250) pressed.add('shoot');
    else {
      moveX = dx / d;
      moveY = dy / d;
    }
  }
  return {
    moveX, moveY, sprint: false, click: null,
    isHeld: (action) => pressed.has(action),
    consumeClick: () => null,
    tick() {},
  };
}

/** Run the world forward for `seconds`, letting the autopilot play the human.
 *  `stopOnGoal` freezes the run the moment a goal goes in (the goal scene);
 *  otherwise play continues through the celebration and the next kickoff. */
function runFor(world, seconds, stopOnGoal = false) {
  let events = EVENTS.NONE;
  const steps = Math.floor(seconds / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    events = world.step(SAMPLE, autopilotInput(world), null);
    if (events & EVENTS.FULLTIME) break;
    if (stopOnGoal && (events & EVENTS.GOAL)) break;
  }
  return events;
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * kickoff: a few seconds in, both teams in shape. play: mid-match, ball live.
 * goal: run until the first goal, then freeze the celebration. fulltime: the
 * whole two minutes, then the result screen.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'play') {
    runFor(world, PLAY_SECONDS);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'goal') {
    let events = EVENTS.NONE;
    for (let t = 0; t < GOAL_LIMIT_SECONDS; t += 1) {
      events = runFor(world, 1, true);
      if (events & EVENTS.GOAL) break;
      if (events & EVENTS.FULLTIME) {
        // No goal all match: restart from kickoff and try once more.
        world.reset();
      }
    }
    return { screen: SCREEN_GOAL };
  }
  if (name === 'fulltime') {
    runFor(world, FULLTIME_SECONDS);
    return { screen: SCREEN_FULLTIME };
  }
  // Kickoff: a fresh world, clock on 2:00, both teams in shape — no sim.
  return { screen: SCREEN_TITLE };
}
