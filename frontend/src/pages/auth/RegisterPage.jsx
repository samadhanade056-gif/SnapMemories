import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Mail, Lock, User, Camera, Phone, ArrowRight } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth, getRoleHomePath } from '@/context/AuthContext';
import { AuthSplitShell } from '@/components/auth/AuthSplitShell';
import {
  PasswordStrength,
  evaluatePasswordStrength,
} from '@/components/auth/PasswordStrength';
import { Button, Input } from '@/components/ui';

const REGISTER_IMAGE =
  'https://images.unsplash.com/photo-1606800052052-a08af7148866?auto=format&fit=crop&w=1400&q=80';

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

export function RegisterPage() {
  const navigate = useNavigate();
  const { register } = useAuth();

  const [form, setForm] = useState({
    name: '',
    studioName: '',
    phone: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const validate = () => {
    const next = {};
    if (form.name.trim().length < 2) {
      next.name = 'Full name must be at least 2 characters.';
    }
    if (form.studioName.trim().length < 2) {
      next.studioName = 'Studio name must be at least 2 characters.';
    }
    if (form.phone.trim() && !/^[+]?[\d\s()-]{7,20}$/.test(form.phone.trim())) {
      next.phone = 'Please enter a valid phone number.';
    }
    if (!form.email.trim()) {
      next.email = 'Email address is required.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      next.email = 'Please enter a valid email address.';
    }
    const { checks } = evaluatePasswordStrength(form.password);
    if (!checks.length || !checks.upper || !checks.lower || !checks.number) {
      next.password = 'Use 8+ chars with uppercase, lowercase, and a number.';
    }
    if (form.confirmPassword !== form.password) {
      next.confirmPassword = 'Passwords do not match.';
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
      const user = await register({
        name: form.name.trim(),
        studioName: form.studioName.trim(),
        phone: form.phone.trim(),
        email: form.email.trim().toLowerCase(),
        password: form.password,
      });

      navigate(getRoleHomePath(user.role), { replace: true });
    } catch (error) {
      const apiFieldErrors = mapApiFieldErrors(error);
      if (Object.keys(apiFieldErrors).length > 0) {
        setErrors(apiFieldErrors);
      }
      const message = error.friendlyMessage || 'Could not create your account.';
      setFormError(message);
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthSplitShell
      imageUrl={REGISTER_IMAGE}
      imageAlt="Editorial wedding celebration with floral aisle"
      quote="Turn every table QR scan into a breathtaking studio showcase — zero guest login required."
      quoteAuthor="Neha Kulkarni · Ivory & Film Studio"
    >
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gold">
          Start Free
        </p>
        <h1 className="font-serif text-3xl font-semibold text-charcoal sm:text-4xl">
          Create your studio
        </h1>
        <p className="text-sm text-muted">
          Launch your first AI-powered wedding gallery in under two minutes.
        </p>
      </div>

      <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
        {formError && (
          <div
            role="alert"
            className="rounded-xl border border-danger/25 bg-danger-bg px-4 py-3 text-xs font-medium text-danger"
          >
            {formError}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Full Name"
            autoComplete="name"
            required
            leftIcon={User}
            placeholder="Rohan Sharma"
            value={form.name}
            onChange={handleChange('name')}
            error={errors.name}
          />
          <Input
            label="Phone"
            type="tel"
            autoComplete="tel"
            leftIcon={Phone}
            placeholder="+91 98200 12345"
            value={form.phone}
            onChange={handleChange('phone')}
            error={errors.phone}
          />
        </div>

        <Input
          label="Studio Name"
          required
          leftIcon={Camera}
          placeholder="Rohan Fine Art Weddings"
          value={form.studioName}
          onChange={handleChange('studioName')}
          error={errors.studioName}
        />

        <Input
          label="Studio Email"
          type="email"
          autoComplete="email"
          required
          leftIcon={Mail}
          placeholder="rohan@studios.in"
          value={form.email}
          onChange={handleChange('email')}
          error={errors.email}
        />

        <div className="space-y-2">
          <Input
            label="Password"
            type="password"
            autoComplete="new-password"
            required
            leftIcon={Lock}
            placeholder="Create a strong password"
            value={form.password}
            onChange={handleChange('password')}
            error={errors.password}
          />
          <PasswordStrength password={form.password} />
        </div>

        <Input
          label="Confirm Password"
          type="password"
          autoComplete="new-password"
          required
          leftIcon={Lock}
          placeholder="Re-enter your password"
          value={form.confirmPassword}
          onChange={handleChange('confirmPassword')}
          error={errors.confirmPassword}
        />

        <Button
          type="submit"
          size="lg"
          fullWidth
          isLoading={isSubmitting}
          loadingText="Creating studio…"
          rightIcon={ArrowRight}
        >
          Create Studio Account
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-muted">
        Already have an account?{' '}
        <Link
          to="/login"
          className="font-semibold text-charcoal underline decoration-gold/60 underline-offset-4 transition-colors hover:text-gold"
        >
          Sign in
        </Link>
      </p>
    </AuthSplitShell>
  );
}

export default RegisterPage;
