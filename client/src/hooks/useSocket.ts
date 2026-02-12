import { useEffect } from 'react';
import { socket } from '../lib/socket';
import { useGameStore } from '../store/gameStore';

export function useSocket() {
  const { setGameState, setCurrentWord, setError, setMyId, setSessionToken } =
    useGameStore();

  useEffect(() => {
    socket.connect();

    socket.on('connect', () => {
      if (socket.id) {
        setMyId(socket.id);
      }

      // Attempt to rejoin if we have a saved session token
      const savedToken = useGameStore.getState().sessionToken;
      if (savedToken) {
        socket.emit('room:rejoin', { sessionToken: savedToken });
      }
    });

    socket.on('game:state', (state) => {
      setGameState(state);
    });

    socket.on('game:session', ({ sessionToken: token }) => {
      setSessionToken(token);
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
      // If rejoin failed, silently clear stale session — don't show error
      if (message === 'Session expired. Please rejoin.') {
        useGameStore.getState().reset();
        return;
      }
      setError(message);
      // Auto-dismiss after 3 seconds
      setTimeout(() => {
        useGameStore.setState((prev) =>
          prev.error === message ? { error: null } : prev
        );
      }, 3000);
    });

    return () => {
      socket.off('connect');
      socket.off('game:state');
      socket.off('game:session');
      socket.off('turn:word');
      socket.off('turn:tick');
      socket.off('game:error');
      socket.disconnect();
    };
  }, [setGameState, setCurrentWord, setError, setMyId, setSessionToken]);
}
