import { useState } from 'react';
import { isMuted, setMuted } from '../../lib/sounds';
import { useGameStore } from '../../store/gameStore';

const ICON_BUTTON =
  'w-9 h-9 rounded-full bg-eggplant/90 text-cream flex items-center justify-center shadow-md hover:bg-eggplant transition-colors cursor-pointer border-2 border-parchment/50';

// Mute and help, in a row of their own above every screen so nothing slides underneath them
export function TopBar() {
  const setShowHelp = useGameStore((s) => s.setShowHelp);

  return (
    <header className="flex justify-end gap-2 px-3 pt-3 relative z-40">
      <MuteButton />
      <button
        onClick={() => setShowHelp(true)}
        className={`${ICON_BUTTON} font-black text-base`}
        aria-label="How to play"
        title="How to play"
      >
        ?
      </button>
    </header>
  );
}

function MuteButton() {
  const [muted, setMutedState] = useState(isMuted);

  const toggle = () => {
    const next = !muted;
    setMuted(next);
    setMutedState(next);
  };

  return (
    <button
      onClick={toggle}
      className={ICON_BUTTON}
      aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
      title={muted ? 'Unmute sounds' : 'Mute sounds'}
    >
      <svg
        viewBox="0 0 24 24"
        className="w-5 h-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" />
        {muted ? (
          <path d="M16 9.5l5 5M21 9.5l-5 5" />
        ) : (
          <>
            <path d="M15.5 9.5a3.5 3.5 0 0 1 0 5" />
            <path d="M18 7a7 7 0 0 1 0 10" />
          </>
        )}
      </svg>
    </button>
  );
}
