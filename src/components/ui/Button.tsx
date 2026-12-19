import React from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'success';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[#7139D8] text-white hover:bg-[#5F2BC2] shadow-sm shadow-[#7139D8]/25 focus-visible:ring-[#7139D8]',
  secondary:
    'bg-[#F1EBFF] text-[#7139D8] hover:bg-[#E5DAFF] focus-visible:ring-[#7139D8]',
  outline:
    'bg-white text-[#38205F] border border-[#E5E1F2] hover:bg-[#F7F6FC] hover:border-[#D2CBEB] focus-visible:ring-[#7139D8]',
  ghost:
    'bg-transparent text-[#5E547A] hover:bg-[#F3F0FA] hover:text-[#38205F] focus-visible:ring-[#7139D8]',
  success:
    'bg-[#24B47E] text-white hover:bg-[#1E9B6C] shadow-sm shadow-[#24B47E]/25 focus-visible:ring-[#24B47E]',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs rounded-xl gap-1.5',
  md: 'h-10 px-4 text-sm rounded-xl gap-2',
  lg: 'h-11 px-5 text-sm rounded-2xl gap-2',
};

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  leftIcon,
  rightIcon,
  className = '',
  disabled,
  children,
  ...rest
}) => {
  return (
    <button
      disabled={disabled}
      className={`inline-flex items-center justify-center font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...rest}
    >
      {leftIcon}
      {children}
      {rightIcon}
    </button>
  );
};
