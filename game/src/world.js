// The match itself: five-a-side soccer on one pitch. Players chase, pass and
// shoot; the ball has real momentum; goals, kickoffs, saves, a two-minute clock
// and a full-time whistle are all in here. The renderer only reads `state`.
import { BALL, EVENTS, FORMATION, GOAL, MATCH_SECONDS, PITCH, PLAYER, STEP, TEAMS } from './config.js';

const FIELD = { left: PITCH.margin, top: PITCH.margin, right: PITCH.margin + PITCH.width, bottom: PITCH.margin + PITCH.height };
const GOAL_TOP = FIELD.top + PITCH.height / 2 - GOAL.halfWidth;
const GOAL_BOTTOM = FIELD.top + PITCH.height / 2 + GOAL.halfWidth;

function clamp(value, min, max) {
  return value < min ? min : value > max ? value : value;
}

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Where a player stands when the ball is elsewhere: their formation spot, pulled toward the ball. */
function homeSpot(player, ball, teamAttacksRight) {
  const spot = FORMATION[player.slot];
  const dir = teamAttacksRight ? 1 : -1;
  const x = FIELD.left + (teamAttacksRight ? spot.x : 1 - spot.x) * PITCH.width;
  const y = FIELD.top + spot.y * PITCH.height;
  const pull = player.slot === 0 ? 0.12 : 0.3;
  return {
    x: x + (ball.x - x) * pull * dir * 0.35,
    y: y + (ball.y - y) * pull,
  };
}

