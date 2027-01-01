import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  ImagePlus,
  MapPin,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '@/services/api';
import { Button, Input, Spinner } from '@/components/ui';
import { cn } from '@/lib/cn';

const COVER_PRESETS = [
  'https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1606800052052-a08af7148866?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1583939003579-730e3918a45a?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1522673607200-164d1b6ce486?auto=format&fit=crop&w=1200&q=80',
];

const STEPS = [
  { id: 1, title: 'Event Details', icon: Calendar },
  { id: 2, title: 'Cover Photo', icon: ImagePlus },
  { id: 3, title: 'Privacy Settings', icon: ShieldCheck },
];

function toDateInputValue(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

function ToggleRow({ title, description, checked, onChange }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-start justify-between gap-4 rounded-2xl border border-border bg-cream px-4 py-3.5 text-left transition-colors hover:border-border-strong"
    >
      <div className="space-y-0.5">
        <p className="text-sm font-semibold text-charcoal">{title}</p>
        <p className="text-xs leading-relaxed text-muted">{description}</p>
      </div>
      <span
        className={cn(
          'relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200',
          checked ? 'bg-gold' : 'bg-border-strong'
        )}
      >
        <span
          className={cn(
            'inline-block h-4.5 w-4.5 rounded-full bg-white shadow-soft transition-transform duration-200',
            checked ? 'translate-x-5.5' : 'translate-x-1'
          )}
        />
      </span>
    </button>
  );
}

