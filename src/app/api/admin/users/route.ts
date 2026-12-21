import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { ConnectDB } from "@/config/db";
import UserModel from "@/app/models/userModel";
import RoleModel from "@/app/models/roleModel";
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
    const auth = await requirePermission("users:view", req);
    if (!auth.authorized) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    await ensureDefaultRoles();

    const { searchParams } = new URL(req.url);
    const search = (searchParams.get("q") || "").trim();
    const scope = (searchParams.get("scope") || "team").trim().toLowerCase();

    const andFilters: Record<string, any>[] = [];

    if (scope === "team") {
      andFilters.push({
        $or: [
          {
            role: {
              $exists: true,
              $nin: [null, "", "customer", "CUSTOMER", "Customer"],
            },
          },
          { "extraPermissions.0": { $exists: true } },
        ],
      });
    }

    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      andFilters.push({
        $or: [
          { email: { $regex: escaped, $options: "i" } },
          { username: { $regex: escaped, $options: "i" } },
          { firstName: { $regex: escaped, $options: "i" } },
          { lastName: { $regex: escaped, $options: "i" } },
        ],
      });
    }

    const filter: Record<string, any> =
      andFilters.length > 0 ? { $and: andFilters } : {};

    const [users, roles] = await Promise.all([
      UserModel.find(filter)
        .select(
          "_id username firstName lastName email role extraPermissions deniedPermissions createdAt"
        )
        .sort({ createdAt: -1 })
        .limit(200)
        .lean(),
      RoleModel.find({}).sort({ isSystem: -1, createdAt: 1 }).lean(),
    ]);

    return NextResponse.json({
      canManageUsers:
        auth.access.role === "ceo" ||
        auth.access.permissions.includes("users:manage"),
      actorRole: auth.access.role,
      permissionCatalog: PERMISSION_CATALOG,
      roles: roles.map((r: any) => ({
        key: r.key,
        label: r.label,
        permissions: Array.isArray(r.permissions) ? r.permissions : [],
        isLocked: Boolean(r.isLocked),
      })),
      users: users.map((u: any) => {
        const name =
          [u.firstName, u.lastName].filter(Boolean).join(" ").trim() ||
          u.username ||
          u.email;
        return {
          id: u._id.toString(),
          name,
          email: u.email || u.username,
          role: normalizeRoleKey(u.role),
          extraPermissions: Array.isArray(u.extraPermissions)
            ? u.extraPermissions
            : [],
          deniedPermissions: Array.isArray(u.deniedPermissions)
            ? u.deniedPermissions
            : [],
          createdAt: u.createdAt || null,
        };
      }),
    });
  } catch (error) {
    console.error("GET /api/admin/users error:", error);
    return NextResponse.json(
      { error: "Failed to load users" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await requirePermission("users:manage", req);
    if (!auth.authorized) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const body = await req.json();
    const userId = typeof body?.userId === "string" ? body.userId.trim() : "";
    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return NextResponse.json(
        { error: "Valid userId is required" },
        { status: 400 }
      );
    }

    await ensureDefaultRoles();
    await ConnectDB();

    const targetUser = await UserModel.findById(userId);
    if (!targetUser) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const currentRole = normalizeRoleKey(targetUser.role);

    if (
      auth.access.role !== "ceo" &&
      (currentRole === "ceo" ||
        (typeof body?.role === "string" &&
          normalizeRoleKey(body.role) === "ceo"))
    ) {
      return NextResponse.json(
        { error: "Only the CEO can modify or assign the CEO role" },
        { status: 403 }
      );
    }

    let modified = false;

    if (typeof body?.role === "string" && body.role.trim()) {
      const nextRole = normalizeRoleKey(body.role);
      if (nextRole !== "customer") {
        const roleExists = await RoleModel.exists({ key: nextRole });
        if (!roleExists) {
          return NextResponse.json(
            { error: `Role '${nextRole}' does not exist` },
            { status: 400 }
          );
        }
      }
      if (nextRole !== currentRole) {
        targetUser.role = nextRole;
        modified = true;
        await writeAuditLog({
          actor: auth.access,
          action: "USER_ROLE_CHANGED",
          targetType: "user",
          targetId: targetUser._id.toString(),
          targetLabel: targetUser.email || targetUser.username,
          details: `Changed role for ${targetUser.email || targetUser.username} from '${currentRole}' to '${nextRole}'`,
          metadata: { fromRole: currentRole, toRole: nextRole },
        });
      }
    }

    if (
      Array.isArray(body?.extraPermissions) ||
      Array.isArray(body?.deniedPermissions)
    ) {
      const nextExtra = Array.isArray(body?.extraPermissions)
        ? sanitizePermissions(body.extraPermissions)
        : sanitizePermissions(targetUser.extraPermissions);
      const nextDenied = Array.isArray(body?.deniedPermissions)
        ? sanitizePermissions(body.deniedPermissions).filter(
            (p) => !nextExtra.includes(p)
          )
        : sanitizePermissions(targetUser.deniedPermissions);

      targetUser.extraPermissions = nextExtra;
      targetUser.deniedPermissions = nextDenied;
      modified = true;

      await writeAuditLog({
        actor: auth.access,
        action: "USER_PERMISSIONS_UPDATED",
        targetType: "user",
        targetId: targetUser._id.toString(),
        targetLabel: targetUser.email || targetUser.username,
        details: `Updated permission overrides for ${targetUser.email || targetUser.username} (+${nextExtra.length} extra, -${nextDenied.length} denied)`,
        metadata: {
          extraPermissions: nextExtra,
          deniedPermissions: nextDenied,
        },
      });
    }

    if (modified) {
      await targetUser.save();
    }

    return NextResponse.json({
      success: true,
      user: {
        id: targetUser._id.toString(),
        email: targetUser.email,
        role: normalizeRoleKey(targetUser.role),
        extraPermissions: targetUser.extraPermissions || [],
        deniedPermissions: targetUser.deniedPermissions || [],
      },
    });
  } catch (error) {
    console.error("PATCH /api/admin/users error:", error);
    return NextResponse.json(
      { error: "Failed to update user access" },
      { status: 500 }
    );
  }
}
