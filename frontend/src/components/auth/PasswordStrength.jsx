import { Check } from 'lucide-react';
import { cn } from '@/lib/cn';

export function evaluatePasswordStrength(password = '') {
  const checks = {
    length: password.length >= 8,
    upper: /[A-Z]/.test(password),
    lower: /[a-z]/.test(password),
    number: /\d/.test(password),
    symbol: /[^A-Za-z0-9]/.test(password),
  };

  const score = Object.values(checks).filter(Boolean).length;

  let label = 'Too weak';
  let colorClass = 'bg-danger';
  let textClass = 'text-danger';

  if (score === 2) {
    label = 'Weak';
    colorClass = 'bg-[#c26d27]';
    textClass = 'text-[#c26d27]';
  } else if (score === 3) {
    label = 'Fair';
    colorClass = 'bg-gold';
    textClass = 'text-[#8a6d10]';
  } else if (score === 4) {
    label = 'Good';
    colorClass = 'bg-[#4f8a68]';
    textClass = 'text-success';
  } else if (score === 5) {
    label = 'Strong';
    colorClass = 'bg-success';
    textClass = 'text-success';
  }

  return { checks, score, label, colorClass, textClass };
}

const ruleLabels = [
  { key: 'length', label: '8+ characters' },
  { key: 'upper', label: 'Uppercase letter' },
  { key: 'lower', label: 'Lowercase letter' },
  { key: 'number', label: 'Number' },
];

export function PasswordStrength({ password }) {
  if (!password) return null;

  const { checks, score, label, colorClass, textClass } =
    evaluatePasswordStrength(password);
  const bars = [1, 2, 3, 4];
  const filledBars = Math.min(4, Math.max(1, Math.round((score / 5) * 4)));

  return (
    <div className="space-y-2.5 rounded-xl border border-border/80 bg-cream/80 p-3">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted">Password strength</span>
        <span className={cn('font-semibold', textClass)}>{label}</span>
      </div>

      <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
        {bars.map((bar) => (
          <div
            key={bar}
            className={cn(
              'h-1.5 rounded-full transition-colors duration-300',
              bar <= filledBars ? colorClass : 'bg-ivory-dark'
            )}
          />
        ))}
      </div>

      <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 pt-0.5">
        {ruleLabels.map((rule) => {
          const passed = checks[rule.key];
          return (
            <span
              key={rule.key}
              className={cn(
                'inline-flex items-center gap-1.5 text-[11px] transition-colors',
                passed ? 'text-success font-medium' : 'text-muted'
              )}
            >
              <span
                className={cn(
                  'flex h-3.5 w-3.5 items-center justify-center rounded-full border',
                  passed
                    ? 'border-success bg-success text-white'
                    : 'border-border-strong bg-white'
                )}
              >
                {passed && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
              </span>
              {rule.label}
            </span>
          );
        })}
      </div>
    </div>
  );
}

export default PasswordStrength;
