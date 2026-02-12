import type { ButtonHTMLAttributes } from 'react';

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost';
type Size = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
}

const variantClasses: Record<Variant, string> = {
  primary:
    'bg-leaf text-cream border-[3px] border-leaf-dark hover:bg-leaf-dark active:bg-leaf-dark shadow-md hover:shadow-lg',
  secondary:
    'bg-carrot text-cream border-[3px] border-carrot-dark hover:bg-carrot-dark active:bg-carrot-dark shadow-md hover:shadow-lg',
  danger:
    'bg-tomato text-cream border-[3px] border-tomato-dark hover:bg-tomato-dark active:bg-tomato-dark shadow-md hover:shadow-lg',
  ghost:
    'bg-transparent text-cream border-[3px] border-transparent hover:bg-parchment/20 active:bg-parchment/30',
};

const sizeClasses: Record<Size, string> = {
  sm: 'px-4 py-2 text-sm rounded-lg',
  md: 'px-6 py-3 text-base rounded-lg',
  lg: 'px-8 py-4 text-lg rounded-lg',
};

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      className={`font-bold transition-all duration-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
