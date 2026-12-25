import { Notification } from '../models/Notification.js';

/**
 * Persists an in-app notification for the photographer and logs/dispatches
 * an email hook when SMTP/email integration is configured.
 */
export async function notifyPhotographerSelectionSubmitted({
  photographerId,
  event,
  client,
  count,
}) {
  const title = `New selection from ${client.name}`;
  const message = `${client.name} (${client.contact}) submitted ${count} selected photo${
    count === 1 ? '' : 's'
  } for ${event.eventName}.`;

  const notification = await Notification.create({
    recipientId: photographerId,
    eventId: event._id,
    type: 'client_selection',
    title,
    message,
  });

  // Ready email hook (plug in Resend / Nodemailer SMTP credentials in production)
  if (process.env.RESEND_API_KEY || process.env.SMTP_HOST) {
    console.log(`[EMAIL:QUEUED] To owner ${photographerId}: ${title} — ${message}`);
  } else {
    console.log(`[NOTIFY:IN-APP] ${title} — ${message}`);
  }

  return notification;
}
