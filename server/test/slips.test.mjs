// The server's slip rules: the right number of slips, none blank, up to 5 words each, and the
// starting letter when there is one
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newGame, sleep, startServer } from './harness.mjs';

test('slips are checked before they go in the bowl', async (t) => {
  const server = await startServer(t);
  const game = await newGame(t, server, { upTo: 'slips' });
  const { host } = game;
  const letter = host.state.settings.startingLetter;
  assert.ok(letter, 'a new game picks a random starting letter');
  assert.equal(host.state.settings.wordsPerPlayer, 3);

  // Sends the slips; the server's complaint, or null if it took them
  const submit = async (c, words) => {
    const before = c.errors.length;
    c.emit('words:submit', { words });
    for (let i = 0; i < 40; i++) {
      await sleep(25);
      if (c.errors.length > before) return c.errors.at(-1);
      if (c.me().wordsSubmitted) return null;
    }
    return null;
  };

  const L = letter;
  assert.match(await submit(host, [`${L}ix words is one too many`, `${L}un`, `${L}ky`]), /up to 5 words/, 'a 6-word slip');
  assert.match(await submit(host, [`${L}un`, `${L}ky`]), /all 3 slips/, '2 slips instead of 3');
  assert.match(await submit(host, [`${L}un`, '   ', `${L}ky`]), /all 3 slips/, 'a blank slip');
  const other = L === 'Q' ? 'Z' : 'Q';
  assert.match(await submit(host, [`${L}un`, `${other}uick`, `${L}ky`]), new RegExp(`"${L}"`), 'a slip with the wrong letter');
  assert.equal(host.me().wordsSubmitted, false, 'none of those were taken');

  assert.equal(await submit(host, [`${L}tatue  of   the great liberty`, `${L}un`, `${L}ky`]), null,
    'a 5-word slip is taken (extra spaces don\'t make extra words)');
  for (const c of game.players.slice(1)) assert.equal(await submit(c, [`${L}a ${c.name}`, `${L}b`, `${L}c`]), null);
  await host.until(() => host.state.players.every((p) => p.wordsSubmitted), 'everyone\'s slips');
});
