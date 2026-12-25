import { Link } from 'react-router-dom';
import { Images, ScanFace, Users, HardDrive, Plus, Upload, QrCode, ArrowUpRight } from 'lucide-react';
import { PageTransition } from '@/components/common/PageTransition';
import { Badge, Button, Card, CardDescription, CardHeader, CardTitle } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';

const stats = [
  { label: 'Active Weddings', value: '8', hint: '2 live this weekend', icon: Images },
  { label: 'Indexed Photos', value: '14,820', hint: '99.2% face indexed', icon: ScanFace },
  { label: 'Guest Searches', value: '3,412', hint: '+28% vs last month', icon: Users },
  { label: 'Storage Used', value: '62 GB', hint: 'of 250 GB Pro quota', icon: HardDrive },
];

const demoEvents = [
  { id: 'demo-01', couple: 'Aarav & Ananya', date: 'Dec 19, 2026', photos: 1248, status: 'Live', slug: 'aarav-ananya' },
  { id: 'demo-02', couple: 'Meera & Kabir', date: 'Jan 08, 2027', photos: 842, status: 'Indexing', slug: 'meera-kabir' },
  { id: 'demo-03', couple: 'Diya & Vikram', date: 'Jan 24, 2027', photos: 0, status: 'Draft', slug: 'diya-vikram' },
];

export function DashboardOverviewPage() {
  const { user } = useAuth();
  const greetingName = user?.studioName || user?.name || 'Photographer';

  return (
    <PageTransition className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <Badge variant="gold" dot>Studio Workspace</Badge>
          <h1 className="mt-2.5 font-serif text-3xl font-semibold text-charcoal sm:text-4xl">
            Welcome back, {greetingName}
          </h1>
          <p className="mt-1.5 text-sm text-muted">
            Monitor uploads, AI face-indexing queues, and guest engagement across your weddings.
          </p>
        </div>
        <Link to="/dashboard/events/new">
          <Button leftIcon={Plus}>Create Wedding Event</Button>
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.label} hoverable padding="md">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium uppercase tracking-wider text-muted">
                  {item.label}
                </span>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blush-soft text-gold">
                  <Icon className="h-4.5 w-4.5" />
                </span>
              </div>
              <p className="mt-4 font-serif text-3xl font-semibold text-charcoal">
                {item.value}
              </p>
              <p className="mt-1 text-xs text-muted">{item.hint}</p>
            </Card>
          );
        })}
      </div>

      <Card padding="none" className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-border px-6 py-5">
          <div>
            <CardTitle>Recent Wedding Events</CardTitle>
            <CardDescription>Sample data — will hydrate from MongoDB API.</CardDescription>
          </div>
          <Link to="/dashboard/events" className="text-xs font-semibold text-gold hover:text-gold-hover">
            View all →
          </Link>
        </div>

        <div className="divide-y divide-border/70">
          {demoEvents.map((event) => (
            <div
              key={event.id}
              className="flex flex-col gap-3 px-6 py-4 transition-colors hover:bg-ivory/60 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <div className="flex items-center gap-2.5">
                  <Link
                    to={`/dashboard/events/${event.id}`}
                    className="font-serif text-lg font-semibold text-charcoal hover:text-gold"
                  >
                    {event.couple}
                  </Link>
                  <Badge
                    variant={
                      event.status === 'Live'
                        ? 'success'
                        : event.status === 'Indexing'
                          ? 'warning'
                          : 'outline'
                    }
                    size="sm"
                    dot={event.status !== 'Draft'}
                  >
                    {event.status}
                  </Badge>
                </div>
                <p className="mt-0.5 text-xs text-muted">
                  {event.date} · {event.photos.toLocaleString()} photos
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Link to={`/dashboard/events/${event.id}/upload`}>
                  <Button variant="outline" size="sm" leftIcon={Upload}>Upload</Button>
                </Link>
                <Link to={`/dashboard/events/${event.id}/qr`}>
                  <Button variant="ghost" size="sm" leftIcon={QrCode}>QR</Button>
                </Link>
                <Link to={`/g/${event.slug}`}>
                  <Button variant="ghost" size="sm" rightIcon={ArrowUpRight}>Guest</Button>
                </Link>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </PageTransition>
  );
}

export default DashboardOverviewPage;
