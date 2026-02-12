import type { HTMLAttributes } from 'react';

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'elevated';
}

export function Card({
  variant = 'default',
  className = '',
  children,
  ...props
}: CardProps) {
  const base =
    'rounded-3xl p-6 border-2 border-parchment';
  const variants = {
    default: 'bg-white/80 backdrop-blur-sm',
    elevated: 'bg-white shadow-xl',
  };

  return (
    <div className={`${base} ${variants[variant]} ${className}`} {...props}>
      {children}
    </div>
  );
}
