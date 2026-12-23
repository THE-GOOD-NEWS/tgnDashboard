import * as webpush from "web-push";
import PushSubscriptionModel, {
  IPushSubscription,
} from "@/app/models/pushSubscriptionModel";
import NotificationLogModel from "@/app/models/notificationLogModel";

let vapidConfigured = false;

export function getPublicVapidKey(): string {
  return (process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "").trim();
}

export function isPushConfigured(): boolean {
  const pub = getPublicVapidKey();
  const priv = (process.env.VAPID_PRIVATE_KEY || "").trim();
  const subj = (process.env.VAPID_SUBJECT || "").trim();
  return Boolean(pub && priv && subj);
}

export function ensureVapidConfigured(): boolean {
  if (!isPushConfigured()) return false;
  if (!vapidConfigured) {
    webpush.setVapidDetails(
      process.env.VAPID_SUBJECT!.trim(),
      process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!.trim(),
      process.env.VAPID_PRIVATE_KEY!.trim()
    );
    vapidConfigured = true;
  }
  return true;
}

export function sanitizeRelativeUrl(url?: string | null): string {
  if (!url || typeof url !== "string") return "/en/app";
  const trimmed = url.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return "/en/app";
  return trimmed;
}

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  logId?: string;
  tag?: string;
  icon?: string;
  badge?: string;
}

export interface BatchSendResult {
  deliveredCount: number;
  expiredRemovedCount: number;
  failedCount: number;
}

export async function sendPushToSubscriptions(
  subscriptions: IPushSubscription[],
  payload: PushPayload,
  batchSize = 25
): Promise<BatchSendResult> {
  if (!ensureVapidConfigured()) {
    throw new Error("Web Push VAPID keys are not configured on the server.");
  }

  let deliveredCount = 0;
  let expiredRemovedCount = 0;
  let failedCount = 0;

  const serializedPayload = JSON.stringify({
    title: payload.title,
    body: payload.body,
    url: sanitizeRelativeUrl(payload.url),
    logId: payload.logId || undefined,
    tag: payload.tag || undefined,
    icon: payload.icon || "/icons/icon-192x192.png",
    badge: payload.badge || "/icons/badge-72x72.png",
  });

  const now = new Date();

  for (let i = 0; i < subscriptions.length; i += batchSize) {
    const batch = subscriptions.slice(i, i + batchSize);
    const results = await Promise.allSettled(
      batch.map(async (sub) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: {
                p256dh: sub.keys.p256dh,
                auth: sub.keys.auth,
              },
            },
            serializedPayload,
            { TTL: 60 * 60 * 24 }
          );

          await PushSubscriptionModel.updateOne(
            { _id: sub._id },
            {
              $set: { lastPushSentAt: now },
              $inc: { unacknowledgedPushCount: 1 },
            }
          );

          return { outcome: "delivered" as const };
        } catch (err: any) {
          const statusCode = err?.statusCode || err?.status;
          if (statusCode === 404 || statusCode === 410) {
            await PushSubscriptionModel.deleteOne({ _id: sub._id });
            await NotificationLogModel.create({
              userId: sub.userId || null,
              visitorId: sub.visitorId || null,
              type: "SUBSCRIPTION_EXPIRED",
              channel: "web_push",
              status: "logged",
              reason: `HTTP ${statusCode} from push service — auto-removed`,
            });
            return { outcome: "expired" as const };
          }
          console.error(
            "Web push send error:",
            statusCode || err?.message || err
          );
          return { outcome: "failed" as const };
        }
      })
    );

    for (const res of results) {
      if (res.status === "fulfilled") {
        if (res.value.outcome === "delivered") deliveredCount++;
        else if (res.value.outcome === "expired") expiredRemovedCount++;
        else failedCount++;
      } else {
        failedCount++;
      }
    }
  }

  return { deliveredCount, expiredRemovedCount, failedCount };
}
