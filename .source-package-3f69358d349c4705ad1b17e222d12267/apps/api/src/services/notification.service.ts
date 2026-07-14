import { NotificationChannel, NotificationState, type OrderStatus } from '@prisma/client';
import { Resend } from 'resend';
import twilio from 'twilio';
import { config } from '../config.js';
import { prisma } from '../lib/prisma.js';

type Recipient = { id: string; email: string; phone: string | null; name: string };

const statusLabel: Record<OrderStatus, string> = {
  CREATED: 'Order created', ASSIGNED: 'Agent assigned', PICKED_UP: 'Picked up', IN_TRANSIT: 'In transit',
  OUT_FOR_DELIVERY: 'Out for delivery', DELIVERED: 'Delivered', FAILED: 'Delivery attempt failed',
  RESCHEDULED: 'Delivery rescheduled', CANCELLED: 'Order cancelled',
};

async function storeAndSend(channel: NotificationChannel, recipient: Recipient, orderNumber: string, status: OrderStatus, orderId: string) {
  const subject = `RouteFlow ${orderNumber}: ${statusLabel[status]}`;
  const body = `Hi ${recipient.name}, your order ${orderNumber} is now ${statusLabel[status].toLowerCase()}. Track it from your RouteFlow dashboard.`;
  const notification = await prisma.notification.create({
    data: { userId: recipient.id, orderId, channel, subject, body, state: NotificationState.QUEUED },
  });

  try {
    let providerId: string | undefined;
    if (channel === NotificationChannel.EMAIL) {
      if (!config.resendApiKey) return prisma.notification.update({ where: { id: notification.id }, data: { state: NotificationState.SKIPPED, failure: 'RESEND_API_KEY not configured' } });
      const resend = new Resend(config.resendApiKey);
      const result = await resend.emails.send({ from: config.emailFrom, to: recipient.email, subject, text: body });
      providerId = result.data?.id;
    } else {
      if (!recipient.phone || !config.twilioSid || !config.twilioToken || !config.twilioFrom) {
        return prisma.notification.update({ where: { id: notification.id }, data: { state: NotificationState.SKIPPED, failure: 'SMS provider or recipient phone not configured' } });
      }
      const client = twilio(config.twilioSid, config.twilioToken);
      const result = await client.messages.create({ from: config.twilioFrom, to: recipient.phone, body });
      providerId = result.sid;
    }
    return prisma.notification.update({ where: { id: notification.id }, data: { state: NotificationState.SENT, providerId, sentAt: new Date() } });
  } catch (error) {
    return prisma.notification.update({
      where: { id: notification.id }, data: { state: NotificationState.FAILED, failure: error instanceof Error ? error.message.slice(0, 500) : 'Unknown provider error' },
    });
  }
}

/** Provider failures never roll back an operational status; they are auditable and retryable. */
export async function notifyOrderStatus(customer: Recipient, order: { id: string; orderNumber: string; status: OrderStatus }) {
  await Promise.all([
    storeAndSend(NotificationChannel.EMAIL, customer, order.orderNumber, order.status, order.id),
    storeAndSend(NotificationChannel.SMS, customer, order.orderNumber, order.status, order.id),
  ]);
}
