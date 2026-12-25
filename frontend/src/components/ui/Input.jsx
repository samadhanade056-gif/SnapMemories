import { forwardRef, useId, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { cn } from '@/lib/cn';

export const Input = forwardRef(function Input(
  {
    label,
    helperText,
    error,
    type = 'text',
    id,
    leftIcon: LeftIcon,
    rightIcon: RightIcon,
    rightElement,
    containerClassName,
    className,
    required = false,
    disabled = false,
    ...props
  },
  ref
) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const helperId = `${inputId}-helper`;
  const errorId = `${inputId}-error`;
  const [showPassword, setShowPassword] = useState(false);

  const isPassword = type === 'password';
  const resolvedType = isPassword ? (showPassword ? 'text' : 'password') : type;

  return (
    <div className={cn('w-full space-y-1.5', containerClassName)}>
      {label && (
        <label
          htmlFor={inputId}
          className="block text-sm font-medium text-charcoal/90"
        >
          {label}
          {required && (
            <span className="ml-1 text-gold" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}

      <div className="relative">
        {LeftIcon && (
          <LeftIcon
            aria-hidden="true"
            className={cn(
              'pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 transition-colors',
              error ? 'text-danger' : 'text-muted'
            )}
          />
        )}

        <input
          ref={ref}
          id={inputId}
          type={resolvedType}
          disabled={disabled}
          required={required}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : helperText ? helperId : undefined}
          className={cn(
            'h-11 w-full rounded-xl border bg-cream px-3.5 text-sm text-charcoal placeholder:text-muted-light',
            'transition-all duration-200 shadow-xs',
            'hover:border-border-strong focus:border-gold focus:bg-white focus:outline-none focus:ring-3 focus:ring-gold/15',
            'disabled:cursor-not-allowed disabled:bg-ivory-dark/70 disabled:text-muted',
            error
              ? 'border-danger/70 focus:border-danger focus:ring-danger/15'
              : 'border-border',
            LeftIcon && 'pl-10',
            (RightIcon || rightElement || isPassword) && 'pr-11',
            className
          )}
          {...props}
        />

        {isPassword && (
          <button
            type="button"
            tabIndex={-1}
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-muted transition-colors hover:bg-ivory-dark hover:text-charcoal"
          >
            {showPassword ? (
              <EyeOff className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Eye className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        )}

        {!isPassword && rightElement && (
          <div className="absolute right-2.5 top-1/2 -translate-y-1/2">
            {rightElement}
          </div>
        )}

        {!isPassword && !rightElement && RightIcon && (
          <RightIcon
            aria-hidden="true"
            className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
          />
        )}
      </div>

      {error ? (
        <p id={errorId} role="alert" className="text-xs font-medium text-danger">
          {error}
        </p>
      ) : helperText ? (
        <p id={helperId} className="text-xs text-muted">
          {helperText}
        </p>
      ) : null}
    </div>
  );
});

export const Textarea = forwardRef(function Textarea(
  {
    label,
    helperText,
    error,
    id,
    rows = 4,
    containerClassName,
    className,
    required = false,
    disabled = false,
    ...props
  },
  ref
) {
  const generatedId = useId();
  const textareaId = id || generatedId;
  const helperId = `${textareaId}-helper`;
  const errorId = `${textareaId}-error`;

  return (
    <div className={cn('w-full space-y-1.5', containerClassName)}>
      {label && (
        <label
          htmlFor={textareaId}
          className="block text-sm font-medium text-charcoal/90"
        >
          {label}
          {required && (
            <span className="ml-1 text-gold" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}

      <textarea
        ref={ref}
        id={textareaId}
        rows={rows}
        disabled={disabled}
        required={required}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : helperText ? helperId : undefined}
        className={cn(
          'w-full resize-y rounded-xl border bg-cream px-3.5 py-3 text-sm text-charcoal placeholder:text-muted-light',
          'transition-all duration-200 shadow-xs',
          'hover:border-border-strong focus:border-gold focus:bg-white focus:outline-none focus:ring-3 focus:ring-gold/15',
          'disabled:cursor-not-allowed disabled:bg-ivory-dark/70 disabled:text-muted',
          error
            ? 'border-danger/70 focus:border-danger focus:ring-danger/15'
            : 'border-border',
          className
        )}
        {...props}
      />

      {error ? (
        <p id={errorId} role="alert" className="text-xs font-medium text-danger">
          {error}
        </p>
      ) : helperText ? (
        <p id={helperId} className="text-xs text-muted">
          {helperText}
        </p>
      ) : null}
    </div>
  );
});

export default Input;