export function EventFormWizard({
  initialEvent = null,
  onSuccess,
  onCancel,
  submitLabel,
}) {
  const isEdit = Boolean(initialEvent?.id);
  const fileInputRef = useRef(null);

  const [step, setStep] = useState(1);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingCover, setIsUploadingCover] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [errors, setErrors] = useState({});

  const [form, setForm] = useState({
    eventName: initialEvent?.eventName || '',
    eventDate: toDateInputValue(initialEvent?.eventDate) || new Date().toISOString().slice(0, 10),
    location: initialEvent?.location || '',
    status: initialEvent?.status || 'draft',
    coverImage: initialEvent?.coverImage || '',
    settings: {
      allowDownload: initialEvent?.settings?.allowDownload ?? true,
      requireGuestName: initialEvent?.settings?.requireGuestName ?? false,
      privateOnlyYou: initialEvent?.settings?.privateOnlyYou ?? true,
      faceSearchEnabled: (initialEvent?.settings?.privateOnlyYou ?? true)
        ? true
        : (initialEvent?.settings?.faceSearchEnabled ?? true),
      expiryDate: toDateInputValue(initialEvent?.settings?.expiryDate) || '',
      albumQuota: initialEvent?.settings?.albumQuota ?? 0,
    },
  });

  useEffect(() => {
    if (!initialEvent) return;
    setForm({
      eventName: initialEvent.eventName || '',
      eventDate: toDateInputValue(initialEvent.eventDate) || '',
      location: initialEvent.location || '',
      status: initialEvent.status || 'draft',
      coverImage: initialEvent.coverImage || '',
      settings: {
        allowDownload: initialEvent.settings?.allowDownload ?? true,
        requireGuestName: initialEvent.settings?.requireGuestName ?? false,
        privateOnlyYou: initialEvent.settings?.privateOnlyYou ?? true,
        faceSearchEnabled: (initialEvent.settings?.privateOnlyYou ?? true)
          ? true
          : (initialEvent.settings?.faceSearchEnabled ?? true),
        expiryDate: toDateInputValue(initialEvent.settings?.expiryDate) || '',
        albumQuota: initialEvent.settings?.albumQuota ?? 0,
      },
    });
    setStep(1);
    setErrors({});
  }, [initialEvent]);

  const validateStep1 = () => {
    const next = {};
    if (form.eventName.trim().length < 2) {
      next.eventName = 'Event name must be at least 2 characters.';
    }
    if (!form.eventDate) {
      next.eventDate = 'Please select an event date.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleNext = () => {
    if (step === 1 && !validateStep1()) return;
    setStep((prev) => Math.min(3, prev + 1));
  };

  const handleCoverFile = async (file) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      toast.error('Please upload a JPG, PNG, or WebP image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Cover image must be under 5 MB.');
      return;
    }

    const body = new FormData();
    body.append('cover', file);

    setIsUploadingCover(true);
    try {
      const { data } = await api.post('/events/upload-cover', body, {
        skipErrorToast: true,
      });
      setForm((prev) => ({ ...prev, coverImage: data.url }));
      toast.success('Cover image uploaded.');
    } catch (err) {
      toast.error(err.friendlyMessage || 'Could not upload cover image.');
    } finally {
      setIsUploadingCover(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateStep1()) {
      setStep(1);
      return;
    }

    const payload = {
      eventName: form.eventName.trim(),
      eventDate: form.eventDate,
      location: form.location.trim(),
      status: form.status,
      coverImage: form.coverImage.trim(),
      settings: {
        allowDownload: form.settings.allowDownload,
        requireGuestName: form.settings.requireGuestName,
        faceSearchEnabled: form.settings.faceSearchEnabled,
        expiryDate: form.settings.expiryDate || null,
        albumQuota: Number(form.settings.albumQuota) || 0,
      },
    };

    setIsSaving(true);
    try {
      const response = isEdit
        ? await api.put(`/events/${initialEvent.id}`, payload, { skipErrorToast: true })
        : await api.post('/events', payload, { skipErrorToast: true });

      toast.success(
        isEdit ? 'Event updated successfully.' : 'Wedding event created!'
      );
      onSuccess?.(response.data.event);
    } catch (err) {
      const apiErrors = err?.response?.data?.errors;
      if (Array.isArray(apiErrors)) {
        const mapped = {};
        for (const item of apiErrors) {
          if (item.field) mapped[item.field] = item.message;
        }
        setErrors(mapped);
      }
      toast.error(err.friendlyMessage || 'Could not save event.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Multi-step Indicator */}
      <div className="flex items-center justify-between gap-2 border-b border-border/80 pb-5">
        {STEPS.map((item, idx) => {
          const Icon = item.icon;
          const active = step === item.id;
          const done = step > item.id;
          return (
            <div key={item.id} className="flex flex-1 items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (item.id < step || validateStep1()) setStep(item.id);
                }}
                className={cn(
                  'flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors',
                  active
                    ? 'bg-gold-subtle/80 text-charcoal'
                    : done
                      ? 'text-success hover:bg-ivory-dark/70'
                      : 'text-muted hover:bg-ivory-dark/60'
                )}
              >
                <span
                  className={cn(
                    'flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border text-xs font-semibold transition-colors',
                    active
                      ? 'border-gold bg-gold text-white'
                      : done
                        ? 'border-success bg-success text-white'
                        : 'border-border bg-cream text-muted'
                  )}
                >
                  {done ? <Check className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
                </span>
                <span className="hidden text-xs font-semibold sm:inline">
                  {item.title}
                </span>
              </button>

              {idx < STEPS.length - 1 && (
                <div
                  className={cn(
                    'h-px flex-1 transition-colors',
                    step > item.id ? 'bg-gold' : 'bg-border'
                  )}
                />
              )}
            </div>
          );
        })}
      </div>

      {/* Step Panels */}
      <div className="min-h-[290px]">
        <AnimatePresence mode="wait">
          {step === 1 && (
            <motion.div
              key="step-1"
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              transition={{ duration: 0.2 }}
              className="space-y-4"
            >
              <Input
                label="Event / Couple Name"
                required
                placeholder="e.g., Aarav & Ananya Wedding"
                value={form.eventName}
                onChange={(e) => {
                  setForm((prev) => ({ ...prev, eventName: e.target.value }));
                  if (errors.eventName) setErrors((prev) => ({ ...prev, eventName: '' }));
                }}
                error={errors.eventName}
                leftIcon={Sparkles}
              />

              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Event Date"
                  type="date"
                  required
                  value={form.eventDate}
                  onChange={(e) => {
                    setForm((prev) => ({ ...prev, eventDate: e.target.value }));
                    if (errors.eventDate) setErrors((prev) => ({ ...prev, eventDate: '' }));
                  }}
                  error={errors.eventDate}
                />

                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-charcoal/90">
                    Gallery Status
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm((prev) => ({ ...prev, status: e.target.value }))}
                    className="h-11 w-full rounded-xl border border-border bg-cream px-3.5 text-sm text-charcoal transition-colors focus:border-gold focus:bg-white focus:outline-none focus:ring-3 focus:ring-gold/15"
                  >
                    <option value="draft">Draft (hidden from guests)</option>
                    <option value="live">Live (open via QR)</option>
                    <option value="processing">Processing</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
              </div>

              <Input
                label="Venue / Location"
                placeholder="e.g., Taj Lake Palace, Udaipur"
                leftIcon={MapPin}
                value={form.location}
                onChange={(e) => setForm((prev) => ({ ...prev, location: e.target.value }))}
                helperText="Displayed on the guest welcome card and QR poster."
              />
            </motion.div>
          )}

          {step === 2 && (
            <motion.div
              key="step-2"
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              transition={{ duration: 0.2 }}
              className="space-y-4"
            >
              {/* Drag & Drop Cover Upload */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const file = e.dataTransfer.files?.[0];
                  handleCoverFile(file);
                }}
                className={cn(
                  'relative overflow-hidden rounded-2xl border-2 border-dashed transition-colors',
                  isDragging ? 'border-gold bg-gold-subtle/40' : 'border-border-strong bg-ivory/70'
                )}
              >
                {form.coverImage ? (
                  <div className="relative aspect-[16/8] w-full overflow-hidden">
                    <img
                      src={form.coverImage}
                      alt="Event cover preview"
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setForm((prev) => ({ ...prev, coverImage: '' }))}
                      aria-label="Remove cover image"
                      className="absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-full bg-charcoal/75 text-ivory hover:bg-danger"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
                    {isUploadingCover ? (
                      <Spinner label="Uploading cover image…" />
                    ) : (
                      <>
                        <UploadCloud className="h-8 w-8 text-gold" strokeWidth={1.6} />
                        <p className="mt-3 text-sm font-medium text-charcoal">
                          Drag &amp; drop a cover photo, or click to browse
                        </p>
                        <p className="mt-1 text-xs text-muted">
                          JPG, PNG, or WebP up to 5 MB
                        </p>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="mt-4"
                          onClick={() => fileInputRef.current?.click()}
                        >
                          Choose Image
                        </Button>
                      </>
                    )}
                  </div>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => handleCoverFile(e.target.files?.[0])}
                />
              </div>

              {/* Quick Editorial Presets */}
              <div className="space-y-2">
                <p className="text-xs font-medium text-muted">
                  Or pick an editorial wedding cover:
                </p>
                <div className="grid grid-cols-4 gap-2.5">
                  {COVER_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setForm((prev) => ({ ...prev, coverImage: preset }))}
                      className={cn(
                        'overflow-hidden rounded-xl border-2 aspect-[16/10] transition-all',
                        form.coverImage === preset
                          ? 'border-gold ring-2 ring-gold/25'
                          : 'border-transparent hover:border-border-strong'
                      )}
                    >
                      <img src={preset} alt="Preset cover" className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>
            </motion.div>
          )}

          {step === 3 && (
            <motion.div
              key="step-3"
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              transition={{ duration: 0.2 }}
              className="space-y-3"
            >
              <ToggleRow
                title="Private Album (Only Your Photos)"
                description="Hide the full wedding gallery so guests only see photos containing their own face after a selfie scan (auto-enables AI face search)."
                checked={form.settings.privateOnlyYou}
                onChange={(val) =>
                  setForm((prev) => ({
                    ...prev,
                    settings: {
                      ...prev.settings,
                      privateOnlyYou: val,
                      ...(val ? { faceSearchEnabled: true } : {}),
                    },
                  }))
                }
              />

              <ToggleRow
                title="AI Face Search Enabled"
                description={
                  form.settings.privateOnlyYou
                    ? 'Required while Private Album (Only Your Photos) is active.'
                    : 'Allow wedding guests to upload a selfie to privately discover matching photos.'
                }
                checked={form.settings.privateOnlyYou || form.settings.faceSearchEnabled}
                onChange={(val) => {
                  if (form.settings.privateOnlyYou && !val) return;
                  setForm((prev) => ({
                    ...prev,
                    settings: { ...prev.settings, faceSearchEnabled: val },
                  }));
                }}
              />

              <ToggleRow
                title="Allow HD Downloads"
                description="Permit guests to download full-resolution keepsakes directly from the gallery."
                checked={form.settings.allowDownload}
                onChange={(val) =>
                  setForm((prev) => ({
                    ...prev,
                    settings: { ...prev.settings, allowDownload: val },
                  }))
                }
              />

              <ToggleRow
                title="Require Guest Name"
                description="Collect guest name before they view or download wedding photos."
                checked={form.settings.requireGuestName}
                onChange={(val) =>
                  setForm((prev) => ({
                    ...prev,
                    settings: { ...prev.settings, requireGuestName: val },
                  }))
                }
              />

              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Gallery Expiry Date (optional)"
                  type="date"
                  value={form.settings.expiryDate}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      settings: { ...prev.settings, expiryDate: e.target.value },
                    }))
                  }
                  helperText="Leave blank for no expiry."
                />
                <Input
                  label="Album Selection Quota (0 = unlimited)"
                  type="number"
                  min={0}
                  max={5000}
                  value={form.settings.albumQuota}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      settings: { ...prev.settings, albumQuota: e.target.value },
                    }))
                  }
                  helperText="Max photos a guest can submit for album proofing."
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Footer Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/80 pt-5">
        <div className="flex items-center gap-2">
          {step > 1 ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              leftIcon={ArrowLeft}
              onClick={() => setStep((prev) => Math.max(1, prev - 1))}
            >
              Back
            </Button>
          ) : (
            onCancel && (
              <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
                Cancel
              </Button>
            )
          )}
        </div>

        {step < 3 ? (
          <Button type="button" size="sm" rightIcon={ArrowRight} onClick={handleNext}>
            Continue
          </Button>
        ) : (
          <Button
            type="submit"
            size="sm"
            isLoading={isSaving}
            loadingText={isEdit ? 'Saving…' : 'Creating…'}
            leftIcon={Check}
          >
            {submitLabel || (isEdit ? 'Save Changes' : 'Create Event')}
          </Button>
        )}
      </div>
    </form>
  );
}

export default EventFormWizard;
