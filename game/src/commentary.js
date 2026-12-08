// Live commentary: a broadcast voice that narrates the match as it happens.
// match.js reports moments (goals, saves, skills, surges); this module turns
// them into ticker lines with the players' names, the clock and the score,
// and fills quiet spells with attack-building and pressure lines. Pure logic
// driven by the match RNG, so playtests replay the same script every run.
import { PITCH, TEAMS, TUNING } from './config.js';
import { rngPick } from './rng.js';

export function createCommentary() {
  return {
    current: '',
    currentT: 0,        // seconds the current line stays on the ticker
    history: [],        // { minute, kind, text } newest last, capped
    quietT: 0,          // time since the last spoken line
    attackLatch: [0, 0],// per-team cooldown so "attack building" does not spam
    lastKind: '',
  };
}

function minuteOf(state) {
  return Math.min(90, Math.floor(state.time));
}

function nameOf(state, team) {
  return TEAMS[state.teams[team]].name;
}

function shortOf(state, team) {
  return TEAMS[state.teams[team]].short;
}

function scoreText(state) {
  return `${state.score[0]}–${state.score[1]}`;
}

function speak(state, kind, text, holdSeconds = 3.4) {
  const c = state.commentary;
  c.current = text;
  c.currentT = holdSeconds;
  c.quietT = 0;
  c.lastKind = kind;
  c.history.push({ minute: minuteOf(state), kind, text });
  if (c.history.length > 48) c.history.shift();
}

// One commentary beat. `data` carries the actors: { player, team, scorer... }.
export function commentaryOn(state, kind, data = {}) {
  const rng = state.rng;
  const team = data.team ?? 0;
  const opp = 1 - team;
  const p = data.player ? data.player.name : '';
  const min = minuteOf(state);
  switch (kind) {
    case 'kickoff':
      speak(state, kind, rngPick(rng, [
        `Under way at ${data.stadium || 'the stadium'} — ${nameOf(state, 0)} against ${nameOf(state, 1)}.`,
        `The whistle goes and we are off. Ninety seconds to settle this one.`,
        `${nameOf(state, 0)} get us started. The crowd is already on its feet.`,
      ]));
      break;
    case 'goal': {
      const scorer = data.scorer ? data.scorer.name : p;
      const assist = data.assist ? `, set up by ${data.assist.name}` : '';
      const lead = state.score[team] > state.score[opp];
      const level = state.score[0] === state.score[1];
      speak(state, kind, rngPick(rng, [
        `GOAL! ${scorer} scores for ${nameOf(state, team)}${assist} — ${scoreText(state)}!`,
        `${scorer} finds the net${assist}! ${nameOf(state, team)} ${level ? 'are level' : lead ? 'take the lead' : 'pull one back'}, ${scoreText(state)}.`,
        `It's in! ${scorer} finishes it${assist} and the ${shortOf(state, team)} end erupts — ${scoreText(state)}.`,
      ]), 4.2);
      break;
    }
    case 'lateGoal':
      speak(state, kind, rngPick(rng, [
        `STOPPAGE TIME! ${data.scorer ? data.scorer.name : p} has done it at the death — ${scoreText(state)}! Unbelievable scenes!`,
        `In the ${min}th minute! ${nameOf(state, team)} snatch it late, ${scoreText(state)} — the crowd goes wild!`,
      ]), 4.6);
      break;
    case 'save': {
      const gk = data.player ? data.player.name : 'The keeper';
      speak(state, kind, rngPick(rng, [
        `${gk} saves it! What a stop — ${nameOf(state, team)} survive.`,
        `Brilliant from ${gk}! That was heading for the corner.`,
        `${gk} gets a strong hand to it and ${nameOf(state, opp)} are denied.`,
      ]));
      break;
    }
    case 'post':
      speak(state, kind, rngPick(rng, [
        `Off the post! So close for ${nameOf(state, team)} — inches away.`,
        `It rattles the woodwork! ${nameOf(state, team)} cannot believe it.`,
      ]));
      break;
    case 'skill': {
      const cap = data.player ? data.player.name : 'The captain';
      const lines = {
        'blaze-dash': [
          `${cap} ignites the Blaze Dash — fire on the pitch and ${nameOf(state, team)} are flying!`,
          `Blaze Dash from ${cap}! The defence is backing off the flames.`,
        ],
        'tidal-surge': [
          `${cap} rides the Tidal Surge straight through the challenge!`,
          `Tidal Surge! ${cap} shrugs off the tackle like it was nothing.`,
        ],
        'gale-cross': [
          `${cap} switches it with the Gale Cross — one ball, whole pitch, gone!`,
          `Gale Cross from ${cap}! The far flank is wide open.`,
        ],
        'stone-wall': [
          `${cap} raises the Stone Wall — ${nameOf(state, team)} are not moving.`,
          `Stone Wall! Every ${shortOf(state, team)} shirt near ${cap} stands taller.`,
        ],
      };
      speak(state, kind, rngPick(rng, lines[data.skillId] || [`${cap} unleashes the captain skill!`]));
      break;
    }
    case 'starMove':
      speak(state, kind, rngPick(rng, [
        `RAINBOW FLICK! ${p} lifts it clean over the defender — outrageous!`,
        `${p} flicks it over the top and is gone. The crowd cannot believe it!`,
        `Pure street football from ${p} — the defender is still turning around!`,
      ]), 3.6);
      break;
    case 'rabona':
      speak(state, kind, rngPick(rng, [
        `RABONA! ${p} wraps the standing leg and bends it — audacious!`,
        `${p} with the rabona! That is showboating of the highest order!`,
      ]), 3.6);
      break;
    case 'emberStrike':
      speak(state, kind, rngPick(rng, [
        `EMBER STRIKE! ${p} lets fly and the whole stadium rises!`,
        `The momentum boils over — ${p} with the Ember Strike!`,
      ]), 3.8);
      break;
    case 'surge':
      speak(state, kind, rngPick(rng, [
        `${nameOf(state, team)} are surging — pass after pass, the crowd rises with every touch!`,
        `The momentum is all ${shortOf(state, team)} now. ${nameOf(state, opp)} cannot get out.`,
      ]));
      break;
    case 'tackle':
      speak(state, kind, rngPick(rng, [
        `${p} wins it back for ${nameOf(state, team)} — clean, strong, and the attack flips.`,
        `Great challenge from ${p}! Possession turns over.`,
      ]));
      break;
    case 'intercept':
      speak(state, kind, rngPick(rng, [
        `${p} reads it all the way — intercepted! ${nameOf(state, team)} break.`,
        `Cut out by ${p}! ${nameOf(state, opp)} gave that one away.`,
      ]));
      break;
    case 'attack': {
      const carrier = data.player ? data.player.name : nameOf(state, team);
      speak(state, kind, rngPick(rng, [
        `${carrier} drives at the ${shortOf(state, opp)} defence — the crowd rises!`,
        `${nameOf(state, team)} pour forward, ${carrier} leading the charge.`,
        `${carrier} has space to run into... ${nameOf(state, opp)} are scrambling back.`,
      ]), 2.8);
      break;
    }
    case 'pressure':
      speak(state, kind, rngPick(rng, [
        `${nameOf(state, team)} are camped in the final third. Something has to give.`,
        `Wave after wave from ${nameOf(state, team)} — ${nameOf(state, opp)} are hanging on.`,
      ]), 3.0);
      break;
    case 'laneRead':
      speak(state, kind, `${nameOf(state, team)} have read the ${data.laneName || 'flank'} — that lane is covered now.`);
      break;
    case 'corner':
      speak(state, kind, rngPick(rng, [
        `Corner for ${nameOf(state, team)}. Bodies in the box, the crowd holds its breath.`,
        `${nameOf(state, team)} win a corner — a chance to load the area.`,
      ]));
      break;
    case 'halftime':
      speak(state, kind, rngPick(rng, [
        `Half time: ${nameOf(state, 0)} ${scoreText(state)} ${nameOf(state, 1)}. ${data.note || 'Everything still to play for.'}`,
        `The whistle goes for half time at ${scoreText(state)}. ${data.note || 'A fascinating second half awaits.'}`,
      ]), 4.0);
      break;
    case 'fulltime':
      speak(state, kind, data.winner < 0
        ? `Full time, ${scoreText(state)} — honours even after a breathless ninety seconds.`
        : `FULL TIME! ${nameOf(state, data.winner)} win it ${scoreText(state)} — listen to that crowd!`, 5.0);
      break;
    case 'shootoutGoal':
      speak(state, kind, rngPick(rng, [
        `${p} buries it! Ice cold from the spot.`,
        `Top corner from ${p} — the keeper had no chance!`,
      ]), 3.2);
      break;
    case 'shootoutSave':
      speak(state, kind, rngPick(rng, [
        `SAVED! ${p} reads it and ${nameOf(state, team)} celebrate!`,
        `${p} guesses right — what a save in the shootout!`,
      ]), 3.2);
      break;
    case 'shootoutMiss':
      speak(state, kind, rngPick(rng, [
        `${p} puts it wide! Agony from twelve yards.`,
        `Off target from ${p} — the shootout swings again.`,
      ]), 3.2);
      break;
    case 'lateDrama':
      speak(state, kind, rngPick(rng, [
        `${min} minutes gone, ${scoreText(state)} — one goal changes everything now.`,
        `Into the final minutes at ${scoreText(state)}. Every touch is enormous.`,
      ]), 3.2);
      break;
    default:
      break;
  }
}

