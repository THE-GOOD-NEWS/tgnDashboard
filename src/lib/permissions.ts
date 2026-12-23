import { ConnectDB } from "@/config/db";
import UserModel from "@/app/models/userModel";
import RoleModel from "@/app/models/roleModel";
import AuditLogModel, { AuditAction } from "@/app/models/auditLogModel";
import { getToken, verifyToken } from "@/utils/auth";

export interface PermissionDefinition {
  key: string;
  label: string;
  group: string;
  description: string;
}

export const PERMISSION_CATALOG: PermissionDefinition[] = [
  // Overview
  {
    key: "overview:view",
    label: "View Overview",
    group: "Overview",
    description: "Access the main dashboard overview page (/)",
  },
  // Articles
  {
    key: "articles:view",
    label: "View Articles",
    group: "Editorial",
    description: "Access the Articles tab (/pages/articles)",
  },
  {
    key: "articles:create",
    label: "Create Article Drafts",
    group: "Editorial",
    description: "Create new article drafts (guest writers / editors)",
  },
  {
    key: "articles:publish",
    label: "Edit & Publish Articles",
    group: "Editorial",
    description: "Edit and publish articles live",
  },
  {
    key: "article_categories:manage",
    label: "Manage Article Categories",
    group: "Editorial",
    description: "Access Article Categories (/pages/article-categories)",
  },
  // Forms
  {
    key: "forms:view",
    label: "View Form Submissions",
    group: "Operations",
    description: "Access Forms tab (/pages/forms)",
  },
  // Workshops
  {
    key: "workshops:view",
    label: "View Workshops",
    group: "Workshops",
    description: "Access Workshops tab (/pages/workshops)",
  },
  {
    key: "workshops:manage",
    label: "Manage Workshops & Check-in",
    group: "Workshops",
    description: "Manage workshops, packages, attendance requests, and QR check-in",
  },
  // Finance
  {
    key: "finance:view",
    label: "View Finance Reports",
    group: "Finance",
    description: "Access Finance tab (/pages/finance) and revenue reports",
  },
  {
    key: "finance:export",
    label: "Export Finance Reports",
    group: "Finance",
    description: "Export financial reports as CSV",
  },
  // HR
  {
    key: "hr:view",
    label: "View HR Section",
    group: "HR",
    description: "View HR directory and tools",
  },
  {
    key: "hr:manage",
    label: "Manage HR",
    group: "HR",
    description: "Manage team records and hiring requests",
  },
  // Users / Newsletters / Interactions
  {
    key: "users:view",
    label: "View Users",
    group: "Users & Community",
    description: "Access Users tab (/pages/users) and Access Control (/pages/access)",
  },
  {
    key: "users:manage",
    label: "Manage User Roles & Overrides",
    group: "Users & Community",
    description: "Assign roles and grant/deny extra tab permissions per user",
  },
  {
    key: "newsletters:view",
    label: "View Newsletters",
    group: "Users & Community",
    description: "Access Newsletters tab (/pages/newsletters)",
  },
  {
    key: "interactions:view",
    label: "View Interactions",
    group: "Users & Community",
    description: "Access Interactions tab (/interactions)",
  },
  // Governance
  {
    key: "roles:manage",
    label: "Manage Roles Matrix",
    group: "Governance",
    description: "Create custom roles and toggle tab permissions for any role (/pages/roles)",
  },
  {
    key: "audit:view",
    label: "View Audit Logs",
    group: "Governance",
    description: "View role & permission change history (/pages/audit-logs)",
  },
];

export const ALL_PERMISSION_KEYS = PERMISSION_CATALOG.map((p) => p.key);
export const VALID_PERMISSION_SET = new Set(ALL_PERMISSION_KEYS);

export interface DefaultRoleSeed {
  key: string;
  label: string;
  description: string;
  permissions: string[];
  isSystem: boolean;
  isLocked: boolean;
}

export const DEFAULT_ROLES: DefaultRoleSeed[] = [
  {
    key: "ceo",
    label: "CEO",
    description: "Full unrestricted access to every tab, role, and audit log.",
    permissions: ALL_PERMISSION_KEYS,
    isSystem: true,
    isLocked: true,
  },
  {
    key: "admin",
    label: "Admin",
    description: "Full operational access to editorial, forms, workshops, users, newsletters, and interactions.",
    permissions: [
      "overview:view",
      "articles:view",
      "articles:create",
      "articles:publish",
      "article_categories:manage",
      "forms:view",
      "workshops:view",
      "workshops:manage",
      "users:view",
      "newsletters:view",
      "interactions:view",
      "audit:view",
    ],
    isSystem: true,
    isLocked: false,
  },
  {
    key: "hr",
    label: "HR",
    description: "Human Resources access for team management, forms, and user directory.",
    permissions: ["hr:view", "hr:manage", "forms:view", "users:view"],
    isSystem: true,
    isLocked: false,
  },
  {
    key: "guest_writer",
    label: "Guest Writer",
    description: "Can view articles and create drafts without publishing.",
    permissions: ["articles:view", "articles:create"],
    isSystem: true,
    isLocked: false,
  },
];

export function normalizeRoleKey(role?: string | null): string {
  const raw = (role || "customer").trim().toLowerCase();
  if (raw === "guestwriter") return "guest_writer";
  return raw;
}

export async function ensureDefaultRoles(): Promise<void> {
  await ConnectDB();
  for (const seed of DEFAULT_ROLES) {
    await RoleModel.updateOne(
      { key: seed.key },
      {
        $setOnInsert: {
          key: seed.key,
          label: seed.label,
          description: seed.description,
          permissions: seed.permissions,
          isSystem: seed.isSystem,
          isLocked: seed.isLocked,
        },
      },
      { upsert: true }
    );
  }
}

