import { create } from 'zustand';
import type { GameState } from '@shared/types';
import { clearRoomCodeFromURL } from '../lib/router';

interface GameStore {
  gameState: GameState | null;
  currentWord: string | null;
  error: string | null;
  myId: string | null;
  sessionToken: string | null;
  showHelp: boolean;
  setGameState: (state: GameState) => void;
  setCurrentWord: (word: string | null) => void;
  setError: (error: string | null) => void;
  setMyId: (id: string) => void;
  setSessionToken: (token: string) => void;
  setShowHelp: (show: boolean) => void;
  reset: () => void;
}

const STORAGE_KEY = 'salad-bowl-session';

export const useGameStore = create<GameStore>((set) => ({
  gameState: null,
  currentWord: null,
  error: null,
  myId: null,
  sessionToken: localStorage.getItem(STORAGE_KEY),
  showHelp: false,
  setGameState: (gameState) => set({ gameState, error: null }),
  setCurrentWord: (currentWord) => set({ currentWord }),
  setError: (error) => set({ error }),
  setMyId: (myId) => set({ myId }),
  setSessionToken: (sessionToken) => {
    localStorage.setItem(STORAGE_KEY, sessionToken);
    set({ sessionToken });
  },
  setShowHelp: (showHelp) => set({ showHelp }),
  reset: () => {
    localStorage.removeItem(STORAGE_KEY);
    clearRoomCodeFromURL();
    set({ gameState: null, currentWord: null, error: null, sessionToken: null });
  },
}));
