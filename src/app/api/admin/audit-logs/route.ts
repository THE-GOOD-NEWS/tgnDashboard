import { NextRequest, NextResponse } from "next/server";
import { ConnectDB } from "@/config/db";
import AuditLogModel from "@/app/models/auditLogModel";
import { requirePermission } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const auth = await requirePermission("audit:view", req);
    if (!auth.authorized) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    await ConnectDB();

    const logs = await AuditLogModel.find({})
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    return NextResponse.json({
      logs: logs.map((l: any) => ({
        id: l._id.toString(),
        actorEmail: l.actorEmail,
        actorRole: l.actorRole,
        action: l.action,
        targetType: l.targetType,
        targetId: l.targetId || null,
        targetLabel: l.targetLabel || null,
        details: l.details || "",
        metadata: l.metadata || {},
        createdAt: l.createdAt,
      })),
    });
  } catch (error) {
    console.error("GET /api/admin/audit-logs error:", error);
    return NextResponse.json(
      { error: "Failed to load audit logs" },
      { status: 500 }
    );
  }
}
