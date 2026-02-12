import { useEffect } from 'react';
import { socket } from '../lib/socket';
import { useGameStore } from '../store/gameStore';

export function useSocket() {
  const { setGameState, setCurrentWord, setError, setMyId } = useGameStore();

  useEffect(() => {
    socket.connect();

    socket.on('connect', () => {
      if (socket.id) {
        setMyId(socket.id);
      }
    });

    socket.on('game:state', (state) => {
      setGameState(state);
    });

    socket.on('turn:word', ({ word }) => {
      setCurrentWord(word);
    });

    socket.on('turn:tick', ({ timeRemaining }) => {
      useGameStore.setState((prev) => {
        if (!prev.gameState?.currentTurn) return prev;
        return {
          gameState: {
            ...prev.gameState,
            currentTurn: {
              ...prev.gameState.currentTurn,
              timeRemaining,
            },
          },
        };
      });
    });

    socket.on('game:error', ({ message }) => {
      setError(message);
    });

    return () => {
      socket.off('connect');
      socket.off('game:state');
      socket.off('turn:word');
      socket.off('turn:tick');
      socket.off('game:error');
      socket.disconnect();
    };
  }, [setGameState, setCurrentWord, setError, setMyId]);
}
