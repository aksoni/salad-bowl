import { useEffect } from 'react';
import { socket } from '../lib/socket';
import { useGameStore } from '../store/gameStore';
import { getRoomCodeFromURL, setRoomCodeInURL } from '../lib/router';

export function useSocket() {
  const { setGameState, setCurrentWord, setError, setMyId, setSessionToken } =
    useGameStore();

  useEffect(() => {
    socket.connect();

    socket.on('connect', () => {
      if (socket.id) {
        setMyId(socket.id);
      }

      // If URL has a room code that differs from our session, clear stale session
      const urlCode = getRoomCodeFromURL();
      const savedToken = useGameStore.getState().sessionToken;
      if (urlCode && savedToken) {
        // We'll try to rejoin; if the session's room differs from URL, the
        // game:state handler will update the URL anyway
        socket.emit('room:rejoin', { sessionToken: savedToken });
      } else if (savedToken) {
        socket.emit('room:rejoin', { sessionToken: savedToken });
      }
    });

    socket.on('game:state', (state) => {
      setGameState(state);
      setRoomCodeInURL(state.roomCode);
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

    // Phones drop the connection while another app is in front. When the page is back, reconnect
    // at once rather than waiting on the retry timer; and if the connection still looks alive,
    // check that it is, since it can die without the page noticing
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      if (!socket.connected) {
        socket.disconnect().connect();
        return;
      }
      socket.timeout(4000).emit('connection:check', (err) => {
        if (err) socket.disconnect().connect();
      });
    };
    document.addEventListener('visibilitychange', onVisible);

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
      document.removeEventListener('visibilitychange', onVisible);
      socket.disconnect();
    };
  }, [setGameState, setCurrentWord, setError, setMyId, setSessionToken]);
}
