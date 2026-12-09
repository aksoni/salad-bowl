// Whoever empties the bowl starts the next round with the time they had left; then turns go on
// as usual, and if that player is away when the round starts, the other team goes instead
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newGame, sleep, startServer } from './harness.mjs';

// The clue giver gets every slip right until the round ends
async function guessUntilRoundEnds(giver) {
  while (giver.state.phase === 'playing') {
    const words = giver.wordCount;
    const left = giver.state.bowlCount;
    giver.emit('turn:correct');
    // The next slip arrives just before the updated count
    await giver.until(() => giver.state.phase !== 'playing' || (giver.wordCount > words && giver.state.bowlCount === left - 1),
      'the next slip, or the end of the round');
  }
}

test('the clue giver who empties the bowl carries their time into the next round', async (t) => {
  const server = await startServer(t);
  // Team 1: Host, Bob. Team 2: Alice, Carol
  const game = await newGame(t, server, { teams: [0, 1, 0, 1], turnDuration: 30 });
  const { host } = game;
  const [, alice, bob] = game.players;
  const turn = () => host.state.currentTurn;

  assert.equal(game.upNext(), 'Host');
  host.emit('turn:start');
  await host.until(() => host.wordCount >= 1, 'the first slip');
  await sleep(3200); // a few seconds off the clock
  await guessUntilRoundEnds(host);
  await host.until(() => host.state.phase === 'round-summary', 'the round summary');
  const left = turn().timeRemaining;
  assert.ok(left > 0 && left < 30, `round 1 ends with ${left}s left on Host's turn`);

  host.emit('round:next');
  await host.until(() => host.state.phase === 'playing' && host.state.currentRound === 1, 'round 2');
  assert.equal(game.upNext(), 'Host', 'round 2 starts with Host again');
  assert.equal(turn().timeRemaining, left, `with the same ${left}s`);
  assert.equal(turn().isActive, false, 'waiting for them to start');

  host.emit('turn:start');
  await host.until(() => turn().isActive, 'the carried turn to start');
  await sleep(2300);
  const now = turn().timeRemaining;
  assert.ok(now <= left - 2 && now >= left - 3, `the clock carries on from ${left}s (now ${now}s)`);
  host.emit('turn:end');
  await host.until(() => turn().teamIndex === 1, 'the other team');
  assert.equal(game.upNext(), 'Alice');
  assert.equal(turn().timeRemaining, 30, 'then the other team goes, with the full 30 seconds');

  alice.emit('turn:start');
  await host.until(() => turn().isActive, 'Alice\'s turn');
  alice.emit('turn:end');
  await host.until(() => turn().teamIndex === 0, 'Host\'s team again');
  assert.equal(game.upNext(), 'Bob', 'back on Host\'s team, it\'s their teammate\'s turn');

  // Bob empties the bowl in round 2, then steps away before round 3
  const words = bob.wordCount;
  bob.emit('turn:start');
  await bob.until(() => bob.wordCount > words && turn().isActive, 'Bob\'s first slip');
  await guessUntilRoundEnds(bob);
  await host.until(() => host.state.phase === 'round-summary', 'the round 2 summary');
  bob.leave();
  await host.until(() => game.player('Bob').connected === false, 'Bob shown as away');
  host.emit('round:next');
  await host.until(() => host.state.phase === 'playing' && host.state.currentRound === 2, 'round 3');
  assert.equal(turn().teamIndex, 1, 'with Bob away, round 3 goes to the other team');
  assert.equal(turn().timeRemaining, 30, 'with the full time');
});
