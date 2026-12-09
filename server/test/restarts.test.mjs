// Games carry on when the server restarts, crashes, or is replaced the way Azure replaces it: a new
// server starts alongside the old one, new connections are sent to it, and the old one hands its
// games over. Saved rooms are shared through the rooms folder, as /home is on Azure
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { io } from 'socket.io-client';
import { AWAY_WAIT, newGame, roomsFolder, sleep, startServer } from './harness.mjs';

// Everyone is connected to the game, and sees everyone else connected
const allIn = (game) => game.players.every((c) => c.isIn() && c.state.players.every((p) => p.connected));
const turnGoesOn = (game) => {
  const turn = game.view().currentTurn;
  return turn?.isActive && !turn.isPaused;
};

test('a game carries on through a restart, a crash, and a switch to a new server', async (t) => {
  const roomsDir = roomsFolder(t);
  let server = await startServer(t, { roomsDir });
  // Team 1: Alice, Bob (Alice goes first). Team 2: Host, Carol
  const game = await newGame(t, server, { teams: [1, 0, 0, 1], turnDuration: 45 });
  const { host } = game;
  const alice = game.byName('Alice');
  const view = () => game.view();

  // ---- Told to stop (as on a deploy) in the middle of Alice's turn
  alice.emit('turn:start');
  await alice.until(() => alice.word && view().currentTurn.isActive, 'Alice\'s turn');
  alice.emit('turn:correct');
  await host.until(() => host.state.bowlCount === 11, 'a point');
  alice.emit('turn:correct');
  await host.until(() => host.state.bowlCount === 10, 'a second point');
  alice.emit('turn:skip');
  await host.until(() => host.state.bowlCount === 9, 'a skip');
  await sleep(1300);
  const before = structuredClone(view());
  const slip = alice.word;
  await server.stop('SIGTERM');
  assert.ok(readdirSync(roomsDir).includes(`${game.code}.json`), 'the room is saved when the server stops');

  server = await startServer(t, { roomsDir, port: server.port });
  assert.ok(!server.log.includes('Restored'), 'a new server doesn\'t read rooms when it starts');
  await host.until(() => allIn(game), 'everyone to be back', 10000);
  assert.ok(server.log.includes(`Restored room ${game.code}`), 'the room is read back when its players return');
  await host.until(() => turnGoesOn(game), 'the turn to carry on');
  const after = view();
  assert.deepEqual(after.scores, before.scores, 'the scores are as they were');
  assert.equal(after.bowlCount, before.bowlCount, 'so is the bowl');
  assert.equal(game.upNext(), 'Alice', 'it\'s still Alice\'s turn');
  assert.deepEqual(after.players.map((p) => [p.name, p.teamIndex, p.isHost]), before.players.map((p) => [p.name, p.teamIndex, p.isHost]),
    'with the same teams and host');
  const time = after.currentTurn.timeRemaining;
  const timeBefore = before.currentTurn.timeRemaining;
  assert.ok(Math.abs(time - timeBefore) <= 2, `the turn carries on with its time (${timeBefore}s, then ${time}s)`);
  assert.equal(alice.word, slip, 'Alice gets the same slip back');
  assert.ok(game.players.every((c) => c.state.turnPassesAt === null), 'and nobody sees the turn about to pass');

  // ---- A crash, after more play
  alice.emit('turn:correct');
  await host.until(() => host.state.bowlCount === before.bowlCount - 1, 'a point');
  await sleep(600); // saves are batched: the last quarter of a second before a crash can be lost
  const beforeCrash = structuredClone(view());
  await server.stop('SIGKILL');
  server = await startServer(t, { roomsDir, port: server.port });
  await host.until(() => allIn(game), 'everyone to be back after the crash', 10000);
  await host.until(() => turnGoesOn(game), 'the turn to carry on after the crash');
  assert.deepEqual([view().scores, view().bowlCount], [beforeCrash.scores, beforeCrash.bowlCount], 'nothing saved before the crash is lost');

  // ---- A new server starts while the old one is still running the game; then the old one stops
  const next = await startServer(t, { roomsDir });
  alice.emit('turn:correct');
  await host.until(() => host.state.bowlCount === beforeCrash.bowlCount - 1, 'a point on the old server');
  const atSwitch = structuredClone(view());
  for (const c of game.players) c.connectTo = () => next.url;
  await server.stop('SIGTERM');
  server = next;
  await host.until(() => allIn(game) && game.players.every((c) => c.url === next.url), 'everyone on the new server', 10000);
  await host.until(() => turnGoesOn(game), 'the turn to carry on on the new server');
  assert.deepEqual([view().scores, view().bowlCount], [atSwitch.scores, atSwitch.bowlCount],
    'the new server has everything that happened after it started');

  // ---- Play to the end: everyone plays their own turns
  for (let moves = 0; moves < 400 && view().phase !== 'game-over'; moves++) {
    const state = view();
    if (state.phase === 'round-summary') {
      host.emit('round:next');
      await host.until(() => host.state.currentRound !== state.currentRound || host.state.phase === 'game-over', 'the next round');
    } else if (!state.currentTurn.isActive) {
      const giver = game.giver();
      const words = giver.wordCount;
      giver.emit('turn:start');
      await giver.until(() => giver.wordCount > words, 'a slip');
    } else {
      game.giver().emit('turn:correct');
      await host.until(() => host.state.bowlCount !== state.bowlCount || host.state.phase !== 'playing' ||
        !host.state.currentTurn?.isActive, 'the next slip');
    }
  }
  assert.equal(view().phase, 'game-over', 'the game plays through to the end');
  const stats = view().stats.playerStats;
  const aliceStats = stats.find((s) => s.playerName === 'Alice');
  assert.ok(aliceStats.pointsScored >= 4 && aliceStats.wordsSkipped === 1,
    `Alice's stats from before the restarts are kept (${aliceStats.pointsScored} points, ${aliceStats.wordsSkipped} skipped)`);
  assert.equal(stats.reduce((sum, s) => sum + s.pointsScored, 0), 36, 'every slip guessed in the 3 rounds is credited to someone');
});

