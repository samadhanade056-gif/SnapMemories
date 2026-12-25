import { useCallback, useEffect, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Copy,
  KeyRound,
  Plus,
  Radio,
  RefreshCw,
  ShieldAlert,
  ShieldOff,
  Wifi,
  WifiOff,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '@/services/api';
import { createStudioSocket } from '@/services/socket';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Modal,
} from '@/components/ui';
import { cn } from '@/lib/cn';

const CAMERA_GUIDES = {
  canon: {
    brand: 'Canon',
    models: 'EOS R5 / R6 II / R3 / 5D IV / 1DX III',
    steps: [
      'Open Menu → Network Settings → FTP Transfer Settings → Set.',
      'Select Transfer Method: Passive mode ON, then choose FTPS (Explicit TLS) if your body supports it.',
      'Enter the Server Host, Port, and Folder (/upload) shown above.',
      'Set Login Method to Password, then paste the one-time Username & Password.',
      'Enable Auto Transfer → Image Size: JPEG (L/M) only so RAW files stay on your SD card.',
    ],
  },
  nikon: {
    brand: 'Nikon',
    models: 'Z8 / Z9 / Z6 III / Z7 II / D6',
    steps: [
      'Go to Network Menu → Connect to FTP server → Network settings → Create profile.',
      'Choose FTP server → select Explicit FTPS (or FTP for legacy D-series bodies).',
      'Input the Host, Port, and toggle Passive mode ON.',
      'Enter Username & Password, and set Destination folder to /upload.',
      'Under Options → Auto upload, turn ON and set File type to JPEG only.',
    ],
  },
  sony: {
    brand: 'Sony',
    models: 'A1 / A9 III / A7R V / A7 IV / FX3',
    steps: [
      'Open Menu → Network → FTP Transfer Func. → Server Setting → Server 1.',
      'Set Host Name, Port, Passive Mode: ON, and Secure Protocol (FTPS) when supported.',
      'Set Directory to /upload and User/Password to your generated credentials.',
      'Enable Auto FTP Transfer → Target: JPEG Only (skip RAW).',
      'Set File Naming to default DSC*.JPG — partial temp files are ignored automatically.',
    ],
  },
};

