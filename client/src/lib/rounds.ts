import type { RoundType } from '@shared/types';

// The order a new room starts with (the server's DEFAULT_SETTINGS in Room.ts matches it). The
// host can reorder these or leave some out in the lobby
export const DEFAULT_ROUNDS: RoundType[] = ['describe', 'one-word', 'charades'];

export const ROUND_NAMES: Record<RoundType, string> = {
  describe: 'Describe It',
  'one-word': 'One Word',
  charades: 'Act It Out',
};
