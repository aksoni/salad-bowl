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
    'rounded-lg p-6 border-[3px] border-parchment';
  const variants = {
    default: 'bg-cream/90 backdrop-blur-sm',
    elevated: 'bg-cream shadow-xl',
  };

  return (
    <div className={`${base} ${variants[variant]} ${className}`} {...props}>
      {children}
    </div>
  );
}
