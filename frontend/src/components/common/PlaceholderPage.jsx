import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageTransition } from '@/components/common/PageTransition';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';

export function PlaceholderPage({
  badge = 'Route Ready',
  badgeVariant = 'gold',
  title,
  description,
  icon,
  plannedFeatures = [],
  primaryAction,
  secondaryAction,
  showEmptyPreview = true,
  emptyTitle = 'Connected view coming next',
  emptyDescription = 'This route is wired to the SnapMemories layout and ready for backend API integration.',
}) {
  return (
    <PageTransition className="space-y-8">
      <div className="flex flex-col justify-between gap-4 border-b border-border/80 pb-6 sm:flex-row sm:items-end">
        <div className="space-y-2.5">
          <Badge variant={badgeVariant} dot>
            {badge}
          </Badge>
          <h1 className="font-serif text-3xl font-semibold text-charcoal sm:text-4xl">
            {title}
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-muted sm:text-base">
            {description}
          </p>
        </div>

        {(primaryAction || secondaryAction) && (
          <div className="flex flex-wrap items-center gap-3">
            {secondaryAction && (
              <Link to={secondaryAction.to}>
                <Button variant="outline" size="sm">
                  {secondaryAction.label}
                </Button>
              </Link>
            )}
            {primaryAction && (
              <Link to={primaryAction.to}>
                <Button size="sm" rightIcon={ArrowRight}>
                  {primaryAction.label}
                </Button>
              </Link>
            )}
          </div>
        )}
      </div>

      {plannedFeatures.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {plannedFeatures.map((feature) => (
            <Card key={feature.title} hoverable padding="md">
              <CardHeader className="pb-2">
                <CardTitle className="text-lg">{feature.title}</CardTitle>
                <CardDescription>{feature.description}</CardDescription>
              </CardHeader>
            </Card>
          ))}
        </div>
      )}

      {showEmptyPreview && (
        <EmptyState
          icon={icon}
          title={emptyTitle}
          description={emptyDescription}
          compact
        />
      )}
    </PageTransition>
  );
}

export default PlaceholderPage;