export function createWorld(random) {
  const state = {
    players: [],
    ball: { x: 0, y: 0, vx: 0, vy: 0, z: 0, vz: 0, owner: null, lastTouch: null },
    score: [0, 0],
    clock: MATCH_SECONDS,
    phase: 'kickoff',
    goalBanner: 0,
    goalScorer: null,
    controlled: 3,
    message: '',
    shotClock: 0,
    events: EVENTS.NONE,
  };

  function makePlayers() {
    const players = [];
    for (let team = 0; team < 2; team += 1) {
      for (let slot = 0; slot < 5; slot += 1) {
        players.push({
          team, slot, role: FORMATION[slot].role,
          x: 0, y: 0, vx: 0, vy: 0,
          stamina: 100, facing: TEAMS[team].attacksRight ? 0 : Math.PI,
          hasBall: false, ai: team === 1 || slot !== state.controlled,
          kickCooldown: 0, speedBurst: 0,
        });
      }
    }
    return players;
  }

  function placeForKickoff(kickingTeam) {
    for (const player of state.players) {
      const spot = FORMATION[player.slot];
      const dir = TEAMS[player.team].attacksRight ? 1 : -1;
      const homeX = FIELD.left + (TEAMS[player.team].attacksRight ? spot.x : 1 - spot.x) * PITCH.width;
      const homeY = FIELD.top + spot.y * PITCH.height;
      // The kicking team's forwards start beside the centre spot; the other
      // side stays in its own half.
      let x = homeX;
      let y = homeY;
      if (player.team === kickingTeam && player.role === 'FW') {
        x = FIELD.left + PITCH.width / 2 + dir * (player.slot === 3 ? -26 : 26);
        y = FIELD.top + PITCH.height / 2 + (player.slot === 3 ? -18 : 18);
      }
      if (player.team !== kickingTeam && x > FIELD.left + PITCH.width / 2 - 60 && TEAMS[player.team].attacksRight) x = FIELD.left + PITCH.width / 2 + 70;
      if (player.team !== kickingTeam && x < FIELD.left + PITCH.width / 2 + 60 && !TEAMS[player.team].attacksRight) x = FIELD.left + PITCH.width / 2 - 70;
      player.x = x;
      player.y = y;
      player.vx = 0;
      player.vy = 0;
      player.stamina = Math.min(100, player.stamina + 25);
      player.hasBall = false;
    }
    state.ball.x = FIELD.left + PITCH.width / 2;
    state.ball.y = FIELD.top + PITCH.height / 2;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.z = 0;
    state.ball.vz = 0;
    state.ball.owner = null;
    state.phase = 'play';
  }

  function reset() {
    state.players = makePlayers();
    state.score = [0, 0];
    state.clock = MATCH_SECONDS;
    state.phase = 'kickoff';
    state.goalBanner = 0;
    state.goalScorer = null;
    state.controlled = 3;
    state.message = '';
    state.shotClock = 0;
    state.events = EVENTS.NONE;
    placeForKickoff(0);
  }

  function nearestTeammate(player, aheadOnly) {
    let best = null;
    let bestScore = Infinity;
    for (const mate of state.players) {
      if (mate.team !== player.team || mate === player) continue;
      const d = dist(player, mate);
      let score = d;
      if (aheadOnly) {
        const dir = TEAMS[player.team].attacksRight ? 1 : -1;
        const forward = (mate.x - player.x) * dir;
        score = forward < -20 ? d + 400 : d - forward * 0.4;
      }
      if (score < bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    return best;
  }

  function nearestOpponent(player) {
    let best = null;
    let bestD = Infinity;
    for (const foe of state.players) {
      if (foe.team === player.team) continue;
      const d = dist(player, foe);
      if (d < bestD) {
        bestD = d;
        best = foe;
      }
    }
    return best;
  }

  function passBall(from, target) {
    const dx = target.x - state.ball.x;
    const dy = target.y - state.ball.y;
    const d = Math.hypot(dx, dy) || 1;
    const speed = Math.min(PLAYER.passPower, 320 + d * 0.9);
    state.ball.vx = (dx / d) * speed;
    state.ball.vy = (dy / d) * speed;
    state.ball.owner = null;
    from.hasBall = false;
    from.kickCooldown = 0.35;
    state.ball.lastTouch = from;
    return true;
  }

  function shootBall(from) {
    const goalX = TEAMS[from.team].attacksRight ? FIELD.right : FIELD.left;
    const goalY = FIELD.top + PITCH.height / 2 + random.range(-GOAL.halfWidth * 0.7, GOAL.halfWidth * 0.7);
    const dx = goalX - state.ball.x;
    const dy = goalY - state.ball.y;
    const d = Math.hypot(dx, dy) || 1;
    const power = PLAYER.shotPower * (0.85 + (from.stamina / 100) * 0.3);
    state.ball.vx = (dx / d) * power;
    state.ball.vy = (dy / d) * power;
    state.ball.vz = random.range(140, 260);
    state.ball.owner = null;
    from.hasBall = false;
    from.kickCooldown = 0.5;
    from.stamina = Math.max(0, from.stamina - 12);
    state.ball.lastTouch = from;
    state.shotClock = 0.9;
    return true;
  }

  function tryTackle(player) {
    const carrier = state.ball.owner;
    if (!carrier || carrier.team === player.team) return;
    if (dist(player, carrier) < PLAYER.tackleRange && player.kickCooldown <= 0) {
      // A clean tackle knocks the ball loose toward the tackler's goal.
      const dir = TEAMS[player.team].attacksRight ? 1 : -1;
      state.ball.vx = dir * random.range(180, 320);
      state.ball.vy = random.range(-160, 160);
      state.ball.owner = null;
      carrier.hasBall = false;
      player.kickCooldown = 0.6;
    }
  }

  function steerPlayer(player, tx, ty, dt, sprint) {
    const dx = tx - player.x;
    const dy = ty - player.y;
    const d = Math.hypot(dx, dy);
    if (d < 4) {
      player.vx *= 0.8;
      player.vy *= 0.8;
      return;
    }
    const top = (sprint && player.stamina > 5 ? PLAYER.sprintSpeed : PLAYER.maxSpeed)
      * (0.72 + (player.stamina / 100) * 0.38);
    player.vx += (dx / d) * PLAYER.accel * dt;
    player.vy += (dy / d) * PLAYER.accel * dt;
    const speed = Math.hypot(player.vx, player.vy);
    if (speed > top) {
      player.vx = (player.vx / speed) * top;
      player.vy = (player.vy / speed) * top;
    }
    player.facing = Math.atan2(player.vy, player.vx);
    if (sprint && speed > PLAYER.maxSpeed * 0.9) {
      player.stamina = Math.max(0, player.stamina - PLAYER.staminaDrain * dt);
    }
  }

  function aiDecide(player, dt) {
    const ball = state.ball;
    const myGoalX = TEAMS[player.team].attacksRight ? FIELD.left : FIELD.right;
    const oppGoalX = TEAMS[player.team].attacksRight ? FIELD.right : FIELD.left;
    const goalY = FIELD.top + PITCH.height / 2;
    const ballD = dist(player, ball);
    const isClosest = state.players
      .filter((p) => p.team === player.team && p.role !== 'GK')
      .every((p) => dist(p, ball) >= ballD - 1);

    if (player.role === 'GK') {
      // A keeper who has the ball clears it upfield at once: holding it on
      // the goal line would stall the match.
      if (ball.owner === player) {
        const mate = nearestTeammate(player, true);
        if (mate && player.kickCooldown <= 0) passBall(player, mate);
        else if (player.kickCooldown <= 0) {
          const dir = TEAMS[player.team].attacksRight ? 1 : -1;
          ball.vx = dir * 520;
          ball.vy = random.range(-160, 160);
          ball.owner = null;
          player.hasBall = false;
          player.kickCooldown = 0.5;
        }
        return;
      }
      // The keeper shadows the ball along the goal line and rushes loose balls.
      const tx = myGoalX + (TEAMS[player.team].attacksRight ? 26 : -26);
      const ty = clamp(goalY + (ball.y - goalY) * 0.45, GOAL_TOP + 8, GOAL_BOTTOM - 8);
      if (ball.owner === null && ballD < 170 && Math.abs(ball.x - myGoalX) < 190) {
        steerPlayer(player, ball.x, ball.y, dt, false);
        if (ballD < PLAYER.controlRadius) {
          const mate = nearestTeammate(player, true);
          if (mate) passBall(player, mate);
        }
      } else {
        steerPlayer(player, tx, ty, dt, false);
      }
      return;
    }

    if (ball.owner === player) {
      // With the ball: dribble upfield, pass when pressed, shoot when in range.
      const goalDist = Math.hypot(oppGoalX - player.x, goalY - player.y);
      const presser = nearestOpponent(player);
      const pressD = presser ? dist(player, presser) : 999;
      if (goalDist < 260 && player.kickCooldown <= 0) {
        shootBall(player);
        return;
      }
      if (pressD < 55 && player.kickCooldown <= 0 && random.next() < 0.6) {
        const mate = nearestTeammate(player, true);
        if (mate) {
          passBall(player, mate);
          return;
        }
      }
      const tx = oppGoalX + (TEAMS[player.team].attacksRight ? -70 : 70);
      const ty = clamp(player.y + (goalY - player.y) * 0.25, FIELD.top + 40, FIELD.bottom - 40);
      steerPlayer(player, tx, ty, dt, pressD < 90);
      return;
    }

    if (ball.owner && ball.owner.team === player.team) {
      // Off the ball: spread out to offer a passing lane upfield.
      const spot = homeSpot(player, ball, TEAMS[player.team].attacksRight);
      const dir = TEAMS[player.team].attacksRight ? 1 : -1;
      steerPlayer(player, spot.x + dir * 90, spot.y, dt, false);
      return;
    }

    if (ball.owner === null) {
      // Loose ball: the closest outfielder chases, the rest hold shape.
      if (isClosest) steerPlayer(player, ball.x, ball.y, dt, ballD > 120);
      else {
        const spot = homeSpot(player, ball, TEAMS[player.team].attacksRight);
        steerPlayer(player, spot.x, spot.y, dt, false);
      }
      return;
    }

    // Defending: the closest presses the carrier, the rest drop goal-side.
    if (isClosest) {
      steerPlayer(player, ball.owner.x, ball.owner.y, dt, true);
      tryTackle(player);
    } else {
      const spot = homeSpot(player, ball, TEAMS[player.team].attacksRight);
      const midX = (ball.x + myGoalX) / 2;
      steerPlayer(player, (spot.x + midX) / 2, spot.y, dt, false);
    }
  }

  function humanDecide(player, input, dt, pointer) {
    const ball = state.ball;
    const moving = Math.abs(input.moveX) > 0 || Math.abs(input.moveY) > 0;
    if (moving) {
      const len = Math.hypot(input.moveX, input.moveY) || 1;
      const top = (input.sprint && player.stamina > 5 ? PLAYER.sprintSpeed : PLAYER.maxSpeed)
        * (0.72 + (player.stamina / 100) * 0.38);
      player.vx += (input.moveX / len) * PLAYER.accel * dt;
      player.vy += (input.moveY / len) * PLAYER.accel * dt;
      const speed = Math.hypot(player.vx, player.vy);
      if (speed > top) {
        player.vx = (player.vx / speed) * top;
        player.vy = (player.vy / speed) * top;
      }
      player.facing = Math.atan2(input.moveY, input.moveX);
      if (input.sprint && speed > PLAYER.maxSpeed * 0.9) {
        player.stamina = Math.max(0, player.stamina - PLAYER.staminaDrain * dt);
      }
    } else {
      player.vx *= 0.82;
      player.vy *= 0.82;
    }

    if (player.kickCooldown > 0) return;
    // Pressing X off the ball lunges for a tackle on the carrier.
    if (ball.owner && ball.owner.team !== player.team) {
      if (input.isHeld('pass') && dist(player, ball.owner) < PLAYER.tackleRange + 14) {
        tryTackle(player);
      }
      return;
    }
    if (ball.owner === player) {
      if (input.isHeld('shoot')) {
        shootBall(player);
        return;
      }
      if (input.isHeld('pass')) {
        const mate = nearestTeammate(player, true);
        if (mate) passBall(player, mate);
        return;
      }
      const click = input.consumeClick();
      if (click && pointer) {
        const worldPoint = pointer(click.x, click.y);
        const goalY = FIELD.top + PITCH.height / 2;
        const oppGoalX = TEAMS[player.team].attacksRight ? FIELD.right : FIELD.left;
        const nearGoal = Math.abs(worldPoint.x - oppGoalX) < 130
          && Math.abs(worldPoint.y - goalY) < GOAL.halfWidth + 60;
        if (nearGoal) shootBall(player);
        else {
          // Pass toward the clicked spot: lead the nearest teammate near it.
          let mate = null;
          let bestD = Infinity;
          for (const m of state.players) {
            if (m.team !== player.team || m === player) continue;
            const d = Math.hypot(m.x - worldPoint.x, m.y - worldPoint.y);
            if (d < bestD) {
              bestD = d;
              mate = m;
            }
          }
          if (mate) passBall(player, mate);
        }
      }
    } else if (ball.owner === null && dist(player, ball) < PLAYER.controlRadius + 6) {
      // Stepping onto a loose ball takes it.
    }
  }

  function stepBall(dt) {
    const ball = state.ball;
    if (ball.owner) {
      const carrier = ball.owner;
      const dir = carrier.facing;
      ball.x = carrier.x + Math.cos(dir) * 22;
      ball.y = carrier.y + Math.sin(dir) * 22;
      ball.vx = carrier.vx;
      ball.vy = carrier.vy;
      ball.z = 0;
      return;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.vx *= Math.pow(BALL.friction, dt * 60);
    ball.vy *= Math.pow(BALL.friction, dt * 60);
    if (Math.hypot(ball.vx, ball.vy) < BALL.stopSpeed) {
      ball.vx = 0;
      ball.vy = 0;
    }
    // A shot rises and falls; it lands back on the grass.
    if (ball.z > 0 || ball.vz > 0) {
      ball.z += ball.vz * dt;
      ball.vz -= 900 * dt;
      if (ball.z <= 0) {
        ball.z = 0;
        ball.vz = 0;
      }
    }
    // Walls: the ball stays in except through a goal mouth.
    const inMouth = ball.y > GOAL_TOP && ball.y < GOAL_BOTTOM;
    if (ball.x - BALL.radius < FIELD.left) {
      if (inMouth && ball.z < 30) {
        // Crossed the left goal line: handled by the goal check below.
      } else {
        ball.x = FIELD.left + BALL.radius;
        ball.vx = Math.abs(ball.vx) * 0.6;
      }
    }
    if (ball.x + BALL.radius > FIELD.right) {
      if (inMouth && ball.z < 30) {
        // Crossed the right goal line.
      } else {
        ball.x = FIELD.right - BALL.radius;
        ball.vx = -Math.abs(ball.vx) * 0.6;
      }
    }
    if (ball.y - BALL.radius < FIELD.top) {
      ball.y = FIELD.top + BALL.radius;
      ball.vy = Math.abs(ball.vy) * 0.6;
    }
    if (ball.y + BALL.radius > FIELD.bottom) {
      ball.y = FIELD.bottom - BALL.radius;
      ball.vy = -Math.abs(ball.vy) * 0.6;
    }
  }

  function checkGoal() {
    const ball = state.ball;
    if (ball.owner || ball.z >= 30) return EVENTS.NONE;
    const inMouth = ball.y > GOAL_TOP && ball.y < GOAL_BOTTOM;
    if (!inMouth) return EVENTS.NONE;
    if (ball.x < FIELD.left - 4) {
      // Right-attacking team (Gulls) scored in the left goal.
      state.score[1] += 1;
      return goalScored(1);
    }
    if (ball.x > FIELD.right + 4) {
      state.score[0] += 1;
      return goalScored(0);
    }
    return EVENTS.NONE;
  }

  function goalScored(team) {
    state.goalScorer = team;
    state.goalBanner = 2.6;
    state.phase = 'goal';
    state.events |= EVENTS.GOAL;
    return EVENTS.GOAL;
  }

  function checkPossession() {
    const ball = state.ball;
    if (ball.owner) return;
    if (ball.z > 24) return;
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 420) return;
    let best = null;
    let bestD = Infinity;
    for (const player of state.players) {
      const d = dist(player, ball);
      if (d < bestD) {
        bestD = d;
        best = player;
      }
    }
    if (best && bestD < PLAYER.controlRadius) {
      best.hasBall = true;
      ball.owner = best;
      ball.lastTouch = best;
      // Control switches to the human's nearest outfielder when their team
      // wins it; the keeper is never handed to the human.
      if (best.team === 0 && best.role !== 'GK') state.controlled = best.slot;
      // A keeper parrying a fast shot counts as a save.
      if (best.role === 'GK' && state.shotClock > 0) {
        state.events |= EVENTS.SAVE;
        state.shotClock = 0;
      }
    }
  }

  function separatePlayers(dt) {
    const players = state.players;
    for (let i = 0; i < players.length; i += 1) {
      for (let j = i + 1; j < players.length; j += 1) {
        const a = players[i];
        const b = players[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = PLAYER.radius * 2 - 2;
        if (d > 0.01 && d < min) {
          const push = ((min - d) / 2) * 0.8;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
        }
      }
    }
    for (const player of players) {
      player.x = clamp(player.x, FIELD.left + PLAYER.radius, FIELD.right - PLAYER.radius);
      player.y = clamp(player.y, FIELD.top + PLAYER.radius, FIELD.bottom - PLAYER.radius);
    }
  }

  function step(dt, input, pointer) {
    state.events = EVENTS.NONE;
    if (state.phase === 'fulltime') return EVENTS.NONE;
    if (state.phase === 'goal') {
      state.goalBanner -= dt;
      state.clock = Math.max(0, state.clock - dt * 0.2);
      if (state.goalBanner <= 0) {
        const conceding = state.goalScorer === 0 ? 1 : 0;
        state.phase = 'play';
        placeForKickoff(conceding);
        state.events |= EVENTS.KICKOFF;
      }
      return state.events;
    }

    state.clock -= dt;
    if (state.clock <= 0) {
      state.clock = 0;
      state.phase = 'fulltime';
      state.events |= EVENTS.FULLTIME;
      return state.events;
    }
    if (state.shotClock > 0) state.shotClock -= dt;

    for (const player of state.players) {
      if (player.kickCooldown > 0) player.kickCooldown -= dt;
      if (!player.hasBall) player.stamina = Math.min(100, player.stamina + PLAYER.staminaRegen * dt * 0.4);
      if (player.slot === state.controlled && player.team === 0 && input) {
        humanDecide(player, input, dt, pointer);
      } else {
        aiDecide(player, dt);
      }
      player.x += player.vx * dt;
      player.y += player.vy * dt;
      player.vx *= PLAYER.friction;
      player.vy *= PLAYER.friction;
    }

    separatePlayers(dt);
    stepBall(dt);
    checkPossession();
    const goal = checkGoal();
    if (goal) return state.events;

    // Keep the human on a sensible player: switch to the nearest teammate when
    // the ball changes hands and the current one is far away.
    const controlled = state.players[state.controlled];
    if (controlled && state.ball.owner && state.ball.owner.team === 0 && controlled !== state.ball.owner) {
      if (dist(controlled, state.ball) > 320) {
        let best = state.ball.owner;
        let bestD = dist(best, state.ball);
        for (const mate of state.players) {
          if (mate.team !== 0 || mate.role === 'GK') continue;
          const d = dist(mate, state.ball);
          if (d < bestD) {
            bestD = d;
            best = mate;
          }
        }
        state.controlled = best.slot;
      }
    }
    if (input && input.isHeld('switch')) {
      let best = null;
      let bestD = Infinity;
      for (const mate of state.players) {
        if (mate.team !== 0 || mate.role === 'GK' || mate.slot === state.controlled) continue;
        const d = dist(mate, state.ball);
        if (d < bestD) {
          bestD = d;
          best = mate;
        }
      }
      if (best) state.controlled = best.slot;
    }
    return state.events;
  }

  reset();
  return { state, reset, step, placeForKickoff, FIELD, GOAL_TOP, GOAL_BOTTOM };
}
