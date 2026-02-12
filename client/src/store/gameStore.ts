import { create } from 'zustand';
import type { GameState } from '@shared/types';

interface GameStore {
  gameState: GameState | null;
  currentWord: string | null;
  error: string | null;
  myId: string | null;
  setGameState: (state: GameState) => void;
  setCurrentWord: (word: string | null) => void;
  setError: (error: string | null) => void;
  setMyId: (id: string) => void;
  reset: () => void;
}

export const useGameStore = create<GameStore>((set) => ({
  gameState: null,
  currentWord: null,
  error: null,
  myId: null,
  setGameState: (gameState) => set({ gameState, error: null }),
  setCurrentWord: (currentWord) => set({ currentWord }),
  setError: (error) => set({ error }),
  setMyId: (myId) => set({ myId }),
  reset: () => set({ gameState: null, currentWord: null, error: null }),
}));
