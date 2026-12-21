import { NextResponse } from "next/server";
import { getCurrentUserAccess } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const access = await getCurrentUserAccess(request);
    if (!access) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    return NextResponse.json(
      {
        user: {
          _id: access.userId,
          username: access.username,
          email: access.email,
          name: access.name,
          role: access.role,
          roleLabel: access.roleLabel,
          permissions: access.permissions,
          extraPermissions: access.extraPermissions,
          deniedPermissions: access.deniedPermissions,
          hasAnyDashboardAccess: access.hasAnyDashboardAccess,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Auth me error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
