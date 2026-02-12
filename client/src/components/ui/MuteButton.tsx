import { useState } from 'react';
import { isMuted, setMuted } from '../../lib/sounds';

export function MuteButton() {
  const [muted, setMutedState] = useState(isMuted);

  const toggle = () => {
    const next = !muted;
    setMuted(next);
    setMutedState(next);
  };

  return (
    <button
      onClick={toggle}
      className="fixed top-3 right-13 z-40 w-9 h-9 rounded-full bg-eggplant/90 text-white font-black text-sm flex items-center justify-center shadow-md hover:bg-eggplant transition-colors cursor-pointer border-[2px] border-parchment/50"
      aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
      title={muted ? 'Unmute sounds' : 'Mute sounds'}
    >
      {muted ? '🔇' : '🔊'}
    </button>
  );
}
