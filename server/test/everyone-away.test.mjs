// Everyone steps away at once (phones down for a break) while the game is waiting on someone who
// doesn't come back. When the others return, the game must still be able to go on
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AWAY_WAIT, newGame, sleep, startServer } from './harness.mjs';

// Team 1: Alice, Bob (Alice goes first). Team 2: Host, Carol
const teams = [1, 0, 0, 1];

// Everyone away for longer than the wait, then everyone but `missing` comes back
async function breakTime(game, missing) {
  for (const c of game.players) c.leave();
  await sleep(AWAY_WAIT + 1000);
  const back = game.players.filter((c) => c !== missing);
  for (const c of back) await c.comeBack();
  return back;
}

test('a turn under way, and its clue giver doesn\'t come back', async (t) => {
  const server = await startServer(t);
  const game = await newGame(t, server, { teams });
  const alice = game.byName('Alice');
  alice.emit('turn:start');
  await alice.until(() => alice.state.currentTurn.isActive && alice.word, 'Alice\'s turn');
  alice.emit('turn:correct');
  await alice.until(() => alice.state.bowlCount === 11, 'the point');

  await breakTime(game, alice);
  const turn = game.view().currentTurn;
  assert.equal(turn.teamIndex, 1, 'the turn has gone to the other team');
  assert.equal(turn.isActive, false);
  assert.equal(turn.timeRemaining, 60, 'with the full time');
  const giver = game.giver();
  assert.ok(giver, `and it's with someone who's here (${game.upNext()})`);
  giver.emit('turn:start');
  await giver.until(() => giver.state.currentTurn.isActive, 'the turn to start');
  assert.equal(game.view().scores[0], 1, 'the point from before the break is kept');
});

test('the end of a round, and the host doesn\'t come back', async (t) => {
  const server = await startServer(t);
  const game = await newGame(t, server, { teams, wordsPerPlayer: 1 });
  const alice = game.byName('Alice');
  alice.emit('turn:start');
  await alice.until(() => alice.state.currentTurn.isActive && alice.word, 'Alice\'s turn');
  while (alice.state.phase === 'playing') {
    const left = alice.state.bowlCount;
    alice.emit('turn:correct');
    await alice.until(() => alice.state.bowlCount < left || alice.state.phase !== 'playing', 'the next slip');
  }
  await alice.until(() => alice.state.phase === 'round-summary', 'the round summary');

  const back = await breakTime(game, game.host);
  const view = () => game.view();
  await game.watcher().until(() => view().players.find((p) => p.isHost)?.connected, 'a new host', AWAY_WAIT + 5000);
  const newHost = back.find((c) => c.me()?.isHost);
  assert.ok(newHost, `a wait after the others are back, one of them is host (${newHost?.name})`);
  newHost.emit('round:next');
  await newHost.until(() => newHost.state.currentRound === 1, 'round 2');
  assert.equal(view().phase, 'playing', 'and can start the next round');
});

test('a turn not yet started, and its clue giver doesn\'t come back', async (t) => {
  const server = await startServer(t);
  const game = await newGame(t, server, { teams });
  const alice = game.byName('Alice');
  const aliceId = alice.s.id;
  await breakTime(game, alice);

  const passesIn = game.view().turnPassesAt - Date.now();
  assert.ok(passesIn > AWAY_WAIT / 2 && passesIn <= AWAY_WAIT,
    `once the others are back, the turn says it'll move on after a full wait (${passesIn}ms)`);
  await game.watcher().until(() => game.view().currentTurn.clueGiverId !== aliceId, 'the turn to move on', AWAY_WAIT + 5000);
  const turn = game.view().currentTurn;
  assert.equal(game.upNext(), 'Bob', 'then it goes to Alice\'s teammate, who\'s here');
  assert.equal(turn.teamIndex, 0);
  assert.equal(turn.timeRemaining, 60, 'with the full time');
});
