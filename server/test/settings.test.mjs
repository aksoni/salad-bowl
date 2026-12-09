// The host's game settings, as the server keeps them
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { player, startServer } from './harness.mjs';

test('the rounds: the default order, and the host\'s list cleaned up', async (t) => {
  const server = await startServer(t);
  const host = player(t, server, 'Host');
  await host.until(() => host.s.connected, 'a connection');
  host.emit('room:create', { playerName: 'Host' });
  await host.until(() => host.state, 'the room');
  assert.deepEqual(host.state.settings.rounds, ['describe', 'one-word', 'charades'],
    'a new room plays Describe It, One Word, Act It Out');

  // Sends a round list (and a different turn length, so there's always a change to wait for)
  const setRounds = async (rounds) => {
    const before = JSON.stringify(host.state);
    host.emit('room:settings', { settings: { rounds, turnDuration: host.state.settings.turnDuration === 60 ? 75 : 60 } });
    await host.until(() => JSON.stringify(host.state) !== before, 'the settings to change');
    return host.state.settings.rounds;
  };
  assert.deepEqual(await setRounds(['charades', 'describe', 'one-word']), ['charades', 'describe', 'one-word'],
    'the host can reorder them');
  assert.deepEqual(await setRounds(['one-word', 'one-word', 'nonsense']), ['one-word'],
    'repeats and unknown rounds are dropped');
  assert.deepEqual(await setRounds([]), ['one-word'], 'an empty list is ignored: there\'s always a round');
});
