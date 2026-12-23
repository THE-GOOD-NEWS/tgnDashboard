import { NextResponse } from "next/server";
import UserModel from "@/app/models/userModel";
import RoleModel from "@/app/models/roleModel";
import { ConnectDB } from "@/config/db";
import { generateToken } from "@/utils/auth";
import {
  computeEffectivePermissions,
  ensureDefaultRoles,
  getFirstAllowedRoute,
  normalizeRoleKey,
  sanitizePermissions,
} from "@/lib/permissions";

export async function POST(request: Request) {
  try {
    await ConnectDB();
    await ensureDefaultRoles();

    const { username, password } = await request.json();
    const identifier = typeof username === "string" ? username.trim() : "";

    if (!identifier || !password) {
      return NextResponse.json(
        { error: "Username/email and password are required" },
        { status: 400 }
      );
    }

    // Allow login by username OR email
    const user = await UserModel.findOne({
      $or: [
        { username: identifier },
        { email: identifier.toLowerCase() },
      ],
    });

    if (!user) {
      return NextResponse.json(
        { error: "Invalid username/email or password" },
        { status: 401 }
      );
    }

    const isValid = await user.comparePassword(password);
    if (!isValid) {
      return NextResponse.json(
        { error: "Invalid username/email or password" },
        { status: 401 }
      );
    }

    // Compute live effective permissions from DB
    const roleKey = normalizeRoleKey(user.role);
    const roleDoc = await RoleModel.findOne({ key: roleKey })
      .select("key label permissions")
      .lean<{ key: string; label: string; permissions: string[] }>();

    const permissions = computeEffectivePermissions(
      roleKey,
      roleDoc?.permissions || [],
      sanitizePermissions(user.extraPermissions),
      sanitizePermissions(user.deniedPermissions)
    );

    const hasDashboardAccess = roleKey === "ceo" || permissions.length > 0;
    if (!hasDashboardAccess) {
      return NextResponse.json(
        { error: "Your account does not have dashboard access" },
        { status: 403 }
      );
    }

    const token = generateToken({
      id: user._id.toString(),
      username: user.username,
      role: roleKey,
    });

    const redirectTo = getFirstAllowedRoute(roleKey, permissions);

    const response = NextResponse.json(
      {
        message: "Login successful",
        redirectTo,
        user: {
          id: user._id,
          username: user.username,
          email: user.email,
          role: roleKey,
          roleLabel: roleDoc?.label || roleKey.toUpperCase(),
          permissions,
        },
      },
      { status: 200 }
    );

    const { hostname } = new URL(request.url);
    const envDomain = process.env.NEXT_PUBLIC_DOMAIN;
    const cookieDomain =
      envDomain && (hostname === envDomain || hostname.endsWith(`.${envDomain}`))
        ? envDomain
        : undefined;

    response.cookies.set({
      name: "token",
      value: token,
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
      domain: cookieDomain,
    });

    return response;
  } catch (error) {
    console.error("Login error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
