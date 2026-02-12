import { motion } from 'motion/react';

export function WaitingForHost() {
  return (
    <div className="flex items-center justify-center gap-1 text-soil-light font-semibold py-4">
      <span>Waiting for host</span>
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          animate={{ y: [0, -6, 0] }}
          transition={{
            duration: 0.6,
            repeat: Infinity,
            delay: i * 0.15,
          }}
          className="inline-block"
        >
          .
        </motion.span>
      ))}
    </div>
  );
}
