import { Link } from 'react-router-dom';
import { Mail, ArrowLeft } from 'lucide-react';
import toast from 'react-hot-toast';
import { PageTransition } from '@/components/common/PageTransition';
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input } from '@/components/ui';

export function ForgotPasswordPage() {
  const handleSubmit = (event) => {
    event.preventDefault();
    toast.success('Password reset flow will send an email once connected.');
  };

  return (
    <PageTransition className="mx-auto flex min-h-[72dvh] max-w-md items-center px-4 py-12">
      <Card padding="lg" className="w-full">
        <CardHeader className="text-center">
          <CardTitle className="text-3xl">Reset password</CardTitle>
          <CardDescription>
            Enter your studio email and we&apos;ll send a secure reset link.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input label="Studio Email" type="email" required leftIcon={Mail} placeholder="studio@example.com" />
            <Button type="submit" fullWidth>
              Send Reset Link
            </Button>
          </form>
          <div className="mt-6 text-center">
            <Link to="/login" className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-charcoal">
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to sign in
            </Link>
          </div>
        </CardContent>
      </Card>
    </PageTransition>
  );
}

export default ForgotPasswordPage;
