import { Sparkles, Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageTransition } from '@/components/common/PageTransition';
import { Badge, Button, Card, CardDescription, CardHeader, CardTitle } from '@/components/ui';

const plans = [
  {
    name: 'Boutique',
    price: '₹1,999',
    cadence: '/month',
    description: 'Perfect for solo wedding photographers starting with AI galleries.',
    features: ['5 active wedding events', '10,000 indexed photos', 'Custom QR table cards'],
    variant: 'default',
  },
  {
    name: 'Editorial Pro',
    price: '₹4,999',
    cadence: '/month',
    description: 'Built for growing studios covering multi-day destination weddings.',
    features: ['Unlimited events', '75,000 indexed photos', 'Real-time Socket.IO uploads', 'Custom studio branding'],
    badge: 'Most Popular',
    variant: 'blush',
  },
  {
    name: 'Atelier',
    price: '₹9,999',
    cadence: '/month',
    description: 'High-volume teams requiring priority GPU face indexing and SLA.',
    features: ['Unlimited team members', '250,000 indexed photos', 'Priority AI queue', 'Dedicated support'],
    variant: 'default',
  },
];

export function PricingPage() {
  return (
    <PageTransition className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
      <div className="mx-auto max-w-2xl text-center space-y-3">
        <Badge variant="gold" icon={Sparkles}>Razorpay Billing Ready</Badge>
        <h1 className="font-serif text-4xl font-semibold text-charcoal sm:text-5xl">
          Simple pricing for timeless studios
        </h1>
        <p className="text-sm leading-relaxed text-muted sm:text-base">
          Choose the tier that matches your wedding season. Upgrade or pause anytime.
        </p>
      </div>

      <div className="mt-12 grid gap-6 md:grid-cols-3">
        {plans.map((plan) => (
          <Card key={plan.name} variant={plan.variant} hoverable padding="lg" className="flex flex-col">
            <CardHeader className="p-0 pb-6">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-2xl">{plan.name}</CardTitle>
                {plan.badge && <Badge variant="gold">{plan.badge}</Badge>}
              </div>
              <div className="mt-3 flex items-baseline gap-1">
                <span className="font-serif text-4xl font-semibold text-charcoal">{plan.price}</span>
                <span className="text-sm text-muted">{plan.cadence}</span>
              </div>
              <CardDescription className="pt-2">{plan.description}</CardDescription>
            </CardHeader>

            <ul className="flex-1 space-y-3 border-t border-border/80 py-6 text-sm text-charcoal/90">
              {plan.features.map((item) => (
                <li key={item} className="flex items-center gap-2.5">
                  <Check className="h-4 w-4 shrink-0 text-gold" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <Link to="/register">
              <Button variant={plan.badge ? 'gold' : 'outline'} fullWidth>
                Choose {plan.name}
              </Button>
            </Link>
          </Card>
        ))}
      </div>
    </PageTransition>
  );
}

export default PricingPage;
