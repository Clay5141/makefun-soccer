// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between four screens: title, play, goal
// celebration and full time.
//
// ?seed=N fixes the match. ?shot=kickoff|play|goal|fulltime (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { EVENTS, MATCH_SECONDS, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_FULLTIME, SCREEN_GOAL, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;
const BEST_KEY = 'golden-boot-derby-best';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, 1.2);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let time = 0;
  let paused = false;

  function announce(message) {
    status.textContent = message;
  }

  function startMatch() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    paused = false;
    audio.unlock();
    audio.whistle(false);
    announce(`Kick off. ${world.state.score[0]}-${world.state.score[1]}. Two minutes on the clock.`);
  }

  function endMatch() {
    screen = SCREEN_FULLTIME;
    audio.whistle(true);
    const [gulls, foxes] = world.state.score;
    if (gulls > best) {
      best = gulls;
      saveBest(best);
    }
    announce(`Full time. Harbor Gulls ${gulls}, Ember Foxes ${foxes}.`);
  }

  // World-space point under a canvas click, for the click-to-pass control.
  function pointerToWorld(cx, cy) {
    const v = renderer.view();
    const fieldW = 1050 + 46 * 2 + 26 * 2 + 30;
    const fieldH = 680 + 46 * 2 + 30;
    const scale = Math.min(v.w / fieldW, v.h / fieldH);
    const ox = (v.w - fieldW * scale) / 2;
    const oy = (v.h - fieldH * scale) / 2;
    return { x: (cx - ox) / scale, y: (cy - oy) / scale };
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    time += elapsed;

    if (input.isHeld(ACTION_MUTE)) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound muted.' : 'Sound on.');
    }

    if (screen === SCREEN_TITLE) {
      if (input.isHeld(ACTION_CONFIRM)) startMatch();
    } else if (screen === SCREEN_PLAY) {
      if (input.isHeld(ACTION_PAUSE)) {
        paused = !paused;
        announce(paused ? 'Paused.' : 'Playing.');
      }
      if (!paused) {
        accumulator += elapsed;
        while (accumulator >= STEP) {
          const events = world.step(STEP, input, pointerToWorld);
          accumulator -= STEP;
          if (events & EVENTS.GOAL) {
            audio.goalCheer();
            screen = SCREEN_GOAL;
            announce(`Goal! ${world.state.score[0]}-${world.state.score[1]}.`);
            break;
          }
          if (events & EVENTS.FULLTIME) {
            endMatch();
            break;
          }
        }
      }
    } else if (screen === SCREEN_GOAL) {
      accumulator += elapsed;
      while (accumulator >= STEP) {
        const events = world.step(STEP, input, pointerToWorld);
        accumulator -= STEP;
        if (events & EVENTS.KICKOFF) {
          screen = SCREEN_PLAY;
          announce('Back under way.');
          break;
        }
        if (events & EVENTS.FULLTIME) {
          endMatch();
          break;
        }
      }
    } else if (screen === SCREEN_FULLTIME) {
      if (input.isHeld(ACTION_RESTART) || input.isHeld(ACTION_CONFIRM)) startMatch();
    }

    // The goal screen is a timed celebration: the world steps itself back to
    // kickoff, and the renderer draws the banner while the phase lasts.
    if (screen === SCREEN_GOAL && world.state.phase !== 'goal') screen = SCREEN_PLAY;
    if (screen === SCREEN_PLAY && world.state.phase === 'fulltime') endMatch();

    renderer.draw(world.state, screen, time);
    input.tick();
  }

  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
