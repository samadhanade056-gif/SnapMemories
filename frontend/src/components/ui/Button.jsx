import { forwardRef } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/cn';
import { Spinner } from './Spinner';

const variantStyles = {
  primary:
    'bg-gold text-white border border-gold shadow-gold hover:bg-gold-hover hover:border-gold-hover active:bg-[#9e7d19]',
  gold:
    'bg-gold text-white border border-gold shadow-gold hover:bg-gold-hover hover:border-gold-hover active:bg-[#9e7d19]',
  charcoal:
    'bg-charcoal text-ivory border border-charcoal shadow-soft hover:bg-charcoal-soft active:bg-black',
  outline:
    'bg-cream/60 text-charcoal border border-border-strong hover:border-charcoal hover:bg-cream active:bg-ivory-dark',
  ghost:
    'bg-transparent text-charcoal border border-transparent hover:bg-ivory-dark/80 active:bg-ivory-dark',
  blush:
    'bg-blush text-charcoal border border-blush-deep/40 hover:bg-blush-deep/35 active:bg-blush-deep/50',
  danger:
    'bg-danger text-white border border-danger hover:bg-[#842323] active:bg-[#6e1c1c]',
};

const sizeStyles = {
  sm: 'h-9 px-3.5 text-xs gap-1.5 rounded-xl',
  md: 'h-11 px-5 text-sm gap-2 rounded-xl',
  lg: 'h-12 px-6.5 text-sm gap-2.5 rounded-2xl',
  icon: 'h-10 w-10 p-0 rounded-xl',
};

const spinnerVariantByButton = {
  primary: 'white',
  gold: 'white',
  charcoal: 'white',
  danger: 'white',
  outline: 'charcoal',
  ghost: 'charcoal',
  blush: 'charcoal',
};

export const Button = forwardRef(function Button(
  {
    children,
    variant = 'primary',
    size = 'md',
    type = 'button',
    isLoading = false,
    loadingText,
    disabled = false,
    fullWidth = false,
    leftIcon: LeftIcon,
    rightIcon: RightIcon,
    className,
    ...props
  },
  ref
) {
  const isDisabled = disabled || isLoading;

  return (
    <motion.button
      ref={ref}
      type={type}
      disabled={isDisabled}
      whileTap={isDisabled ? undefined : { scale: 0.985 }}
      transition={{ duration: 0.12 }}
      className={cn(
        'inline-flex items-center justify-center font-medium whitespace-nowrap select-none transition-all duration-200',
        'disabled:opacity-55 disabled:cursor-not-allowed disabled:shadow-none',
        variantStyles[variant] || variantStyles.primary,
        sizeStyles[size] || sizeStyles.md,
        fullWidth && 'w-full',
        className
      )}
      {...props}
    >
      {isLoading ? (
        <>
          <Spinner
            size="sm"
            variant={spinnerVariantByButton[variant] || 'white'}
          />
          {loadingText ? <span>{loadingText}</span> : children}
        </>
      ) : (
        <>
          {LeftIcon && <LeftIcon className="h-4 w-4 shrink-0" aria-hidden="true" />}
          {children}
          {RightIcon && <RightIcon className="h-4 w-4 shrink-0" aria-hidden="true" />}
        </>
      )}
    </motion.button>
  );
});

export default Button;
