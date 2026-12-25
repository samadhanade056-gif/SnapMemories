import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Mail, Lock, ArrowRight } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth, getRoleHomePath } from '@/context/AuthContext';
import { AuthSplitShell } from '@/components/auth/AuthSplitShell';
import { Button, Input } from '@/components/ui';

const LOGIN_IMAGE =
  'https://images.unsplash.com/photo-1583939003579-730e3918a45a?auto=format&fit=crop&w=1400&q=80';

function mapApiFieldErrors(error) {
  const fieldErrors = {};
  const list = error?.response?.data?.errors;
  if (Array.isArray(list)) {
    for (const item of list) {
      if (item?.field && item?.message) {
        fieldErrors[item.field] = item.message;
      }
    }
  }
  return fieldErrors;
}

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();

  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const validate = () => {
    const next = {};
    if (!form.email.trim()) {
      next.email = 'Email address is required.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      next.email = 'Please enter a valid email address.';
    }
    if (!form.password) {
      next.password = 'Password is required.';
    }
    return next;
  };

  const handleChange = (field) => (event) => {
    setForm((prev) => ({ ...prev, [field]: event.target.value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: '' }));
    if (formError) setFormError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const validationErrors = validate();
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setIsSubmitting(true);
    setFormError('');
    try {
      const user = await login({
        email: form.email.trim().toLowerCase(),
        password: form.password,
      });

      const fromPath = location.state?.from?.pathname;
      const target =
        fromPath &&
        ((user.role === 'admin' && fromPath.startsWith('/admin')) ||
          fromPath.startsWith('/dashboard'))
          ? fromPath
          : getRoleHomePath(user.role);

      navigate(target, { replace: true });
    } catch (error) {
      const apiFieldErrors = mapApiFieldErrors(error);
      if (Object.keys(apiFieldErrors).length > 0) {
        setErrors(apiFieldErrors);
      }
      const message = error.friendlyMessage || 'Invalid email or password.';
      setFormError(message);
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthSplitShell
      imageUrl={LOGIN_IMAGE}
      imageAlt="Romantic wedding couple portrait in warm editorial lighting"
      quote="Every wedding gallery becomes a living memory the moment guests see themselves smile."
      quoteAuthor="Rohan Malhotra · Fine Art Wedding Studio"
    >
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gold">
          Welcome Back
        </p>
        <h1 className="font-serif text-3xl font-semibold text-charcoal sm:text-4xl">
          Sign in to your studio
        </h1>
        <p className="text-sm text-muted">
          Manage your wedding events, live uploads, and AI face-search galleries.
        </p>
      </div>

      <form onSubmit={handleSubmit} noValidate className="mt-7 space-y-4">
        {formError && (
          <div
            role="alert"
            className="rounded-xl border border-danger/25 bg-danger-bg px-4 py-3 text-xs font-medium text-danger"
          >
            {formError}
          </div>
        )}

        <Input
          label="Email Address"
          type="email"
          autoComplete="email"
          required
          leftIcon={Mail}
          placeholder="studio@example.com"
          value={form.email}
          onChange={handleChange('email')}
          error={errors.email}
        />

        <Input
          label="Password"
          type="password"
          autoComplete="current-password"
          required
          leftIcon={Lock}
          placeholder="Enter your password"
          value={form.password}
          onChange={handleChange('password')}
          error={errors.password}
        />

        <div className="flex items-center justify-end">
          <Link
            to="/forgot-password"
            className="text-xs font-medium text-gold transition-colors hover:text-gold-hover"
          >
            Forgot password?
          </Link>
        </div>

        <Button
          type="submit"
          size="lg"
          fullWidth
          isLoading={isSubmitting}
          loadingText="Signing in…"
          rightIcon={ArrowRight}
        >
          Sign in
        </Button>
      </form>

      <p className="mt-7 text-center text-sm text-muted">
        New to SnapMemories?{' '}
        <Link
          to="/register"
          className="font-semibold text-charcoal underline decoration-gold/60 underline-offset-4 transition-colors hover:text-gold"
        >
          Create your studio
        </Link>
      </p>
    </AuthSplitShell>
  );
}

export default LoginPage;
