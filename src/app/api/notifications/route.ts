import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { ConnectDB } from "@/config/db";
import UserModel from "@/app/models/userModel";
import PushSubscriptionModel from "@/app/models/pushSubscriptionModel";
import NotificationLogModel from "@/app/models/notificationLogModel";
import {
  isPushConfigured,
  sanitizeRelativeUrl,
  sendPushToSubscriptions,
} from "@/lib/web-push";

export const dynamic = "force-dynamic";

function computeHealthStatus(sub: {
  lastReceivedAt?: Date | null;
  unacknowledgedPushCount?: number;
}): "Verified on Device" | "Subscribed" | "Unresponsive" {
  if ((sub.unacknowledgedPushCount || 0) >= 2) return "Unresponsive";
  if (sub.lastReceivedAt) return "Verified on Device";
  return "Subscribed";
}

export async function GET() {
  try {
    await ConnectDB();

    const [subscriptions, broadcasts, activityLogs] = await Promise.all([
      PushSubscriptionModel.find({ isActive: true })
        .sort({ updatedAt: -1 })
        .lean(),
      NotificationLogModel.find({ type: "ADMIN_BROADCAST" })
        .sort({ createdAt: -1 })
        .limit(30)
        .lean(),
      NotificationLogModel.find({
        type: {
          $in: [
            "SUBSCRIPTION_CREATED",
            "SUBSCRIPTION_SYNCED",
            "SUBSCRIPTION_REMOVED",
            "SUBSCRIPTION_EXPIRED",
            "ADMIN_BROADCAST",
          ],
        },
      })
        .sort({ createdAt: -1 })
        .limit(40)
        .lean(),
    ]);

    const userIds = Array.from(
      new Set(
        subscriptions
          .map((s: any) => (s.userId ? s.userId.toString() : null))
          .filter(Boolean)
      )
    );

    const users = userIds.length
      ? await UserModel.find({ _id: { $in: userIds } })
          .select("_id firstName lastName username email role")
          .lean()
      : [];

    const userMap = new Map<string, any>();
    for (const u of users as any[]) {
      userMap.set(u._id.toString(), u);
    }

    const uniqueRegisteredUserIds = new Set<string>();
    const uniqueGuestKeys = new Set<string>();
    let unresponsiveCount = 0;

    const devices = subscriptions.map((sub: any) => {
      const uid = sub.userId ? sub.userId.toString() : null;
      const linkedUser = uid ? userMap.get(uid) || null : null;
      const effectiveRole = linkedUser?.role || sub.role || "guest";
      const health = computeHealthStatus(sub);
      if (health === "Unresponsive") unresponsiveCount++;

      if (uid && linkedUser) {
        uniqueRegisteredUserIds.add(uid);
      } else {
        uniqueGuestKeys.add(sub.visitorId || sub._id.toString());
      }

      const fullName = linkedUser
        ? [linkedUser.firstName, linkedUser.lastName]
            .filter(Boolean)
            .join(" ")
            .trim() ||
          linkedUser.username ||
          linkedUser.email
        : null;

      return {
        id: sub._id.toString(),
        visitorId: sub.visitorId || null,
        role: effectiveRole,
        language: sub.language || "en",
        device: sub.device || {
          browser: "Unknown",
          os: "Unknown",
          deviceType: "desktop",
          label: "Unknown Device",
        },
        linkedAccount: linkedUser
          ? {
              id: linkedUser._id.toString(),
              name: fullName,
              email: linkedUser.email || "",
              role: linkedUser.role || "customer",
            }
          : null,
        lastPushSentAt: sub.lastPushSentAt || null,
        lastReceivedAt: sub.lastReceivedAt || null,
        unacknowledgedPushCount: sub.unacknowledgedPushCount || 0,
        healthStatus: health,
        createdAt: sub.createdAt,
      };
    });

    return NextResponse.json({
      configured: isPushConfigured(),
      stats: {
        activeDevices: devices.length,
        totalSubscribers: uniqueRegisteredUserIds.size + uniqueGuestKeys.size,
        registeredUsers: uniqueRegisteredUserIds.size,
        guests: uniqueGuestKeys.size,
        unresponsiveCount,
      },
      devices,
      broadcasts: broadcasts.map((b: any) => ({
        id: b._id.toString(),
        title: b.title || "",
        body: b.body || "",
        url: b.url || "/en/app",
        audience: b.audience || "all",
        status: b.status || "sent",
        deliveredCount: b.deliveredCount || 0,
        receivedCount: b.receivedCount || 0,
        clickedCount: b.clickedCount || 0,
        expiredRemovedCount: b.expiredRemovedCount || 0,
        failedCount: b.failedCount || 0,
        createdAt: b.createdAt,
      })),
      logs: activityLogs.map((l: any) => ({
        id: l._id.toString(),
        type: l.type,
        visitorId: l.visitorId || null,
        userEmail: l.userEmail || null,
        audience: l.audience || null,
        title: l.title || null,
        status: l.status || "logged",
        reason: l.reason || null,
        deliveredCount: l.deliveredCount || 0,
        expiredRemovedCount: l.expiredRemovedCount || 0,
        createdAt: l.createdAt,
      })),
    });
  } catch (error) {
    console.error("GET /api/notifications error:", error);
    return NextResponse.json(
      { error: "Failed to load notifications dashboard" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!isPushConfigured()) {
      return NextResponse.json(
        { error: "Web Push VAPID keys are not configured in dashboard .env" },
        { status: 503 }
      );
    }

    const body = await req.json();
    const audience = typeof body?.audience === "string" ? body.audience : "all";
    const targetEmail =
      typeof body?.targetEmail === "string"
        ? body.targetEmail.trim().toLowerCase()
        : "";
    const titleEn = typeof body?.titleEn === "string" ? body.titleEn.trim() : "";
    const bodyEn = typeof body?.bodyEn === "string" ? body.bodyEn.trim() : "";
    const titleAr = typeof body?.titleAr === "string" ? body.titleAr.trim() : "";
    const bodyAr = typeof body?.bodyAr === "string" ? body.bodyAr.trim() : "";
    const fallbackTitle = titleEn || titleAr;
    const fallbackBody = bodyEn || bodyAr;
    const url = sanitizeRelativeUrl(body?.url);

    if (!fallbackTitle || !fallbackBody) {
      return NextResponse.json(
        { error: "Title and message body are required" },
        { status: 400 }
      );
    }

    await ConnectDB();

    const query: Record<string, any> = { isActive: true };
    let audienceLabel = "All Subscribers";

    if (audience === "registered") {
      query.userId = { $ne: null };
      audienceLabel = "Registered Users";
    } else if (audience === "guests") {
      query.$or = [{ userId: null }, { userId: { $exists: false } }];
      audienceLabel = "Guests Only";
    } else if (audience === "email") {
      if (!targetEmail) {
        return NextResponse.json(
          { error: "Target email is required" },
          { status: 400 }
        );
      }
      const targetUser = await UserModel.findOne({
        email: {
          $regex: `^${targetEmail.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
          $options: "i",
        },
      })
        .select("_id email")
        .lean<{ _id: any; email: string }>();

      if (!targetUser) {
        return NextResponse.json(
          { error: `No user found with email ${targetEmail}` },
          { status: 404 }
        );
      }
      query.userId = targetUser._id;
      audienceLabel = `Email: ${targetUser.email}`;
    }

    const targets = await PushSubscriptionModel.find(query);
    if (targets.length === 0) {
      return NextResponse.json(
        { error: "No active subscribed devices match the selected audience" },
        { status: 404 }
      );
    }

    const log = await NotificationLogModel.create({
      type: "ADMIN_BROADCAST",
      channel: "web_push",
      audience: audienceLabel,
      title: titleEn && titleAr ? `${titleEn} / ${titleAr}` : fallbackTitle,
      body: bodyEn && bodyAr ? `${bodyEn} / ${bodyAr}` : fallbackBody,
      url,
      status: "sending",
    });

    const logId = log._id.toString();
    let totalDelivered = 0;
    let totalExpired = 0;
    let totalFailed = 0;

    if (titleEn && bodyEn && titleAr && bodyAr) {
      const arTargets = targets.filter((t) => t.language === "ar");
      const enTargets = targets.filter((t) => t.language !== "ar");

      if (enTargets.length > 0) {
        const enRes = await sendPushToSubscriptions(
          enTargets,
          { title: titleEn, body: bodyEn, url, logId },
          25
        );
        totalDelivered += enRes.deliveredCount;
        totalExpired += enRes.expiredRemovedCount;
        totalFailed += enRes.failedCount;
      }
      if (arTargets.length > 0) {
        const arRes = await sendPushToSubscriptions(
          arTargets,
          { title: titleAr, body: bodyAr, url, logId },
          25
        );
        totalDelivered += arRes.deliveredCount;
        totalExpired += arRes.expiredRemovedCount;
        totalFailed += arRes.failedCount;
      }
    } else {
      const res = await sendPushToSubscriptions(
        targets,
        { title: fallbackTitle, body: fallbackBody, url, logId },
        25
      );
      totalDelivered = res.deliveredCount;
      totalExpired = res.expiredRemovedCount;
      totalFailed = res.failedCount;
    }

    log.deliveredCount = totalDelivered;
    log.expiredRemovedCount = totalExpired;
    log.failedCount = totalFailed;
    log.status =
      totalDelivered > 0 ? (totalFailed > 0 ? "partial" : "sent") : "failed";
    await log.save();

    return NextResponse.json({
      success: true,
      logId,
      targetCount: targets.length,
      deliveredCount: totalDelivered,
      expiredRemovedCount: totalExpired,
      failedCount: totalFailed,
    });
  } catch (error: any) {
    console.error("POST /api/notifications error:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to send push notification" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    await ConnectDB();
    const { searchParams } = new URL(req.url);
    const pruneUnresponsive = searchParams.get("pruneUnresponsive") === "true";
    const id = searchParams.get("id");

    if (pruneUnresponsive) {
      const unresponsive = await PushSubscriptionModel.find({
        unacknowledgedPushCount: { $gte: 2 },
      }).lean();

      if (unresponsive.length === 0) {
        return NextResponse.json({ success: true, removedCount: 0 });
      }

      await PushSubscriptionModel.deleteMany({
        _id: { $in: unresponsive.map((s: any) => s._id) },
      });

      await NotificationLogModel.create({
        type: "SUBSCRIPTION_REMOVED",
        channel: "web_push",
        status: "logged",
        reason: `Pruned ${unresponsive.length} unresponsive device(s)`,
      });

      return NextResponse.json({
        success: true,
        removedCount: unresponsive.length,
      });
    }

    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { error: "Valid subscription id is required" },
        { status: 400 }
      );
    }

    await PushSubscriptionModel.deleteOne({ _id: id });
    await NotificationLogModel.create({
      type: "SUBSCRIPTION_REMOVED",
      channel: "web_push",
      status: "logged",
      reason: "Removed by dashboard admin",
    });

    return NextResponse.json({ success: true, removedCount: 1 });
  } catch (error) {
    console.error("DELETE /api/notifications error:", error);
    return NextResponse.json(
      { error: "Failed to remove subscription" },
      { status: 500 }
    );
  }
}
