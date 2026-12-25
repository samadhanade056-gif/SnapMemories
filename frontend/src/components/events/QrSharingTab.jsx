import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { jsPDF } from 'jspdf';
import {
  Copy,
  Download,
  ExternalLink,
  FileDown,
  MessageCircle,
  Printer,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '@/services/api';
import { formatEventDate } from '@/components/events/EventCard';
import { Badge, Button, Card, CardDescription, CardHeader, CardTitle, Modal, Skeleton } from '@/components/ui';

async function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function drawRoundedRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export function QrSharingTab({ event, onEventUpdated }) {
  const [qrData, setQrData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isExportingPng, setIsExportingPng] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isRotating, setIsRotating] = useState(false);
  const [confirmRotateOpen, setConfirmRotateOpen] = useState(false);

  const fetchQr = useCallback(async () => {
    if (!event?.id) return;
    setIsLoading(true);
    try {
      const { data } = await api.get(`/events/${event.id}/qr`, {
        skipErrorToast: true,
      });
      setQrData(data);
    } catch (err) {
      toast.error(err.friendlyMessage || 'Could not generate QR code.');
    } finally {
      setIsLoading(false);
    }
  }, [event?.id, event?.qrToken]);

  useEffect(() => {
    fetchQr();
  }, [fetchQr]);

  const guestUrl =
    qrData?.guestUrl || `${window.location.origin}/g/${event.qrToken}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(guestUrl);
      toast.success('Guest gallery link copied!');
    } catch {
      toast.error('Unable to copy link automatically.');
    }
  };

  const handleWhatsAppShare = () => {
    const message = `Find all your wedding photos from ${event.eventName} instantly with AI selfie search! Scan or open: ${guestUrl}`;
    window.open(
      `https://wa.me/?text=${encodeURIComponent(message)}`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  const handleDownloadPng = async () => {
    if (!qrData?.qrDataUrl) return;
    setIsExportingPng(true);
    try {
      const canvas = document.createElement('canvas');
      const width = 1200;
      const height = 1600;
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');

      // Ivory background
      ctx.fillStyle = '#FAF7F2';
      ctx.fillRect(0, 0, width, height);

      // Subtle outer editorial gold frame
      ctx.strokeStyle = '#C9A227';
      ctx.lineWidth = 4;
      drawRoundedRect(ctx, 56, 56, width - 112, height - 112, 48);
      ctx.stroke();

      // Inner delicate hairline border
      ctx.strokeStyle = '#E7E0D6';
      ctx.lineWidth = 2;
      drawRoundedRect(ctx, 84, 84, width - 168, height - 168, 36);
      ctx.stroke();

      // Brand kicker
      ctx.fillStyle = '#C9A227';
      ctx.font = '600 26px Inter, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SNAPMEMORIES', width / 2, 195);

      // Event Name
      ctx.fillStyle = '#1C1917';
      ctx.font = '700 66px Georgia, "Times New Roman", serif';
      const title = event.eventName.length > 26
        ? `${event.eventName.slice(0, 26)}…`
        : event.eventName;
      ctx.fillText(title, width / 2, 315);

      // Date & Location
      ctx.fillStyle = '#78716C';
      ctx.font = '400 30px Inter, Arial, sans-serif';
      const subtitle = [formatEventDate(event.eventDate), event.location]
        .filter(Boolean)
        .join(' · ');
      ctx.fillText(subtitle, width / 2, 385);

      // White card behind QR
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#E7E0D6';
      ctx.lineWidth = 3;
      drawRoundedRect(ctx, 270, 485, 660, 660, 44);
      ctx.fill();
      ctx.stroke();

      const qrImg = await loadImage(qrData.qrDataUrl);
      ctx.drawImage(qrImg, 320, 535, 560, 560);

      // Callout
      ctx.fillStyle = '#1C1917';
      ctx.font = '600 42px Georgia, "Times New Roman", serif';
      ctx.fillText('Scan to find your photos', width / 2, 1295);

      ctx.fillStyle = '#78716C';
      ctx.font = '400 26px Inter, Arial, sans-serif';
      ctx.fillText('Instant AI face search · No app or login required', width / 2, 1360);

      const link = document.createElement('a');
      link.download = `snapmemories-qr-${event.slug || event.id}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
      toast.success('QR table card downloaded as PNG!');
    } catch {
      toast.error('Could not export PNG card.');
    } finally {
      setIsExportingPng(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!qrData?.qrDataUrl) return;
    setIsExportingPdf(true);
    try {
      // Print-ready A5 portrait (148 x 210 mm)
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a5' });

      // Ivory background
      doc.setFillColor(250, 247, 242);
      doc.rect(0, 0, 148, 210, 'F');

      // Gold outer border
      doc.setDrawColor(201, 162, 39);
      doc.setLineWidth(0.7);
      doc.roundedRect(8, 8, 132, 194, 6, 6);

      // Inner warm border
      doc.setDrawColor(231, 224, 214);
      doc.setLineWidth(0.35);
      doc.roundedRect(12, 12, 124, 186, 4, 4);

      // Brand header
      doc.setTextColor(201, 162, 39);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.text('SNAPMEMORIES', 74, 28, { align: 'center' });

      // Event Title
      doc.setTextColor(28, 25, 23);
      doc.setFont('times', 'bold');
      doc.setFontSize(22);
      doc.text(event.eventName, 74, 44, { align: 'center', maxWidth: 110 });

      // Date & Location
      doc.setTextColor(120, 113, 108);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      const subtitle = [formatEventDate(event.eventDate), event.location]
        .filter(Boolean)
        .join(' · ');
      doc.text(subtitle, 74, 54, { align: 'center', maxWidth: 110 });

      // White QR container
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(231, 224, 214);
      doc.roundedRect(30, 68, 88, 88, 6, 6, 'FD');
      doc.addImage(qrData.qrDataUrl, 'PNG', 36, 74, 76, 76);

      // Callout footer
      doc.setTextColor(28, 25, 23);
      doc.setFont('times', 'bold');
      doc.setFontSize(16);
      doc.text('Scan to find your photos', 74, 174, { align: 'center' });

      doc.setTextColor(120, 113, 108);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.text('Instant AI selfie search · No login required', 74, 182, { align: 'center' });

      doc.save(`snapmemories-qr-${event.slug || event.id}.pdf`);
      toast.success('Printable QR table card downloaded as PDF!');
    } catch {
      toast.error('Could not generate PDF card.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleConfirmRotate = async () => {
    setIsRotating(true);
    try {
      const { data } = await api.post(
        `/events/${event.id}/regenerate-qr`,
        {},
        { skipErrorToast: true }
      );
      onEventUpdated?.(data.event);
      setConfirmRotateOpen(false);
      toast.success('QR token regenerated. Previous links are now revoked.');
    } catch (err) {
      toast.error(err.friendlyMessage || 'Could not regenerate QR token.');
    } finally {
      setIsRotating(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Elegant Printable Ivory & Gold QR Table Card */}
      <Card
        variant="white"
        padding="lg"
        className="flex flex-col items-center justify-center text-center lg:col-span-5"
      >
        <div className="w-full max-w-xs rounded-[1.75rem] border-2 border-gold/50 bg-ivory p-7 shadow-card print:border-gold print:shadow-none">
          <div className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.24em] text-gold">
            <Sparkles className="h-3.5 w-3.5" />
            SnapMemories
          </div>

          <h2 className="mt-3 font-serif text-2xl font-semibold text-charcoal leading-tight">
            {event.eventName}
          </h2>
          <p className="mt-1.5 text-xs text-muted">
            {formatEventDate(event.eventDate)}
            {event.location ? ` · ${event.location}` : ''}
          </p>

          <div className="mx-auto my-6 flex h-52 w-52 items-center justify-center rounded-2xl border border-border bg-white p-3.5 shadow-soft">
            {isLoading ? (
              <Skeleton className="h-44 w-44 rounded-xl" />
            ) : qrData?.qrDataUrl ? (
              <img
                src={qrData.qrDataUrl}
                alt={`QR code for ${event.eventName}`}
                className="h-full w-full object-contain"
              />
            ) : null}
          </div>

          <p className="font-serif text-base font-semibold text-charcoal">
            Scan to find your photos
          </p>
          <p className="mt-1 text-[11px] text-muted">
            No app install or login required
          </p>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          <Button
            size="sm"
            leftIcon={Download}
            isLoading={isExportingPng}
            onClick={handleDownloadPng}
            disabled={!qrData?.qrDataUrl}
          >
            Download PNG
          </Button>
          <Button
            variant="outline"
            size="sm"
            leftIcon={FileDown}
            isLoading={isExportingPdf}
            onClick={handleDownloadPdf}
            disabled={!qrData?.qrDataUrl}
          >
            Download PDF
          </Button>
        </div>
      </Card>

      {/* Sharing Controls Panel */}
      <Card className="space-y-6 lg:col-span-7">
        <CardHeader className="p-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>QR &amp; Guest Sharing</CardTitle>
            <Badge
              variant={event.status === 'live' ? 'success' : 'warning'}
              size="sm"
              dot
            >
              {event.status === 'live' ? 'Gallery Live' : `Status: ${event.status}`}
            </Badge>
          </div>
          <CardDescription>
            {event.status === 'live'
              ? 'Guests can scan this QR code right now to explore and search photos.'
              : 'Tip: Set the event status to "Live" in Settings before sharing with wedding guests.'}
          </CardDescription>
        </CardHeader>

        {/* Direct Link */}
        <div className="space-y-2">
          <label className="text-xs font-semibold uppercase tracking-wider text-muted">
            Guest Gallery URL
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              readOnly
              value={guestUrl}
              className="h-11 flex-1 rounded-xl border border-border bg-ivory px-3.5 text-xs font-mono text-charcoal"
            />
            <Button size="sm" leftIcon={Copy} onClick={handleCopy} className="h-11 shrink-0">
              Copy Link
            </Button>
          </div>
        </div>

        {/* Share Channels */}
        <div className="grid gap-3 sm:grid-cols-2">
          <Button
            variant="outline"
            leftIcon={MessageCircle}
            onClick={handleWhatsAppShare}
            className="justify-center border-[#25D366]/45 text-[#1b7a3f] hover:bg-[#25D366]/10"
          >
            Share on WhatsApp
          </Button>
          <Button
            variant="outline"
            leftIcon={Printer}
            onClick={() => window.print()}
          >
            Print Table Card
          </Button>
        </div>

        {/* Token Metadata */}
        <div className="space-y-2 rounded-2xl border border-border bg-ivory/80 p-4 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-charcoal">Unguessable QR Token</span>
            <Badge variant="outline" size="sm">Private Link</Badge>
          </div>
          <p className="break-all font-mono text-muted">{event.qrToken}</p>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/80 pt-5">
          <Link to={`/g/${event.qrToken}`}>
            <Button variant="ghost" size="sm" rightIcon={ExternalLink}>
              Open Guest View
            </Button>
          </Link>
          <Button
            variant="ghost"
            size="sm"
            leftIcon={RefreshCw}
            onClick={() => setConfirmRotateOpen(true)}
            className="text-danger hover:bg-danger-bg hover:text-danger"
          >
            Regenerate Token
          </Button>
        </div>
      </Card>

      {/* Regenerate Token Confirmation */}
      <Modal
        isOpen={confirmRotateOpen}
        onClose={() => !isRotating && setConfirmRotateOpen(false)}
        title="Regenerate QR Token?"
        description="Printed cards using the old QR code will stop working immediately."
        size="sm"
        footer={
          <>
            <Button
              variant="ghost"
              size="sm"
              disabled={isRotating}
              onClick={() => setConfirmRotateOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              isLoading={isRotating}
              loadingText="Rotating…"
              onClick={handleConfirmRotate}
            >
              Regenerate Token
            </Button>
          </>
        }
      >
        <p className="text-sm text-charcoal/85">
          Only regenerate if a gallery link was leaked or needs to be revoked. A brand-new
          unguessable token and QR code will be created right away.
        </p>
      </Modal>
    </div>
  );
}

export default QrSharingTab;
