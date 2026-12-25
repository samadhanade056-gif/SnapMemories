import { useCallback, useEffect, useState } from 'react';
import { Camera, Copy, ExternalLink, Plus, RefreshCw, ShieldOff } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '@/services/api';
import { Badge, Button, Card, CardDescription, CardHeader, CardTitle, Input, Modal } from '@/components/ui';

export function UploadTokensPanel({ eventId }) {
  const [tokens, setTokens] = useState([]);
  const [label, setLabel] = useState('');
  const [tokenType, setTokenType] = useState('mobile');
  const [expiresInHours, setExpiresInHours] = useState(48);
  const [isCreating, setIsCreating] = useState(false);
  const [issuedModal, setIssuedModal] = useState(null); // { captureUrl, qrDataUrl, label }

  const fetchTokens = useCallback(async () => {
    if (!eventId) return;
    try {
      const { data } = await api.get(`/events/${eventId}/upload-tokens`, {
        skipErrorToast: true,
      });
      setTokens(data.tokens || []);
    } catch {
      // Ignore silent load errors
    }
  }, [eventId]);

  useEffect(() => {
    fetchTokens();
  }, [fetchTokens]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (label.trim().length < 2) {
      toast.error('Enter a shooter label (e.g., Second Shooter Rahul).');
      return;
    }
    setIsCreating(true);
    try {
      const { data } = await api.post(
        `/events/${eventId}/upload-tokens`,
        { label: label.trim(), type: tokenType, expiresInHours: Number(expiresInHours) || 48 },
        { skipErrorToast: true }
      );
      setLabel('');
      setIssuedModal({
        label: data.uploadToken.label,
        type: data.uploadToken.type,
        rawToken: data.token,
        captureUrl: data.captureUrl,
        qrDataUrl: data.qrDataUrl,
      });
      fetchTokens();
    } catch (err) {
      toast.error(err.friendlyMessage || 'Could not create upload token.');
    } finally {
      setIsCreating(false);
    }
  };

  const handleRevoke = async (tokenId) => {
    try {
      await api.patch(
        `/events/${eventId}/upload-tokens/${tokenId}/revoke`,
        {},
        { skipErrorToast: true }
      );
      toast.success('Upload token revoked.');
      fetchTokens();
    } catch (err) {
      toast.error(err.friendlyMessage || 'Could not revoke token.');
    }
  };

  const handleRegenerate = async (tokenId) => {
    try {
      const { data } = await api.post(
        `/events/${eventId}/upload-tokens/${tokenId}/regenerate`,
        { expiresInHours: 48 },
        { skipErrorToast: true }
      );
      setIssuedModal({
        label: data.uploadToken.label,
        captureUrl: data.captureUrl,
        qrDataUrl: data.qrDataUrl,
      });
      fetchTokens();
    } catch (err) {
      toast.error(err.friendlyMessage || 'Could not regenerate token.');
    }
  };

  return (
    <Card className="space-y-5">
      <CardHeader className="p-0">
        <div className="flex items-center gap-2">
          <Camera className="h-5 w-5 text-gold" />
          <CardTitle className="text-xl">Second Shooter Camera Links</CardTitle>
        </div>
        <CardDescription>
          Create private mobile PWA links (<code className="text-xs">/capture/:token</code>) so second shooters upload straight from their phone without signing into your studio.
        </CardDescription>
      </CardHeader>

      <form onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-12 sm:items-end">
        <div className="sm:col-span-4">
          <Input
            label="Shooter / Uploader Label"
            placeholder="e.g., Lightroom Laptop"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />
        </div>
        <div className="sm:col-span-3">
          <label className="mb-1.5 block text-sm font-medium text-charcoal/90">Type</label>
          <select
            value={tokenType}
            onChange={(e) => setTokenType(e.target.value)}
            className="h-11 w-full rounded-xl border border-border bg-cream px-3 text-sm text-charcoal"
          >
            <option value="mobile">Mobile Camera</option>
            <option value="desktop">Desktop Uploader</option>
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className="mb-1.5 block text-sm font-medium text-charcoal/90">Expires</label>
          <select
            value={expiresInHours}
            onChange={(e) => setExpiresInHours(Number(e.target.value))}
            className="h-11 w-full rounded-xl border border-border bg-cream px-2 text-sm text-charcoal"
          >
            <option value={24}>24h</option>
            <option value={48}>48h</option>
            <option value={168}>7d</option>
            <option value={720}>30d</option>
          </select>
        </div>
        <div className="sm:col-span-3">
          <Button type="submit" fullWidth leftIcon={Plus} isLoading={isCreating} className="h-11">
            Create Link
          </Button>
        </div>
      </form>

      {tokens.length > 0 && (
        <div className="divide-y divide-border/70 rounded-2xl border border-border bg-ivory/60">
          {tokens.map((t) => {
            const expired = new Date(t.expiresAt).getTime() < Date.now();
            return (
              <div
                key={t.id}
                className="flex flex-col justify-between gap-3 px-4 py-3 sm:flex-row sm:items-center"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-charcoal">{t.label}</span>
                    <Badge size="sm" variant="gold">{t.type || 'mobile'}</Badge>
                    <Badge
                      size="sm"
                      variant={t.revoked ? 'danger' : expired ? 'warning' : 'success'}
                    >
                      {t.revoked ? 'Revoked' : expired ? 'Expired' : 'Active'}
                    </Badge>
                    <Badge size="sm" variant="outline">{t.uploadCount || 0} shots</Badge>
                  </div>
                  <p className="text-[11px] text-muted">
                    Expires {new Date(t.expiresAt).toLocaleString()}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    leftIcon={RefreshCw}
                    onClick={() => handleRegenerate(t.id)}
                  >
                    Regenerate
                  </Button>
                  {!t.revoked && (
                    <Button
                      variant="ghost"
                      size="sm"
                      leftIcon={ShieldOff}
                      onClick={() => handleRevoke(t.id)}
                      className="text-danger hover:bg-danger-bg hover:text-danger"
                    >
                      Revoke
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Newly Generated Link & QR Modal */}
      <Modal
        isOpen={Boolean(issuedModal)}
        onClose={() => setIssuedModal(null)}
        title={`Camera Link: ${issuedModal?.label || ''}`}
        description="Save or share this link now — for security, we only store its SHA-256 hash."
        size="sm"
      >
        {issuedModal && (
          <div className="space-y-4 text-center">
            <img
              src={issuedModal.qrDataUrl}
              alt="Mobile capture QR code"
              className="mx-auto h-48 w-48 rounded-2xl border border-border bg-white p-2 shadow-soft"
            />
            <input
              readOnly
              value={issuedModal.captureUrl}
              className="h-10 w-full rounded-xl border border-border bg-ivory px-3 font-mono text-[11px] text-charcoal"
            />
            <div className="flex justify-center gap-2">
              <Button
                size="sm"
                leftIcon={Copy}
                onClick={async () => {
                  await navigator.clipboard.writeText(issuedModal.captureUrl);
                  toast.success('Capture link copied!');
                }}
              >
                Copy Link
              </Button>
              <a href={issuedModal.captureUrl} target="_blank" rel="noreferrer">
                <Button variant="outline" size="sm" rightIcon={ExternalLink}>
                  Open
                </Button>
              </a>
            </div>
          </div>
        )}
      </Modal>
    </Card>
  );
}

export default UploadTokensPanel;
