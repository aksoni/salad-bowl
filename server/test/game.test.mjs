// A whole game, and the rules around it: who may end a turn, clue givers taking turns through every
// round, the starting letter from game to game, and players stepping away from the lobby
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GRACE, newGame, sleep, startServer } from './harness.mjs';

test('only the clue giver, or the host, can end a turn', async (t) => {
  const server = await startServer(t);
  // Team 1 goes first, and Alice is first in line there, so the host isn't the clue giver
  const game = await newGame(t, server, { teams: [1, 0, 0, 1] });
  const { host } = game;
  const giver = game.giver();
  assert.equal(giver.name, 'Alice');
  giver.emit('turn:start');
  await host.until(() => host.state.currentTurn.isActive, 'the turn to start');

  game.byName('Carol').emit('turn:end');
  await sleep(500);
  let turn = host.state.currentTurn;
  assert.ok(turn.isActive && turn.clueGiverId === giver.s.id, 'Carol, a guesser, can\'t end Alice\'s turn');

  // The host can, to unstick a game
  host.emit('turn:end');
  await host.until(() => !host.state.currentTurn.isActive, 'the turn to end');
  turn = host.state.currentTurn;
  assert.equal(turn.teamIndex, 1, 'the host ends it, and the other team is up');
});

test('clue givers take turns fairly through all three rounds', async (t) => {
  const server = await startServer(t);
  const game = await newGame(t, server, { upTo: 'ready' });
  const { host, players } = game;

  // Every player plays their own turns: start, get 2 right, then end the turn
  const turns = [];
  for (const c of players) {
    let starting = false;
    let words = 0;
    c.s.on('game:state', (state) => {
      const turn = state.currentTurn;
      if (state.phase !== 'playing' || turn?.clueGiverId !== c.s.id) return;
      if (turn.isActive) {
        starting = false;
      } else if (!starting) {
        starting = true;
        words = 0;
        turns.push({ round: state.currentRound, team: turn.teamIndex, name: c.name });
        c.emit('turn:start');
      }
    });
    c.s.on('turn:word', () => {
      if (words < 2) {
        words++;
        c.emit('turn:correct');
      } else {
        c.emit('turn:end');
      }
    });
  }
  host.emit('game:start');
  for (let round = 0; round < 3; round++) {
    await host.until(() => host.state.phase === 'round-summary' && host.state.currentRound === round,
      `the end of round ${round + 1}`, 30000);
    host.emit('round:next');
  }
  await host.until(() => host.state.phase === 'game-over', 'the end of the game');

  // A round that opens with whoever finished the round before is their turn carried over (this
  // plays too fast for the clock to show it)
  turns.forEach((turn, i) => {
    turn.carried = i > 0 && turns[i - 1].name === turn.name && turns[i - 1].round === turn.round - 1;
  });
  for (const team of [0, 1]) {
    const order = turns.filter((turn) => turn.team === team);
    const repeat = order.find((turn, i) => i > 0 && turn.name === order[i - 1].name && !turn.carried);
    assert.equal(repeat, undefined,
      `team ${team + 1} never has the same clue giver twice running, except a turn carried into a new round ` +
      `(${order.map((turn) => `R${turn.round + 1}:${turn.name}`).join(' ')})`);
  }
  // Every round here ends with time left, so rounds 2 and 3 each open with that turn carried over
  for (const round of [1, 2]) {
    assert.ok(turns.find((turn) => turn.round === round)?.carried, `round ${round + 1} opens with whoever emptied the bowl`);
  }
  for (const c of players) assert.ok(turns.some((turn) => turn.name === c.name), `${c.name} gave clues`);
});

test('the starting letter is random each game, unless the host picked one', async (t) => {
  const server = await startServer(t);
  const game = await newGame(t, server, { upTo: 'slips' });
  const { host } = game;
  const phase = (name) => host.until(() => host.state.phase === name, name);
  const playAgainThenSetUp = async () => {
    host.emit('game:playAgain');
    await phase('lobby');
    const letterInLobby = host.state.settings.startingLetter;
    host.emit('teams:setup');
    await phase('teams');
    host.emit('teams:confirm');
    await phase('word-submission');
    return { letterInLobby, letter: host.state.settings.startingLetter };
  };

  assert.match(host.state.settings.startingLetter, /^[A-Z]$/, 'the first game gets a random letter');
  let next = await playAgainThenSetUp();
  assert.equal(next.letterInLobby, null, 'after Play Again the letter is back to Random');
  assert.match(next.letter, /^[A-Z]$/, 'and the next game picks a fresh one');

  host.emit('game:playAgain');
  await phase('lobby');
  host.emit('room:settings', { settings: { startingLetter: 'B' } });
  await host.until(() => host.state.settings.startingLetter === 'B', 'the letter B');
  host.emit('teams:setup');
  await phase('teams');
  host.emit('teams:confirm');
  await phase('word-submission');
  next = await playAgainThenSetUp();
  assert.equal(next.letterInLobby, 'B', 'a letter the host picked is kept for the next game');
});

test('in the lobby, a player who steps away keeps their place for a while', async (t) => {
  const server = await startServer(t);
  const game = await newGame(t, server, { upTo: 'lobby' });
  const [host, alice, bob, carol] = game.players;

  bob.leave();
  await alice.until(() => game.player('Bob')?.connected === false, 'Bob shown as away');
  assert.equal(alice.state.players.length, 4, 'Bob stays in the lobby, shown as away');
  await bob.comeBack();
  assert.equal(bob.state.phase, 'lobby', 'and comes back to the same lobby');

  host.leave();
  await alice.until(() => alice.state.players.find((p) => p.name === 'Host')?.connected === false, 'Host away');
  assert.ok(alice.state.players.find((p) => p.name === 'Host').isHost, 'the host stays host while away');
  await host.comeBack();
  assert.ok(host.me().isHost, 'and is still host after coming back');

  carol.leave();
  const left = Date.now();
  await alice.until(() => !alice.state.players.some((p) => p.name === 'Carol'), 'Carol to be removed', GRACE + 5000);
  assert.ok(Date.now() - left >= GRACE - 200, 'someone who doesn\'t come back is removed after the grace period');
  assert.equal(alice.state.players.length, 3);
  assert.ok(alice.state.players.find((p) => p.name === 'Bob').connected && host.me().isHost,
    'Bob and the host aren\'t affected by their own earlier (cancelled) grace periods');
});
