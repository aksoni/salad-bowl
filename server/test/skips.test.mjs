// A skipped slip is out for the rest of that turn only: it goes back in the bowl for the next
// player when the turn ends, runs out of slips, or runs out of time. The bowl's last slip can't be
// skipped, and a skip costs a point
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newGame, sleep, startServer } from './harness.mjs';

// The clue giver's next action, waiting until the server has acted on it
async function correct(giver) {
  const words = giver.wordCount;
  const left = giver.state.bowlCount;
  const round = giver.state.currentRound;
  giver.emit('turn:correct');
  await giver.until(() => giver.state.currentRound !== round || giver.state.phase !== 'playing' ||
    giver.state.currentTurn?.clueGiverId !== giver.s.id || !giver.state.currentTurn.isActive ||
    (giver.wordCount > words && giver.state.bowlCount === left - 1), 'the next slip');
}
const isGiving = (giver) => giver.state.phase === 'playing' && giver.state.currentTurn?.isActive &&
  giver.state.currentTurn.clueGiverId === giver.s.id;

test('skipped slips go back in the bowl for the next player', async (t) => {
  const server = await startServer(t);
  // Team 1: Host, Bob. Team 2: Alice, Carol
  const game = await newGame(t, server, { teams: [0, 1, 0, 1], turnDuration: 10 });
  const { host } = game;
  const alice = game.byName('Alice');
  const total = host.state.bowlCount;
  assert.equal(total, 12);

  // ---- Round 1: Host guesses one, skips one, guesses two more, then ends the turn
  host.emit('turn:start');
  await host.until(() => host.wordCount === 1, 'the first slip');
  await correct(host);
  const skipped = host.word;
  host.emit('turn:skip');
  await host.until(() => host.wordCount === 3 && host.state.bowlCount === total - 2, 'the slip after the skip');
  assert.notEqual(host.word, skipped, 'after a skip, a different slip comes up');
  assert.equal(host.state.scores[0], 0, 'and the skip costs the point back (1 - 1)');
  const seen = [host.word];
  for (let i = 0; i < 2; i++) {
    await correct(host);
    seen.push(host.word);
  }
  assert.ok(!seen.includes(skipped), `"${skipped}" doesn't come back in the same turn`);
  host.emit('turn:end');
  await host.until(() => host.state.currentTurn.teamIndex === 1, 'the other team');
  assert.equal(host.state.bowlCount, total - 3, `when the turn ends, "${skipped}" goes back in the bowl`);

  // Alice guesses the rest, which includes the skipped slip; the last slip can't be skipped
  alice.emit('turn:start');
  await alice.until(() => alice.wordCount >= 1, 'Alice\'s first slip');
  const aliceSaw = [alice.word];
  while (alice.state.phase === 'playing') {
    if (alice.state.bowlCount === 1) {
      const last = alice.word;
      alice.emit('turn:skip');
      await sleep(400);
      assert.equal(alice.word, last, 'the bowl\'s last slip can\'t be skipped');
      assert.equal(alice.state.bowlCount, 1);
    }
    await correct(alice);
    if (alice.state.phase === 'playing') aliceSaw.push(alice.word);
  }
  assert.ok(aliceSaw.includes(skipped), `Alice gets "${skipped}" in the same round`);
  await host.until(() => host.state.phase === 'round-summary', 'the round summary');
  assert.deepEqual(host.state.scores, [2, total - 3], 'Host\'s team: 3 right - 1 skip; Alice\'s team: the rest');

  // ---- Round 2: the next clue giver skips their first slip, then guesses everything else
  host.emit('round:next');
  await host.until(() => host.state.phase === 'playing' && host.state.currentRound === 1, 'round 2');
  const giver = game.giver();
  let words = giver.wordCount;
  giver.emit('turn:start');
  await giver.until(() => giver.wordCount > words && isGiving(giver), 'the first slip of round 2');
  const skipped2 = giver.word;
  words = giver.wordCount;
  giver.emit('turn:skip');
  await giver.until(() => giver.wordCount > words && giver.state.bowlCount === total - 1, 'the slip after the skip');
  const giverSaw = [];
  while (isGiving(giver)) {
    giverSaw.push(giver.word);
    await correct(giver);
  }
  assert.ok(!giverSaw.includes(skipped2), `"${skipped2}" doesn't come back in that turn`);
  await host.until(() => host.state.currentTurn.clueGiverId !== giver.s.id, 'the next player');
  assert.equal(host.state.phase, 'playing', 'with only the skipped slip left, the turn ends, not the round');
  assert.equal(host.state.lastTurnEnd, 'out-of-words');
  assert.equal(host.state.bowlCount, 1, `"${skipped2}" is back in the bowl`);
  const next = game.giver();
  words = next.wordCount;
  next.emit('turn:start');
  await next.until(() => next.wordCount > words, 'the next player\'s slip');
  assert.equal(next.word, skipped2, `the next player gets "${skipped2}"`);
  next.emit('turn:correct');
  await host.until(() => host.state.phase === 'round-summary', 'the end of round 2');

  // ---- Round 3: skip one, then let the time run out
  host.emit('round:next');
  await host.until(() => host.state.phase === 'playing' && host.state.currentRound === 2, 'round 3');
  const third = game.giver();
  words = third.wordCount;
  third.emit('turn:start');
  await third.until(() => third.wordCount > words && isGiving(third), 'the first slip of round 3');
  third.emit('turn:skip');
  await host.until(() => host.state.bowlCount === total - 1, 'the skip');
  await host.until(() => host.state.lastTurnEnd === 'time-up', 'the time to run out', 15000);
  assert.equal(host.state.bowlCount, total, 'when time runs out, the skipped slip goes back in');
});
