// Players stepping away mid-game (a locked phone, another app in front) keep their place. If the game
// is waiting on them, it waits a while (30 seconds in a real game), then moves on without them
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AWAY_WAIT, GRACE, newGame, sleep, startServer } from './harness.mjs';

// Team 1: Alice, Bob (Alice goes first). Team 2: Host, Carol
const teams = [1, 0, 0, 1];
const roughly = (ms, expected) => ms > expected - 700 && ms < expected + 2500;

test('the player up next steps away: the turn waits for them, then goes to a teammate', async (t) => {
  const server = await startServer(t);
  const game = await newGame(t, server, { teams });
  const { host } = game;
  const alice = game.byName('Alice');
  assert.equal(game.upNext(), 'Alice');

  alice.leave();
  await host.until(() => game.player('Alice').connected === false, 'Alice shown as away');
  const wait = host.state.turnPassesAt - Date.now();
  assert.ok(roughly(wait + 500, AWAY_WAIT), `everyone sees the turn will move on in ${wait}ms`);
  await sleep(AWAY_WAIT / 3);
  await alice.comeBack();
  assert.equal(game.upNext(), 'Alice', 'back in time, it\'s still Alice\'s turn');
  assert.equal(host.state.turnPassesAt, null, 'and the countdown is gone');

  alice.leave();
  const left = Date.now();
  await host.until(() => game.upNext() !== 'Alice', 'the turn to move on', AWAY_WAIT + 5000);
  assert.ok(roughly(Date.now() - left, AWAY_WAIT), `away for good, the turn moves on after the wait (${Date.now() - left}ms)`);
  assert.equal(game.upNext(), 'Bob', 'to Bob, Alice\'s teammate, so their team keeps the turn');
  assert.equal(host.state.currentTurn.isActive, false);
  assert.equal(game.player('Alice').connected, false, 'Alice is still in the game, shown as away');
});

test('the clue giver steps away mid-turn: it pauses, and ends if they don\'t come back', async (t) => {
  const server = await startServer(t);
  const game = await newGame(t, server, { teams, turnDuration: 30 });
  const { host } = game;
  const alice = game.byName('Alice');
  alice.emit('turn:start');
  await alice.until(() => alice.state.currentTurn.isActive && alice.word, 'Alice\'s turn');
  await sleep(2200);

  alice.leave();
  await host.until(() => host.state.currentTurn.isPaused, 'the turn to pause');
  const pausedAt = host.state.currentTurn.timeRemaining;
  assert.ok(host.state.turnPassesAt, `the turn pauses at ${pausedAt}s, with a countdown to moving on`);
  await sleep(AWAY_WAIT * 0.6);
  assert.equal(host.state.currentTurn.timeRemaining, pausedAt, 'the clock doesn\'t run while Alice is away');
  const words = alice.wordCount;
  await alice.comeBack();
  await alice.until(() => alice.state.currentTurn.isActive && !alice.state.currentTurn.isPaused && alice.wordCount > words,
    'the turn to resume');
  assert.equal(game.upNext(), 'Alice', 'Alice comes back to her turn, with a slip to describe');

  alice.leave();
  await host.until(() => host.state.currentTurn.isPaused, 'the turn to pause again');
  const left = Date.now();
  await host.until(() => host.state.currentTurn.teamIndex === 1, 'the other team', AWAY_WAIT + 5000);
  assert.ok(roughly(Date.now() - left, AWAY_WAIT), `away for good, her turn ends after the wait (${Date.now() - left}ms)`);
  assert.equal(host.state.currentTurn.isActive, false, 'and the other team is up');
});

test('the host steps away: someone who\'s here takes over as host', async (t) => {
  const server = await startServer(t);
  const game = await newGame(t, server, { teams });
  const { host } = game;
  const alice = game.byName('Alice');

  host.leave();
  await alice.until(() => game.player('Host').connected === false, 'Host shown as away');
  assert.ok(game.player('Host').isHost, 'the host stays host for now');
  await alice.until(() => !game.player('Host').isHost, 'the host role to move', AWAY_WAIT + 5000);
  const newHost = alice.state.players.find((p) => p.isHost);
  assert.ok(newHost?.connected, `after the wait, ${newHost?.name}, who's here, is host`);
  await host.comeBack();
  assert.equal(host.me().isHost, false, 'the old host comes back as a player');
});

test('a player away for longer than the grace period is still in the game', async (t) => {
  const server = await startServer(t);
  const game = await newGame(t, server, { teams });
  const carol = game.byName('Carol');
  carol.leave();
  await sleep(GRACE + 1500);
  await carol.comeBack();
  assert.equal(carol.state.phase, 'playing');
  assert.equal(carol.state.players.length, 4, 'once the game\'s under way, nobody is removed for being away');
});
