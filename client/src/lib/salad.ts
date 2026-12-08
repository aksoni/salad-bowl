// How the words in the bowl look. 'slips' is the plain paper look (home screen);
// during a game the same words get more prepared each round, ending as a tossed salad.
export type SaladStage = 'slips' | 'whole' | 'chopped' | 'tossed';

export function saladStageForRound(round: number): SaladStage {
  if (round <= 0) return 'whole';
  if (round === 1) return 'chopped';
  return 'tossed';
}