for (const [who, teams] of [['Alice', [1, 0, 0, 1]], ['Host', [0, 1, 0, 1]]]) {
  test(`after a restart, the game moves on if the clue giver (${who}) doesn't come back`, async (t) => {
    const roomsDir = roomsFolder(t);
    let server = await startServer(t, { roomsDir });
    const game = await newGame(t, server, { teams });
    const giver = game.byName(who);
    giver.emit('turn:start');
    await giver.until(() => giver.word && giver.state.currentTurn.isActive, `${who}'s turn`);
    giver.emit('turn:correct');
    await giver.until(() => giver.state.bowlCount === 11, 'a point');

    await server.stop('SIGTERM');
    giver.leave();
    server = await startServer(t, { roomsDir, port: server.port });
    const others = game.players.filter((c) => c !== giver);
    await others[0].until(() => others.every((c) => c.isIn()), 'the others to be back', 10000);
    const view = () => game.view();
    const passesIn = view().turnPassesAt - Date.now();
    assert.ok(view().currentTurn.isPaused, `${who}'s turn waits for them`);
    assert.ok(passesIn > AWAY_WAIT / 2 && passesIn <= AWAY_WAIT, `and says when it'll move on (${passesIn}ms)`);
    await game.watcher().until(() => view().currentTurn.teamIndex !== 0, 'the turn to move on', AWAY_WAIT + 5000);
    assert.equal(view().currentTurn.isActive, false, 'then the other team is up');
    assert.equal(view().scores[0], 1, 'the point is kept');
    assert.equal(view().bowlCount, 11, 'and so is the bowl');
    assert.equal(game.player(who).connected, false, `${who} is still in the game, shown as away`);
    if (who === 'Host') {
      await game.watcher().until(() => view().players.find((p) => p.isHost)?.connected, 'a new host');
      assert.notEqual(view().players.find((p) => p.isHost).name, 'Host', 'and the host role moves to someone who\'s here');
    }
  });
}

