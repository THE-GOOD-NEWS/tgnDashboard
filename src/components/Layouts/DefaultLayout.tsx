"use client";
import React, { useState, useEffect, useMemo } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import axios from "axios";
import { Lock, Loader2 } from "lucide-react";
import Sidebar from "@/components/Sidebar";
import Header from "@/components/Header";

const ROUTE_PERMISSION_MAP: { prefix: string; permission: string; exact?: boolean }[] = [
  { prefix: "/", permission: "overview:view", exact: true },
  { prefix: "/pages/articles", permission: "articles:view" },
  { prefix: "/pages/article-categories", permission: "article_categories:manage" },
  { prefix: "/pages/forms", permission: "forms:view" },
  { prefix: "/pages/workshops", permission: "workshops:view" },
  { prefix: "/pages/finance", permission: "finance:view" },
  { prefix: "/pages/users", permission: "users:view" },
  { prefix: "/pages/access", permission: "users:view" },
  { prefix: "/pages/newsletters", permission: "newsletters:view" },
  { prefix: "/interactions", permission: "interactions:view" },
  { prefix: "/pages/roles", permission: "roles:manage" },
  { prefix: "/pages/audit-logs", permission: "audit:view" },
];

function getRequiredPermission(pathname: string | null): string | null {
  if (!pathname) return null;
  for (const rule of ROUTE_PERMISSION_MAP) {
    if (rule.exact) {
      if (pathname === rule.prefix) return rule.permission;
    } else if (
      pathname === rule.prefix ||
      pathname.startsWith(`${rule.prefix}/`)
    ) {
      return rule.permission;
    }
  }
  return null;
}

export default function DefaultLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [userRole, setUserRole] = useState<string | null>(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("userRole");
    }
    return null;
  });
  const [permissions, setPermissions] = useState<string[] | null>(() => {
    if (typeof window !== "undefined") {
      try {
        const cached = localStorage.getItem("userPermissions");
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {
        // ignore invalid cache
      }
    }
    return null;
  });
  const [accessLoaded, setAccessLoaded] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      return Boolean(localStorage.getItem("userPermissions"));
    }
    return false;
  });
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const fetchMe = () => {
      axios
        .get("/api/auth/me")
        .then((res) => {
          const user = res.data?.user;
          if (user?.role) {
            setUserRole(user.role);
            if (typeof window !== "undefined") {
              localStorage.setItem("userRole", user.role);
            }
          }
          if (Array.isArray(user?.permissions)) {
            setPermissions(user.permissions);
            if (typeof window !== "undefined") {
              localStorage.setItem(
                "userPermissions",
                JSON.stringify(user.permissions)
              );
            }
          } else {
            setPermissions([]);
            if (typeof window !== "undefined") {
              localStorage.setItem("userPermissions", "[]");
            }
          }
        })
        .catch((err) => {
          console.error("Error fetching user profile in DefaultLayout:", err);
          setPermissions([]);
        })
        .finally(() => {
          setAccessLoaded(true);
        });
    };

    fetchMe();
    window.addEventListener("tgn-access-updated", fetchMe);
    return () => window.removeEventListener("tgn-access-updated", fetchMe);
  }, [pathname, router]);

  const requiredPermission = useMemo(
    () => getRequiredPermission(pathname),
    [pathname]
  );

  const isAuthorized = useMemo(() => {
    if (!requiredPermission) return true;
    if ((userRole || "").toLowerCase() === "ceo") return true;
    if (!permissions) return false;
    return permissions.includes(requiredPermission);
  }, [requiredPermission, userRole, permissions]);

  return (
    <>
      {/* <!-- ===== Page Wrapper Start ===== --> */}
      <div className="flex">
        {/* <!-- ===== Sidebar Start ===== --> */}
        <Sidebar
          sidebarOpen={sidebarOpen}
          setSidebarOpen={setSidebarOpen}
          userRole={userRole}
          permissions={permissions}
        />
        {/* <!-- ===== Sidebar End ===== --> */}

        {/* <!-- ===== Content Area Start ===== --> */}
        <div className="relative flex flex-1 flex-col lg:ml-72.5">
          {/* <!-- ===== Header Start ===== --> */}
          <Header sidebarOpen={sidebarOpen} setSidebarOpen={setSidebarOpen} />
          {/* <!-- ===== Header End ===== --> */}

          {/* <!-- ===== Main Content Start ===== --> */}
          <main className="bg-creamey min-h-[calc(100vh-80px)]">
            <div className="mx-auto bg-creamey max-w-screen-2xl">
              {!accessLoaded ? (
                <div className="flex min-h-[60vh] items-center justify-center">
                  <div className="flex flex-col items-center gap-3 text-gray-600">
                    <Loader2 className="h-7 w-7 animate-spin text-primary" />
                    <span className="text-sm font-medium">
                      Checking permissions...
                    </span>
                  </div>
                </div>
              ) : !isAuthorized ? (
                <div className="flex min-h-[60vh] items-center justify-center p-6">
                  <div className="max-w-md w-full rounded-2xl border border-red-200 bg-white p-8 text-center shadow-sm space-y-4">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-100">
                      <Lock className="h-6 w-6 text-red-700" />
                    </div>
                    <h1 className="text-xl font-bold text-gray-900">
                      Access Denied
                    </h1>
                    <p className="text-sm text-gray-600">
                      Your role (<strong>{userRole || "user"}</strong>) does not
                      have permission to access this page.
                      {requiredPermission && (
                        <>
                          {" "}
                          Missing permission:{" "}
                          <code className="rounded bg-gray-100 px-1.5 py-0.5 text-xs text-red-700">
                            {requiredPermission}
                          </code>
                        </>
                      )}
                    </p>
                    <p className="text-xs text-gray-500">
                      Ask the admin to grant access from Roles &amp; Permissions
                      or Team &amp; Access.
                    </p>
                    <Link
                      href="/pages/articles"
                      onClick={(e) => {
                        e.preventDefault();
                        router.back();
                      }}
                      className="inline-flex items-center justify-center rounded-lg bg-primary px-5 py-2.5 text-xs font-semibold text-white hover:bg-primary/90 transition"
                    >
                      Go Back
                    </Link>
                  </div>
                </div>
              ) : (
                children
              )}
            </div>
          </main>
          {/* <!-- ===== Main Content End ===== --> */}
        </div>
        {/* <!-- ===== Content Area End ===== --> */}
      </div>
      {/* <!-- ===== Page Wrapper End ===== --> */}
    </>
  );
}