function CopyField({ label, value, mono = true }) {
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(String(value));
      toast.success(`${label} copied!`);
    } catch {
      toast.error('Could not copy value.');
    }
  };

  return (
    <div className="space-y-1">
      <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
        {label}
      </span>
      <div className="flex items-center gap-2 rounded-xl border border-border bg-ivory px-3 py-2">
        <span className={cn('min-w-0 flex-1 truncate text-xs text-charcoal', mono && 'font-mono')}>
          {value}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          aria-label={`Copy ${label}`}
          className="text-muted transition-colors hover:text-gold"
        >
          <Copy className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

export function CameraSetupWizard({ eventId }) {
  const [connection, setConnection] = useState({
    host: '127.0.0.1',
    port: 2121,
    passiveRange: '30000-30100',
    ftpsEnabled: false,
    folder: '/upload',
  });
  const [credentials, setCredentials] = useState([]);
  const [recentLogs, setRecentLogs] = useState([]);
  const [lastFile, setLastFile] = useState(null);

  const [label, setLabel] = useState('Canon R5 Body 1');
  const [expiresInHours, setExpiresInHours] = useState(72);
  const [isCreating, setIsCreating] = useState(false);
  const [secretModal, setSecretModal] = useState(null);

  const [cameraBrand, setCameraBrand] = useState('canon');
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);

  const fetchFtpData = useCallback(async () => {
    if (!eventId) return;
    try {
      const { data } = await api.get(`/events/${eventId}/ftp-credentials`, {
        skipErrorToast: true,
      });
      if (data.connection) setConnection(data.connection);
      setCredentials(data.credentials || []);
      setRecentLogs(data.recentLogs || []);
      if (data.lastFileReceived) setLastFile(data.lastFileReceived);
    } catch {
      // Ignore silent load errors
    }
  }, [eventId]);

  useEffect(() => {
    fetchFtpData();
  }, [fetchFtpData]);

  // Live "last file received" updates via Socket.IO
  useEffect(() => {
    if (!eventId) return undefined;
    const socket = createStudioSocket();

    socket.on('connect', () => {
      socket.emit('join:event', { eventId });
    });

    socket.on('photo:uploaded', (payload) => {
      if (String(payload?.eventId) !== String(eventId)) return;
      if (payload.source === 'ftp') {
        setLastFile({
          at: payload.uploadedAt || new Date().toISOString(),
          fileName: payload.originalName || 'camera-shot.jpg',
          cameraLabel: payload.uploaderLabel || 'FTP Camera',
        });
        toast.success(`Camera photo received: ${payload.originalName || 'JPEG'}`);
        fetchFtpData();
      }
    });

    return () => {
      socket.emit('leave:event', { eventId });
      socket.disconnect();
    };
  }, [eventId, fetchFtpData]);

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (label.trim().length < 2) {
      toast.error('Enter a camera label.');
      return;
    }
    setIsCreating(true);
    try {
      const { data } = await api.post(
        `/events/${eventId}/ftp-credentials`,
        { label: label.trim(), expiresInHours },
        { skipErrorToast: true }
      );
      setSecretModal({
        label: data.credential.label,
        username: data.credential.username,
        password: data.password,
        connection: data.connection,
      });
      fetchFtpData();
    } catch (err) {
      toast.error(err.friendlyMessage || 'Could not generate FTP credentials.');
    } finally {
      setIsCreating(false);
    }
  };

  const handleRegenerate = async (credId) => {
    try {
      const { data } = await api.post(
        `/events/${eventId}/ftp-credentials/${credId}/regenerate`,
        { expiresInHours: 72 },
        { skipErrorToast: true }
      );
      setSecretModal({
        label: data.credential.label,
        username: data.credential.username,
        password: data.password,
        connection: data.connection,
      });
      fetchFtpData();
    } catch (err) {
      toast.error(err.friendlyMessage || 'Could not rotate password.');
    }
  };

  const handleRevoke = async (credId) => {
    try {
      await api.patch(
        `/events/${eventId}/ftp-credentials/${credId}/revoke`,
        {},
        { skipErrorToast: true }
      );
      toast.success('FTP credential revoked.');
      fetchFtpData();
    } catch (err) {
      toast.error(err.friendlyMessage || 'Could not revoke credential.');
    }
  };

  const handleTestConnection = async () => {
    setIsTesting(true);
    try {
      const { data } = await api.post(
        `/events/${eventId}/ftp-credentials/test`,
        {},
        { skipErrorToast: true }
      );
      setTestResult(data);
      if (data.reachable) toast.success(data.message);
      else toast.error(data.message);
    } catch (err) {
      toast.error(err.friendlyMessage || 'Connection test failed.');
    } finally {
      setIsTesting(false);
    }
  };

  const activeCred = credentials.find((c) => !c.revoked) || credentials[0] || null;
  const guide = CAMERA_GUIDES[cameraBrand];

  return (
    <div className="space-y-6">
      {/* Live Status & Last File Received */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Card variant="white" className="space-y-4 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Camera className="h-5 w-5 text-gold" />
                <CardTitle>Professional Camera FTP Setup</CardTitle>
              </div>
              <CardDescription>
                Stream JPEGs directly from Canon, Nikon, or Sony bodies straight into this wedding gallery.
              </CardDescription>
            </div>

            <Button
              variant="outline"
              size="sm"
              leftIcon={testResult?.reachable ? Wifi : WifiOff}
              isLoading={isTesting}
              onClick={handleTestConnection}
            >
              Test Connection
            </Button>
          </div>

          {testResult && (
            <div
              className={cn(
                'flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium',
                testResult.reachable
                  ? 'border-success/30 bg-success-bg text-success'
                  : 'border-warning/35 bg-warning-bg text-warning'
              )}
            >
              {testResult.reachable ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <ShieldAlert className="h-4 w-4 shrink-0" />
              )}
              <span>{testResult.message}</span>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <CopyField label="Host" value={connection.host} />
            <CopyField label="Port" value={connection.port} />
            <CopyField label="Folder" value={connection.folder} />
            <CopyField
              label="Username"
              value={activeCred?.username || 'Generate below'}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
            <Badge variant={connection.ftpsEnabled ? 'success' : 'warning'} size="sm">
              {connection.ftpsEnabled ? 'FTPS (Explicit TLS)' : 'Plain FTP (Dev / Legacy)'}
            </Badge>
            <span>Passive Ports: {connection.passiveRange}</span>
            <span>· JPEG only (max 15 MB)</span>
          </div>
        </Card>

        {/* Live Last File Received Card */}
        <Card variant="blush" className="flex flex-col justify-between lg:col-span-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-charcoal">
              <Radio className={cn('h-4 w-4', lastFile ? 'text-success animate-pulse' : 'text-muted')} />
              Last File Received
            </div>
            {lastFile ? (
              <div className="space-y-1 pt-2">
                <p className="truncate font-serif text-lg font-semibold text-charcoal">
                  {lastFile.fileName}
                </p>
                <p className="text-xs text-muted">
                  From <strong>{lastFile.cameraLabel}</strong>
                </p>
                <p className="text-[11px] text-muted">
                  {new Date(lastFile.at).toLocaleString()}
                </p>
              </div>
            ) : (
              <p className="pt-2 text-xs leading-relaxed text-muted">
                Waiting for your first camera transfer. Once a JPEG finishes uploading, it appears here live and indexes automatically.
              </p>
            )}
          </div>
          <Button
            variant="ghost"
            size="sm"
            leftIcon={RefreshCw}
            onClick={fetchFtpData}
            className="mt-4 w-fit"
          >
            Refresh Logs
          </Button>
        </Card>
      </div>

      {/* Generate / Manage Per-Event FTP Credentials */}
      <Card className="space-y-5">
        <CardHeader className="p-0">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4.5 w-4.5 text-gold" />
            <CardTitle className="text-lg">Event FTP Credentials</CardTitle>
          </div>
          <CardDescription>
            Each password is randomly generated, shown once, and stored bcrypt-hashed. Tied strictly to this event.
          </CardDescription>
        </CardHeader>

        <form onSubmit={handleGenerate} className="grid gap-3 sm:grid-cols-12 sm:items-end">
          <div className="sm:col-span-6">
            <Input
              label="Camera / Shooter Label"
              placeholder="e.g., Canon R5 Body 1"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
            />
          </div>
          <div className="sm:col-span-3">
            <label className="mb-1.5 block text-sm font-medium text-charcoal/90">Expiry</label>
            <select
              value={expiresInHours}
              onChange={(e) => setExpiresInHours(Number(e.target.value))}
              className="h-11 w-full rounded-xl border border-border bg-cream px-3 text-sm text-charcoal"
            >
              <option value={24}>24 hours</option>
              <option value={72}>3 days</option>
              <option value={168}>7 days</option>
              <option value={720}>30 days</option>
            </select>
          </div>
          <div className="sm:col-span-3">
            <Button type="submit" fullWidth leftIcon={Plus} isLoading={isCreating} className="h-11">
              Generate Login
            </Button>
          </div>
        </form>

        {credentials.length > 0 && (
          <div className="divide-y divide-border/70 rounded-2xl border border-border bg-ivory/60">
            {credentials.map((cred) => {
              const expired = new Date(cred.expiresAt).getTime() < Date.now();
              return (
                <div
                  key={cred.id}
                  className="flex flex-col justify-between gap-3 px-4 py-3 sm:flex-row sm:items-center"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-charcoal">{cred.label}</span>
                      <code className="rounded bg-cream px-1.5 py-0.5 text-[11px] font-mono text-muted">
                        {cred.username}
                      </code>
                      <Badge
                        size="sm"
                        variant={cred.revoked ? 'danger' : expired ? 'warning' : 'success'}
                      >
                        {cred.revoked ? 'Revoked' : expired ? 'Expired' : 'Active'}
                      </Badge>
                      <Badge size="sm" variant="outline">
                        {cred.uploadCount || 0} JPEGs
                      </Badge>
                    </div>
                    <p className="text-[11px] text-muted">
                      Expires {new Date(cred.expiresAt).toLocaleString()}
                      {cred.lastLoginAt
                        ? ` · Last login ${new Date(cred.lastLoginAt).toLocaleTimeString()}`
                        : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      leftIcon={RefreshCw}
                      onClick={() => handleRegenerate(cred.id)}
                    >
                      New Password
                    </Button>
                    {!cred.revoked && (
                      <Button
                        variant="ghost"
                        size="sm"
                        leftIcon={ShieldOff}
                        onClick={() => handleRevoke(cred.id)}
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
      </Card>

      {/* Step-by-Step Camera Brand Instructions */}
      <Card variant="white" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="text-xl">Step-by-Step Camera Guide</CardTitle>
            <CardDescription>{guide.models}</CardDescription>
          </div>
          <div className="flex items-center gap-1.5 rounded-xl border border-border bg-ivory p-1">
            {Object.entries(CAMERA_GUIDES).map(([key, item]) => (
              <button
                key={key}
                type="button"
                onClick={() => setCameraBrand(key)}
                className={cn(
                  'rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors',
                  cameraBrand === key
                    ? 'bg-charcoal text-ivory shadow-soft'
                    : 'text-muted hover:text-charcoal'
                )}
              >
                {item.brand}
              </button>
            ))}
          </div>
        </div>

        <ol className="space-y-2.5 text-sm text-charcoal/85">
          {guide.steps.map((step, i) => (
            <li key={step} className="flex items-start gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gold-subtle text-xs font-bold text-[#8a6d10]">
                {i + 1}
              </span>
              <span className="pt-0.5 leading-relaxed">{step}</span>
            </li>
          ))}
        </ol>

        <p className="rounded-xl border border-border/80 bg-ivory/75 px-3.5 py-2.5 text-[11px] text-muted">
          <strong>Older camera compatibility:</strong> Some legacy DSLR bodies only support plain FTP without TLS. Use FTPS wherever supported, and revoke credentials immediately after the event when using plain FTP.
        </p>
      </Card>

      {/* Recent FTP Session Logs */}
      {recentLogs.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-lg">Recent Session Logs</CardTitle>
          </CardHeader>
          <CardContent className="max-h-56 overflow-y-auto divide-y divide-border/60 text-xs">
            {recentLogs.map((log) => (
              <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div className="flex items-center gap-2">
                  <Badge
                    size="sm"
                    variant={
                      log.action === 'file_ingested' || log.action === 'login_ok'
                        ? 'success'
                        : log.action === 'disconnect'
                          ? 'outline'
                          : 'danger'
                    }
                  >
                    {log.action}
                  </Badge>
                  <span className="text-charcoal/85">{log.detail}</span>
                </div>
                <span className="text-[11px] text-muted">
                  {log.ip} · {new Date(log.createdAt).toLocaleTimeString()}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* One-Time Password Reveal Modal */}
      <Modal
        isOpen={Boolean(secretModal)}
        onClose={() => setSecretModal(null)}
        title={`FTP Login: ${secretModal?.label || ''}`}
        description="Save this password now — for security, we only store a bcrypt hash and cannot show it again."
        size="sm"
      >
        {secretModal && (
          <div className="space-y-3">
            <CopyField label="Host" value={secretModal.connection.host} />
            <CopyField label="Port" value={secretModal.connection.port} />
            <CopyField label="Folder" value={secretModal.connection.folder} />
            <CopyField label="Username" value={secretModal.username} />
            <CopyField label="Password (shown once!)" value={secretModal.password} />
            <Button fullWidth onClick={() => setSecretModal(null)} className="mt-2">
              I&apos;ve Saved These Credentials
            </Button>
          </div>
        )}
      </Modal>
    </div>
  );
}

export default CameraSetupWizard;
