// What a player can write on a slip: a word, name or short phrase
export const MAX_WORDS_PER_SLIP = 5;

export function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}
