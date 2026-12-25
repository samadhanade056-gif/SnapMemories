import { ShieldCheck, Trash2, Lock, Clock, Mail, Eye } from 'lucide-react';
import { PageTransition } from '@/components/common/PageTransition';
import { Badge, Card } from '@/components/ui';

const sections = [
  {
    icon: Eye,
    title: '1. What We Process & Why',
    body: 'SnapMemories enables wedding guests to discover their own photos inside a specific event gallery. When a guest opts in to AI Selfie Search, we temporarily convert the selfie into a 512-dimensional mathematical vector strictly for one-time similarity matching inside that event.',
  },
  {
    icon: ShieldCheck,
    title: '2. Explicit Consent & Guest Choice',
    body: 'Selfie search is always optional. Guests must explicitly check a consent notice before using their camera or uploading a selfie, and can always choose "Browse All Photos Instead" with zero facial recognition. Minimal consent audit records store timestamp, event ID, and purpose.',
  },
  {
    icon: Lock,
    title: '3. Security & Encryption at Rest',
    body: 'All API traffic runs over TLS. Authentication uses httpOnly JWT cookies and bcrypt password hashing. Shooter/FTP credentials are stored exclusively as cryptographic hashes. Sensitive biometric metadata is encrypted at rest using AES-256-GCM, and every event is isolated by keyword-indexed eventId filters inside Qdrant.',
  },
  {
    icon: Clock,
    title: '4. Automatic Deletion Policy',
    body: 'Guest search selfies are processed strictly in RAM and discarded immediately after matching — they are never saved to disk or cloud storage. Event face vectors stored for gallery indexing are automatically purged on a configurable schedule (default: 30 days after the event date or upon gallery expiry).',
  },
  {
    icon: Trash2,
    title: '5. Right to Immediate Erasure',
    body: 'Guests can click "Delete my face data" right inside the search results to erase their consent record and session data instantly, or report a false match with "Not me". Event photographers and admins can trigger a complete biometric wipe for any event at any time.',
  },
  {
    icon: Mail,
    title: '6. Contact & Compliance',
    body: 'For takedown requests, privacy inquiries, or DPDP Act / GDPR / BIPA compliance requests, email privacy@snapmemories.ai. Verified photo takedown requests are reviewed through our moderated admin queue and audit logged.',
  },
];

export function PrivacyPage() {
  return (
    <PageTransition className="mx-auto max-w-4xl space-y-10 px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
      <div className="space-y-3 text-center">
        <Badge variant="gold" icon={ShieldCheck}>
          Biometric Privacy &amp; Trust
        </Badge>
        <h1 className="font-serif text-4xl font-semibold text-charcoal sm:text-5xl">
          Privacy Policy
        </h1>
        <p className="mx-auto max-w-2xl text-sm leading-relaxed text-muted sm:text-base">
          Effective December 2026 · Built with privacy-by-design for weddings, studios, and every guest who steps in front of the lens.
        </p>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        {sections.map((section) => {
          const Icon = section.icon;
          return (
            <Card key={section.title} padding="lg" className="space-y-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blush-soft text-gold">
                <Icon className="h-5 w-5" strokeWidth={1.7} />
              </div>
              <h2 className="font-serif text-xl font-semibold text-charcoal">
                {section.title}
              </h2>
              <p className="text-sm leading-relaxed text-muted">{section.body}</p>
            </Card>
          );
        })}
      </div>

      <Card variant="ivory" padding="md" className="text-center text-xs text-muted">
        Questions about your wedding gallery or biometric deletion? Contact{' '}
        <a
          href="mailto:privacy@snapmemories.ai"
          className="font-semibold text-charcoal underline decoration-gold/60 underline-offset-4 hover:text-gold"
        >
          privacy@snapmemories.ai
        </a>
        .
      </Card>
    </PageTransition>
  );
}

export default PrivacyPage;
