import type { ButtonHTMLAttributes } from 'react';

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost';
type Size = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
}

// Chunky game buttons: a darker edge underneath (a solid shadow) that the face sinks into when
// pressed, so a tap feels like pushing a real button
const PRESSABLE =
  'hover:brightness-110 active:translate-y-[3px] disabled:translate-y-0 disabled:brightness-100';

const variantClasses: Record<Variant, string> = {
  primary: `bg-leaf text-cream shadow-[0_5px_0_var(--color-leaf-dark)] active:shadow-[0_2px_0_var(--color-leaf-dark)] ${PRESSABLE}`,
  secondary: `bg-carrot text-cream shadow-[0_5px_0_var(--color-carrot-dark)] active:shadow-[0_2px_0_var(--color-carrot-dark)] ${PRESSABLE}`,
  danger: `bg-tomato text-cream shadow-[0_5px_0_var(--color-tomato-dark)] active:shadow-[0_2px_0_var(--color-tomato-dark)] ${PRESSABLE}`,
  ghost: 'bg-transparent text-cream hover:bg-parchment/20 active:bg-parchment/30',
};

const sizeClasses: Record<Size, string> = {
  sm: 'px-4 py-2 text-sm rounded-xl',
  md: 'px-6 py-3 text-base rounded-xl',
  lg: 'px-8 py-4 text-lg rounded-2xl',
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
      className={`font-bold transition-[transform,box-shadow,filter,background-color] duration-100 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
