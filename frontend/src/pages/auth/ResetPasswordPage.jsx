import { useParams, useNavigate } from 'react-router-dom';
import { Lock } from 'lucide-react';
import toast from 'react-hot-toast';
import { PageTransition } from '@/components/common/PageTransition';
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input } from '@/components/ui';

export function ResetPasswordPage() {
  const { token } = useParams();
  const navigate = useNavigate();

  const handleSubmit = (event) => {
    event.preventDefault();
    toast.success('Password reset preview completed.');
    navigate('/login');
  };

  return (
    <PageTransition className="mx-auto flex min-h-[72dvh] max-w-md items-center px-4 py-12">
      <Card padding="lg" className="w-full">
        <CardHeader className="text-center">
          <CardTitle className="text-3xl">Choose a new password</CardTitle>
          <CardDescription>
            Token: <code className="rounded bg-ivory-dark px-1.5 py-0.5 text-xs">{token || 'reset'}</code>
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input label="New Password" type="password" required leftIcon={Lock} placeholder="Minimum 8 characters" />
            <Input label="Confirm Password" type="password" required leftIcon={Lock} placeholder="Repeat your password" />
            <Button type="submit" fullWidth>
              Update Password
            </Button>
          </form>
        </CardContent>
      </Card>
    </PageTransition>
  );
}

export default ResetPasswordPage;
