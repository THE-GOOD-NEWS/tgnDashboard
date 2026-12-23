import { NextRequest, NextResponse } from "next/server";
import { ConnectDB } from "@/config/db";
import RoleModel from "@/app/models/roleModel";
import UserModel from "@/app/models/userModel";
import {
  PERMISSION_CATALOG,
  ensureDefaultRoles,
  normalizeRoleKey,
  requirePermission,
  sanitizePermissions,
  writeAuditLog,
} from "@/lib/permissions";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const auth = await requirePermission("roles:manage", req);
    if (!auth.authorized) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    await ensureDefaultRoles();

    const [roles, userCounts] = await Promise.all([
      RoleModel.find({}).sort({ isSystem: -1, createdAt: 1 }).lean(),
      UserModel.aggregate([
        {
          $group: {
            _id: { $toLower: { $ifNull: ["$role", "customer"] } },
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const countMap = new Map<string, number>();
    for (const row of userCounts as any[]) {
      const normalized = normalizeRoleKey(row._id);
      countMap.set(normalized, (countMap.get(normalized) || 0) + row.count);
    }

    return NextResponse.json({
      permissionCatalog: PERMISSION_CATALOG,
      roles: roles.map((r: any) => ({
        id: r._id.toString(),
        key: r.key,
        label: r.label,
        description: r.description || "",
        permissions: Array.isArray(r.permissions) ? r.permissions : [],
        isSystem: Boolean(r.isSystem),
        isLocked: Boolean(r.isLocked),
        userCount: countMap.get(r.key) || 0,
      })),
    });
  } catch (error) {
    console.error("GET /api/admin/roles error:", error);
    return NextResponse.json(
      { error: "Failed to load roles" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requirePermission("roles:manage", req);
    if (!auth.authorized) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const body = await req.json();
    const rawKey = typeof body?.key === "string" ? body.key : "";
    const key = rawKey
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, "_")
      .replace(/^_+|_+$/g, "");
    const label = typeof body?.label === "string" ? body.label.trim() : "";
    const description =
      typeof body?.description === "string" ? body.description.trim() : "";
    const permissions = sanitizePermissions(body?.permissions);

    if (!key || key.length < 2 || !label) {
      return NextResponse.json(
        { error: "Valid role key and label are required" },
        { status: 400 }
      );
    }

    if (key === "ceo" || key === "customer") {
      return NextResponse.json(
        { error: "Cannot create a role with a reserved key" },
        { status: 400 }
      );
    }

    await ConnectDB();
    const existing = await RoleModel.findOne({ key });
    if (existing) {
      return NextResponse.json(
        { error: `Role '${key}' already exists` },
        { status: 409 }
      );
    }

    const created = await RoleModel.create({
      key,
      label,
      description,
      permissions,
      isSystem: false,
      isLocked: false,
    });

    await writeAuditLog({
      actor: auth.access,
      action: "ROLE_CREATED",
      targetType: "role",
      targetId: created._id.toString(),
      targetLabel: created.label,
      details: `Created custom role '${created.label}' (${created.key}) with ${permissions.length} permission(s)`,
      metadata: { key: created.key, permissions },
    });

    return NextResponse.json(
      {
        success: true,
        role: {
          id: created._id.toString(),
          key: created.key,
          label: created.label,
          description: created.description,
          permissions: created.permissions,
          isSystem: created.isSystem,
          isLocked: created.isLocked,
          userCount: 0,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/admin/roles error:", error);
    return NextResponse.json(
      { error: "Failed to create role" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await requirePermission("roles:manage", req);
    if (!auth.authorized) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const body = await req.json();
    const key =
      typeof body?.key === "string" ? body.key.trim().toLowerCase() : "";
    if (!key) {
      return NextResponse.json(
        { error: "Role key is required" },
        { status: 400 }
      );
    }

    await ensureDefaultRoles();
    const role = await RoleModel.findOne({ key });
    if (!role) {
      return NextResponse.json({ error: "Role not found" }, { status: 404 });
    }

    if (role.isLocked || role.key === "ceo") {
      return NextResponse.json(
        { error: "The CEO role is locked to full access and cannot be modified" },
        { status: 400 }
      );
    }

    const prevPermissions = [...(role.permissions || [])];
    const nextPermissions = sanitizePermissions(body?.permissions);

    role.permissions = nextPermissions;
    if (typeof body?.label === "string" && body.label.trim()) {
      role.label = body.label.trim();
    }
    if (typeof body?.description === "string") {
      role.description = body.description.trim();
    }
    await role.save();

    const added = nextPermissions.filter((p) => !prevPermissions.includes(p));
    const removed = prevPermissions.filter((p) => !nextPermissions.includes(p));

    await writeAuditLog({
      actor: auth.access,
      action: "ROLE_UPDATED",
      targetType: "role",
      targetId: role._id.toString(),
      targetLabel: role.label,
      details: `Updated permissions for '${role.label}' (+${added.length}, -${removed.length})`,
      metadata: { key: role.key, added, removed, nextPermissions },
    });

    return NextResponse.json({
      success: true,
      role: {
        id: role._id.toString(),
        key: role.key,
        label: role.label,
        description: role.description,
        permissions: role.permissions,
        isSystem: role.isSystem,
        isLocked: role.isLocked,
      },
    });
  } catch (error) {
    console.error("PATCH /api/admin/roles error:", error);
    return NextResponse.json(
      { error: "Failed to update role" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await requirePermission("roles:manage", req);
    if (!auth.authorized) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { searchParams } = new URL(req.url);
    const key = (searchParams.get("key") || "").trim().toLowerCase();

    if (!key) {
      return NextResponse.json(
        { error: "Role key is required" },
        { status: 400 }
      );
    }

    await ConnectDB();
    const role = await RoleModel.findOne({ key });
    if (!role) {
      return NextResponse.json({ error: "Role not found" }, { status: 404 });
    }

    if (role.isSystem || role.isLocked) {
      return NextResponse.json(
        { error: "System roles cannot be deleted" },
        { status: 400 }
      );
    }

    const assignedUsers = await UserModel.countDocuments({ role: key });
    if (assignedUsers > 0) {
      return NextResponse.json(
        {
          error: `Cannot delete role '${role.label}' because ${assignedUsers} user(s) still have it assigned.`,
        },
        { status: 409 }
      );
    }

    await RoleModel.deleteOne({ _id: role._id });

    await writeAuditLog({
      actor: auth.access,
      action: "ROLE_DELETED",
      targetType: "role",
      targetId: role._id.toString(),
      targetLabel: role.label,
      details: `Deleted custom role '${role.label}' (${role.key})`,
      metadata: { key: role.key },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE /api/admin/roles error:", error);
    return NextResponse.json(
      { error: "Failed to delete role" },
      { status: 500 }
    );
  }
}
