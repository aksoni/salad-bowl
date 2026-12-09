// Each team's turn order when players step away: someone away when their turn comes is skipped and
// goes next once they're back (longest-waiting first); nobody goes twice running while a teammate
// is here; someone away who isn't up doesn't shift anyone else
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AWAY_WAIT, newGame, startServer } from './harness.mjs';

// Plays turns by name: start() has whoever's up start their turn, end() ends it, play() does both
function turns(game) {
  const order = [];
  const view = () => game.view();
  const start = async () => {
    const name = game.upNext();
    order.push(name);
    game.byName(name).emit('turn:start');
    await game.watcher().until(() => view().currentTurn.isActive, `${name}'s turn to start`);
    return name;
  };
  const end = async () => {
    const name = game.upNext();
    game.byName(name).emit('turn:end');
    await game.watcher().until(() => !view().currentTurn.isActive && game.upNext() !== name, `${name}'s turn to end`);
    return name;
  };
  const play = async () => {
    const name = await start();
    await end();
    return name;
  };
  const away = async (...names) => {
    for (const name of names) game.byName(name).leave();
    await game.watcher().until(() => names.every((name) => !game.player(name).connected), `${names.join(', ')} away`);
  };
  const back = async (...names) => {
    for (const name of names) await game.byName(name).comeBack();
  };
  // A team's clue givers in order, and the first time one went twice running (if ever)
  const twiceRunning = (team, upTo = order.length) => {
    const seq = order.slice(0, upTo).filter((name) => game.teamOf(name) === team);
    const i = seq.findIndex((name, j) => j > 0 && name === seq[j - 1]);
    return { seq: seq.join(', '), twice: i === -1 ? null : seq[i] };
  };
  return { order, start, end, play, away, back, twiceRunning };
}

test('a player away when their turn comes goes next once they\'re back', async (t) => {
  const server = await startServer(t);
  // Team 1: Host, Amy, Ben. Team 2: Cat, Dan, Eve (in that order)
  const game = await newGame(t, server, { names: ['Host', 'Amy', 'Ben', 'Cat', 'Dan', 'Eve'], teams: [0, 0, 0, 1, 1, 1] });
  const { start, end, play, away, back, twiceRunning } = turns(game);
  assert.equal(await play(), 'Host');
  assert.equal(await start(), 'Cat');

  // Amy steps away during Cat's turn, so she's away when hers comes
  await away('Amy');
  await end();
  assert.equal(await play(), 'Ben', 'Ben goes in Amy\'s place');
  assert.equal(await start(), 'Dan');
  await back('Amy');
  await end();
  assert.equal(await play(), 'Amy', 'Amy is back, and goes next for her team');
  assert.equal(await play(), 'Eve');
  assert.equal(await play(), 'Host', 'then Host, who has waited longest, not Ben again');

  // Dan steps away, but he isn't up next
  await away('Dan');
  assert.equal(await play(), 'Cat', 'Cat still goes when it\'s her turn: nobody\'s place shifts');
  assert.equal(await play(), 'Ben');
  assert.equal(await play(), 'Eve', 'Eve goes in Dan\'s place');
  await back('Dan');

  // Amy is up, then steps away until the wait runs out
  assert.equal(game.upNext(), 'Amy');
  await away('Amy');
  await game.watcher().until(() => game.upNext() !== 'Amy', 'the turn to move on', AWAY_WAIT + 5000);
  assert.equal(game.upNext(), 'Host', 'after the wait, the turn passes to Host');
  await play();
  assert.equal(await start(), 'Dan', 'then Dan, who missed his turn earlier');
  await back('Amy');
  await end();
  assert.equal(await play(), 'Amy', 'Amy is back, and goes next for her team');

  for (const team of [0, 1]) {
    const { seq, twice } = twiceRunning(team);
    assert.equal(twice, null, `team ${team + 1} never has the same clue giver twice running (${seq})`);
  }
});

test('several players skipped at once each get their turn once back', async (t) => {
  const server = await startServer(t);
  // Team 1: Host, Amy, Ben, Gus. Team 2: Cat, Dan, Eve, Fay (in that order)
  const game = await newGame(t, server, {
    names: ['Host', 'Amy', 'Ben', 'Gus', 'Cat', 'Dan', 'Eve', 'Fay'],
    teams: [0, 0, 0, 0, 1, 1, 1, 1],
  });
  const { order, start, end, play, away, back, twiceRunning } = turns(game);
  assert.equal(await play(), 'Host');
  assert.equal(await start(), 'Cat');

  // Amy and Ben both step away before their turns
  await away('Amy', 'Ben');
  await end();
  assert.equal(await play(), 'Gus', 'Gus goes: Amy and Ben are skipped');
  assert.equal(await play(), 'Dan');
  assert.equal(await play(), 'Host', 'Host again: only Host and Gus are here, and Host has waited longer');
  assert.equal(await start(), 'Eve');
  await back('Amy', 'Ben');
  await end();
  assert.equal(await play(), 'Amy', 'both back: Amy first (earlier seat, and both waiting since the start)');
  assert.equal(await play(), 'Fay');
  assert.equal(await play(), 'Ben', 'then Ben, the next time the team is up');
  assert.equal(await play(), 'Cat');
  assert.equal(await play(), 'Gus');
  assert.equal(await play(), 'Dan');
  assert.equal(await play(), 'Host', 'then Host: everyone has had a turn since Amy and Ben came back');

  // Three of a team away: the one player left goes every time
  const beforeOnlyOneLeft = order.length;
  assert.equal(await start(), 'Eve');
  await away('Host', 'Amy', 'Ben');
  await end();
  assert.equal(await play(), 'Gus');
  assert.equal(await play(), 'Fay');
  assert.equal(await play(), 'Gus', 'Gus, the only one of his team here, goes again');
  assert.equal(await start(), 'Cat');
  await back('Ben', 'Host');
  await end();
  assert.equal(await play(), 'Ben', 'Host and Ben back: Ben first (his last turn was before Host\'s)');
  await play();
  assert.equal(await play(), 'Host', 'then Host, the next time the team is up');

  // Leaving out the stretch where Gus was the only one of his team here
  for (const team of [0, 1]) {
    const { seq, twice } = twiceRunning(team, beforeOnlyOneLeft);
    assert.equal(twice, null, `team ${team + 1} never had the same clue giver twice running while a teammate was here (${seq})`);
  }
});
