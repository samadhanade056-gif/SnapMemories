import { describe, expect, it } from 'vitest';
import { cn } from '@/lib/cn';
import { evaluatePasswordStrength } from '@/components/auth/PasswordStrength';
import { extractApiErrorMessage } from '@/services/api';

describe('SnapMemories — Critical Frontend Utilities', () => {
  it('cn joins conditional class names accurately', () => {
    expect(cn('base', false, null, 'active', { hidden: false, flex: true })).toBe(
      'base active flex'
    );
  });

  it('evaluatePasswordStrength scores weak and strong passwords correctly', () => {
    const weak = evaluatePasswordStrength('abc');
    expect(weak.score).toBeLessThan(2);
    expect(weak.label).toBe('Too weak');

    const strong = evaluatePasswordStrength('Wedding@2026');
    expect(strong.score).toBe(5);
    expect(strong.label).toBe('Strong');
  });

  it('extractApiErrorMessage extracts validation and network messages cleanly', () => {
    expect(
      extractApiErrorMessage({
        response: { data: { errors: [{ field: 'email', message: 'Invalid email' }] } },
      })
    ).toBe('Invalid email');

    expect(extractApiErrorMessage({ message: 'Network Error' })).toContain(
      'Unable to reach the server'
    );
  });
});
