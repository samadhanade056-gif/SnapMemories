import { useEffect, useState } from 'react';
import { Save, Settings } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '@/services/api';
import { PageTransition } from '@/components/common/PageTransition';
import { Badge, Button, Card, Input, Skeleton } from '@/components/ui';

export function AdminSettingsPage() {
  const [settings, setSettings] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get('/admin/settings', { skipErrorToast: true })
      .then((res) => setSettings(res.data.settings))
      .catch(() => toast.error('Could not load platform settings.'));
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { data } = await api.put('/admin/settings', settings, { skipErrorToast: true });
      setSettings(data.settings);
      toast.success(data.message || 'Platform settings saved.');
    } catch (err) {
      toast.error(err.friendlyMessage || 'Could not save settings.');
    } finally {
      setSaving(false);
    }
  };

  if (!settings) return <Skeleton className="h-72 w-full rounded-2xl" />;

  return (
    <PageTransition className="mx-auto max-w-3xl space-y-6">
      <div>
        <Badge variant="charcoal" icon={Settings}>Admin · System</Badge>
        <h1 className="mt-2 font-serif text-3xl font-semibold text-charcoal">
          Platform Settings
        </h1>
        <p className="mt-1 text-sm text-muted">
          Global defaults for uploads, AI face matching thresholds, and signup availability. All changes are recorded in Audit Logs.
        </p>
      </div>

      <Card padding="lg" variant="white">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Platform Name"
              value={settings.siteName || ''}
              onChange={(e) => setSettings({ ...settings, siteName: e.target.value })}
            />
            <Input
              label="Support Email"
              type="email"
              value={settings.supportEmail || ''}
              onChange={(e) => setSettings({ ...settings, supportEmail: e.target.value })}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Input
              label="Max Upload Size (MB)"
              type="number"
              min={1}
              max={100}
              value={settings.maxUploadSizeMb ?? 15}
              onChange={(e) => setSettings({ ...settings, maxUploadSizeMb: Number(e.target.value) })}
            />
            <Input
              label="Default Quota (GB)"
              type="number"
              min={5}
              value={settings.defaultStorageQuotaGb ?? 50}
              onChange={(e) => setSettings({ ...settings, defaultStorageQuotaGb: Number(e.target.value) })}
            />
            <Input
              label="AI Match Threshold"
              type="number"
              step="0.01"
              min={0.2}
              max={0.9}
              value={settings.faceMatchThreshold ?? 0.45}
              onChange={(e) => setSettings({ ...settings, faceMatchThreshold: Number(e.target.value) })}
            />
          </div>

          <div className="space-y-2.5 pt-2 text-sm">
            {[
              { key: 'allowNewSignups', label: 'Allow new photographer signups' },
              { key: 'liveModeDefault', label: 'Enable Live Mode auto-publish by default on new events' },
              { key: 'maintenanceMode', label: 'Maintenance mode (read-only banner)' },
            ].map((toggle) => (
              <label
                key={toggle.key}
                className="flex cursor-pointer items-center justify-between rounded-xl border border-border bg-ivory/70 px-4 py-3"
              >
                <span>{toggle.label}</span>
                <input
                  type="checkbox"
                  checked={Boolean(settings[toggle.key])}
                  onChange={(e) => setSettings({ ...settings, [toggle.key]: e.target.checked })}
                  className="h-4.5 w-4.5 accent-gold"
                />
              </label>
            ))}
          </div>

          <div className="flex justify-end pt-3">
            <Button type="submit" leftIcon={Save} isLoading={saving}>
              Save Platform Settings
            </Button>
          </div>
        </form>
      </Card>
    </PageTransition>
  );
}

export default AdminSettingsPage;
