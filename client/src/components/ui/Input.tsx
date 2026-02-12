import type { InputHTMLAttributes } from 'react';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
}

export function Input({ label, error, className = '', ...props }: InputProps) {
  return (
    <div className="flex flex-col gap-1">
      {label && (
        <label className="text-sm font-bold text-soil-light">{label}</label>
      )}
      <input
        className={`px-4 py-3 rounded-lg border-[3px] border-parchment bg-cream text-soil font-semibold text-lg placeholder:text-soil-light/40 focus:outline-none focus:border-leaf focus:ring-2 focus:ring-leaf/20 transition-all ${
          error ? 'border-tomato focus:border-tomato focus:ring-tomato/20' : ''
        } ${className}`}
        {...props}
      />
      {error && <p className="text-sm text-tomato-dark font-semibold">{error}</p>}
    </div>
  );
}