test('the Azure switch-over: the old server hands its games to the new one', async (t) => {
  const roomsDir = roomsFolder(t);
  const oldServer = await startServer(t, { roomsDir });
  // Where new connections go, like Azure's front end
  let route = oldServer.url;
  const setUp = async () => {
    const game = await newGame(t, oldServer, { turnDuration: 300, wordsPerPlayer: 10 });
    for (const c of game.players) c.connectTo = () => route;
    const giver = game.giver();
    giver.emit('turn:start');
    await giver.until(() => giver.word && giver.state.currentTurn.isActive, 'the first turn');
    return game;
  };
  const A = await setUp();
  const B = await setUp();
  const everyone = [...A.players, ...B.players];
  const allOn = (server) => everyone.every((c) => c.url === server.url) && allIn(A) && allIn(B);

  // In game B, the clue giver gets a slip right every half second throughout, on whichever server
  let scoring = true;
  const scorer = (async () => {
    while (scoring) {
      const turn = B.view().currentTurn;
      if (turn?.isActive && !turn.isPaused) B.giver()?.emit('turn:correct');
      await sleep(500);
    }
  })();
  t.after(() => {
    scoring = false;
    return scorer;
  });
  await sleep(1000);

  // The new server starts and warms up; nobody is sent there yet
  const newServer = await startServer(t, { roomsDir });
  await sleep(3000);
  assert.ok(!oldServer.log.includes('Handed'), 'while the new server has no players, the old one keeps its games');
  assert.ok(everyone.every((c) => c.url === oldServer.url && c.isIn()), 'and everyone plays on');

  // Azure switches: new connections go to the new server. One of B's guessers reconnects (a phone unlocking)
  route = newServer.url;
  const guesser = B.players.find((c) => c !== B.giver() && c !== B.host);
  guesser.s.disconnect();
  await guesser.until(() => guesser.rejoins.some((r) => r.url === newServer.url), 'the guesser to be back', 15000);
  await B.host.until(() => allOn(newServer), 'everyone on the new server', 15000);
  assert.ok(oldServer.log.includes('Handed 2 room(s) over'), 'when the new server gets its first player, the old one hands both games over');
  const rejoined = guesser.rejoins.find((r) => r.url === newServer.url);
  const lastOnOld = B.host.drops.at(-1);
  assert.deepEqual(rejoined.scores, lastOnOld.scores,
    'the guesser gets the game as the old server left it, not an earlier copy');
  await sleep(2000);
  assert.ok(B.view().scores[0] > rejoined.scores[0], `play goes on on the new server (${rejoined.scores} then ${B.view().scores})`);
  scoring = false;
  await scorer;
  await sleep(300);
  const { scores, bowlCount } = B.view();
  assert.equal(bowlCount, 40 - scores[0] - scores[1], 'the bowl agrees with the score');

  // The old server no longer takes players or writes
  const stray = io(oldServer.url, { transports: ['websocket'], forceNew: true, reconnection: false });
  const strayResult = await new Promise((resolve) => {
    stray.on('disconnect', (reason) => resolve(`dropped (${reason})`));
    setTimeout(() => resolve(stray.connected ? 'still connected' : 'never connected'), 3000);
  });
  stray.disconnect();
  assert.match(strayResult, /^dropped/, 'a connection that reaches the old server afterwards is dropped, so it reconnects');
  const running = readdirSync(path.join(roomsDir, 'servers')).filter((name) => name !== 'takeover.json' && name.endsWith('.json'));
  assert.equal(running.length, 1, 'only the new server says it\'s running');
  await oldServer.stop('SIGKILL');

  // The new server crashes and a third starts: a server that died without saying so holds players
  // up for a few seconds at most
  const beforeCrash = structuredClone(B.view());
  await newServer.stop('SIGKILL');
  const third = await startServer(t, { roomsDir });
  route = third.url;
  const started = Date.now();
  await B.host.until(() => allOn(third), 'everyone on the third server', 20000);
  assert.ok(Date.now() - started < 8000, `everyone is back ${Date.now() - started}ms after the third server started`);
  assert.deepEqual([B.view().scores, B.view().bowlCount], [beforeCrash.scores, beforeCrash.bowlCount], 'and game B is as it was');
});
