interface TimerProps {
  timeRemaining: number;
  totalTime: number;
}

export function Timer({ timeRemaining, totalTime }: TimerProps) {
  const percentage = (timeRemaining / totalTime) * 100;
  const isLow = timeRemaining <= 10;
  const isCritical = timeRemaining <= 5;

  return (
    <div className="flex flex-col items-center gap-2">
      <div
        className={`text-5xl font-black tabular-nums ${
          isCritical
            ? 'text-tomato animate-pulse'
            : isLow
              ? 'text-carrot'
              : 'text-leaf-dark'
        }`}
      >
        {timeRemaining}
      </div>
      <div className="w-full h-3 bg-parchment rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-1000 ease-linear ${
            isCritical
              ? 'bg-tomato'
              : isLow
                ? 'bg-carrot'
                : 'bg-leaf'
          }`}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}