export function sanitizePermissions(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const unique = new Set<string>();
  for (const item of input) {
    if (typeof item === "string" && VALID_PERMISSION_SET.has(item.trim())) {
      unique.add(item.trim());
    }
  }
  return Array.from(unique);
}

export function computeEffectivePermissions(
  roleKey: string,
  rolePermissions: string[] = [],
  extraPermissions: string[] = [],
  deniedPermissions: string[] = []
): string[] {
  const normalized = normalizeRoleKey(roleKey);
  if (normalized === "ceo") {
    return [...ALL_PERMISSION_KEYS];
  }

  const effective = new Set<string>();
  for (const p of rolePermissions) {
    if (VALID_PERMISSION_SET.has(p)) effective.add(p);
  }
  for (const p of extraPermissions) {
    if (VALID_PERMISSION_SET.has(p)) effective.add(p);
  }
  for (const p of deniedPermissions) {
    effective.delete(p);
  }
  return Array.from(effective);
}

export function getTokenFromRequest(request?: Request): string | undefined {
  try {
    const cookieToken = getToken();
    if (cookieToken) return cookieToken;
  } catch {
    // fallback to header parsing
  }
  if (request) {
    const cookieHeader = request.headers.get("cookie") || "";
    const match = cookieHeader.match(/(?:^|;\s*)token=([^;]+)/);
    if (match) return decodeURIComponent(match[1]);
  }
  return undefined;
}

export interface CurrentUserAccess {
  userId: string;
  username: string;
  email: string;
  name: string;
  role: string;
  roleLabel: string;
  permissions: string[];
  extraPermissions: string[];
  deniedPermissions: string[];
  hasAnyDashboardAccess: boolean;
}

export async function getCurrentUserAccess(
  request?: Request
): Promise<CurrentUserAccess | null> {
  const token = getTokenFromRequest(request);
  if (!token) return null;

  const decoded: any = verifyToken(token);
  if (!decoded || !decoded.id) return null;

  await ensureDefaultRoles();

  const dbUser = await UserModel.findById(decoded.id)
    .select(
      "_id username email role firstName lastName extraPermissions deniedPermissions"
    )
    .lean<{
      _id: any;
      username?: string;
      email?: string;
      role?: string;
      firstName?: string;
      lastName?: string;
      extraPermissions?: string[];
      deniedPermissions?: string[];
    }>();

  if (!dbUser) return null;

  const roleKey = normalizeRoleKey(dbUser.role);
  const roleDoc = await RoleModel.findOne({ key: roleKey })
    .select("key label permissions")
    .lean<{ key: string; label: string; permissions: string[] }>();

  const extraPermissions = sanitizePermissions(dbUser.extraPermissions);
  const deniedPermissions = sanitizePermissions(dbUser.deniedPermissions);

  const permissions = computeEffectivePermissions(
    roleKey,
    roleDoc?.permissions || [],
    extraPermissions,
    deniedPermissions
  );

  const fullName =
    [dbUser.firstName, dbUser.lastName].filter(Boolean).join(" ").trim() ||
    dbUser.username ||
    dbUser.email ||
    "User";

  const hasAnyDashboardAccess = roleKey === "ceo" || permissions.length > 0;

  return {
    userId: dbUser._id.toString(),
    username: dbUser.username || "",
    email: dbUser.email || "",
    name: fullName,
    role: roleKey,
    roleLabel: roleDoc?.label || roleKey.toUpperCase(),
    permissions,
    extraPermissions,
    deniedPermissions,
    hasAnyDashboardAccess,
  };
}

export async function requirePermission(
  permission: string,
  request?: Request
) {
  const access = await getCurrentUserAccess(request);
  if (!access) {
    return {
      authorized: false as const,
      status: 401,
      error: "Unauthorized",
      access: null,
    };
  }

  if (access.role === "ceo" || access.permissions.includes(permission)) {
    return {
      authorized: true as const,
      status: 200,
      error: null,
      access,
    };
  }

  return {
    authorized: false as const,
    status: 403,
    error: `Forbidden: missing permission '${permission}'`,
    access,
  };
}

export async function writeAuditLog(params: {
  actor: CurrentUserAccess;
  action: AuditAction;
  targetType: "role" | "user" | "system";
  targetId?: string | null;
  targetLabel?: string | null;
  details: string;
  metadata?: Record<string, any>;
}) {
  try {
    await ConnectDB();
    await AuditLogModel.create({
      actorId: params.actor.userId || null,
      actorEmail: params.actor.email || params.actor.username || "unknown",
      actorRole: params.actor.role || "unknown",
      action: params.action,
      targetType: params.targetType,
      targetId: params.targetId || null,
      targetLabel: params.targetLabel || null,
      details: params.details,
      metadata: params.metadata || {},
    });
  } catch (err) {
    console.error("Failed to write audit log:", err);
  }
}

export function getFirstAllowedRoute(
  role: string,
  permissions: string[]
): string {
  const has = (p: string) =>
    normalizeRoleKey(role) === "ceo" || permissions.includes(p);

  if (has("overview:view")) return "/";
  if (has("articles:view")) return "/pages/articles";
  if (has("forms:view")) return "/pages/forms";
  if (has("workshops:view")) return "/pages/workshops";
  if (has("finance:view")) return "/pages/finance";
  if (has("users:view")) return "/pages/access";
  if (has("roles:manage")) return "/pages/roles";
  if (has("audit:view")) return "/pages/audit-logs";
  if (has("newsletters:view")) return "/pages/newsletters";
  if (has("interactions:view")) return "/interactions";
  return "/unauthorized";
}