// Ambient beats between reported moments: attacks building in the final
// third, sustained pressure, and late-match tension. Called every tick.
export function tickCommentary(state, dt) {
  const c = state.commentary;
  if (c.currentT > 0) c.currentT -= dt;
  c.quietT += dt;
  for (let t = 0; t < 2; t++) if (c.attackLatch[t] > 0) c.attackLatch[t] -= dt;
  if (state.phase !== 'play') return;
  const ball = state.ball;
  // Attack building: carrier in the attacking third with the ball at feet.
  if (ball.owner && c.quietT > 2.2) {
    const team = ball.owner.team;
    const dir = state.attackDir[team];
    const progress = ((ball.x - PITCH.x) / PITCH.w) * dir + (dir > 0 ? 0 : 1);
    const inFinalThird = progress > 0.66;
    if (inFinalThird && c.attackLatch[team] <= 0) {
      c.attackLatch[team] = 9;
      commentaryOn(state, 'attack', { team, player: ball.owner });
      return;
    }
    // Sustained pressure: surge momentum held in the opponent half.
    if (state.surge[team] && progress > 0.5 && c.quietT > 4) {
      commentaryOn(state, 'pressure', { team });
      return;
    }
  }
  // Late tension in a close game.
  if (state.time >= TUNING.lateGoalMinute && Math.abs(state.score[0] - state.score[1]) <= 1 && c.quietT > 7) {
    commentaryOn(state, 'lateDrama', {});
  }
}

export function commentaryLine(state) {
  const c = state.commentary;
  return c && c.currentT > 0 ? c.current : '';
}
