"use client";

import React, { useCallback, useEffect, useState } from "react";
import DefaultLayout from "@/components/Layouts/DefaultLayout";
import {
  Users,
  Search,
  Loader2,
  AlertTriangle,
  SlidersHorizontal,
  X,
  Check,
  Shield,
} from "lucide-react";

interface PermissionDef {
  key: string;
  label: string;
  group: string;
}

interface RoleOption {
  key: string;
  label: string;
  permissions: string[];
  isLocked: boolean;
}

interface UserItem {
  id: string;
  name: string;
  email: string;
  role: string;
  extraPermissions: string[];
  deniedPermissions: string[];
  createdAt: string | null;
}

export default function TeamAccessPage() {
  const [users, setUsers] = useState<UserItem[]>([]);
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [catalog, setCatalog] = useState<PermissionDef[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [actorRole, setActorRole] = useState("");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [editingUser, setEditingUser] = useState<UserItem | null>(null);
  const [draftExtra, setDraftExtra] = useState<string[]>([]);
  const [draftDenied, setDraftDenied] = useState<string[]>([]);
  const [savingUser, setSavingUser] = useState(false);

  const loadUsers = useCallback(async (q = "") => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/users?scope=team${q ? `&q=${encodeURIComponent(q)}` : ""}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Failed to load users");
      }
      setUsers(data.users || []);
      setRoles(data.roles || []);
      setCatalog(data.permissionCatalog || []);
      setCanManage(Boolean(data.canManageUsers));
      setActorRole(data.actorRole || "");
    } catch (err: any) {
      setError(err?.message || "Failed to load users");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleRoleChange = async (user: UserItem, nextRole: string) => {
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id, role: nextRole }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || "Failed to update role");
      }
      setUsers((prev) =>
        prev.map((u) => (u.id === user.id ? { ...u, role: nextRole } : u))
      );
      window.dispatchEvent(new Event("tgn-access-updated"));
      setFeedback({
        type: "success",
        text: `Updated ${user.email} role to '${nextRole}' (logged to Audit Logs).`,
      });
    } catch (err: any) {
      setFeedback({
        type: "error",
        text: err?.message || "Failed to update role",
      });
    }
  };

  const openOverrides = (user: UserItem) => {
    setEditingUser(user);
    setDraftExtra([...user.extraPermissions]);
    setDraftDenied([...user.deniedPermissions]);
  };

  const toggleOverride = (permKey: string, mode: "extra" | "deny") => {
    if (mode === "extra") {
      setDraftExtra((prev) =>
        prev.includes(permKey)
          ? prev.filter((p) => p !== permKey)
          : [...prev, permKey]
      );
      setDraftDenied((prev) => prev.filter((p) => p !== permKey));
    } else {
      setDraftDenied((prev) =>
        prev.includes(permKey)
          ? prev.filter((p) => p !== permKey)
          : [...prev, permKey]
      );
      setDraftExtra((prev) => prev.filter((p) => p !== permKey));
    }
  };

  const saveOverrides = async () => {
    if (!editingUser) return;
    setSavingUser(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: editingUser.id,
          extraPermissions: draftExtra,
          deniedPermissions: draftDenied,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || "Failed to save overrides");
      }
      setUsers((prev) =>
        prev.map((u) =>
          u.id === editingUser.id
            ? {
                ...u,
                extraPermissions: draftExtra,
                deniedPermissions: draftDenied,
              }
            : u
        )
      );
      window.dispatchEvent(new Event("tgn-access-updated"));
      setFeedback({
        type: "success",
        text: `Saved per-user permission overrides for ${editingUser.email}.`,
      });
      setEditingUser(null);
    } catch (err: any) {
      setFeedback({
        type: "error",
        text: err?.message || "Failed to save overrides",
      });
    } finally {
      setSavingUser(false);
    }
  };

  return (
    <DefaultLayout>
      <div className="p-4 md:p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-black flex items-center gap-2">
              <Users className="w-6 h-6 text-primary" />
              <span>Team &amp; Access Control</span>
            </h1>
            <p className="text-sm text-gray-600 mt-1">
              Team members only (customers are hidden). Assign roles and
              grant/deny extra tab access per person. To promote a customer to
              the team, edit their role in the <strong>Users</strong> page.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadUsers(query);
            }}
            className="flex items-center gap-2"
          >
            <div className="relative">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search name or email..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="rounded-lg border border-gray-300 bg-white pl-9 pr-3 py-2 text-xs w-56 text-gray-900"
              />
            </div>
            <button
              type="submit"
              className="rounded-lg bg-primary text-white px-3.5 py-2 text-xs font-semibold"
            >
              Search
            </button>
          </form>
        </div>

        {feedback && (
          <div
            className={`rounded-lg px-4 py-3 text-xs font-semibold ${
              feedback.type === "success"
                ? "bg-green-50 text-green-800 border border-green-200"
                : "bg-red-50 text-red-800 border border-red-200"
            }`}
          >
            {feedback.text}
          </div>
        )}

        {loading && users.length === 0 ? (
          <div className="rounded-xl border bg-white p-12 flex items-center justify-center">
            <Loader2 className="w-7 h-7 animate-spin text-primary" />
          </div>
        ) : error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-red-800 space-y-2">
            <p className="font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4" />
              Error loading users
            </p>
            <p className="text-sm">{error}</p>
          </div>
        ) : (
          <div className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-gray-50 border-b border-gray-200 text-gray-600 uppercase text-[11px]">
                  <tr>
                    <th className="px-4 py-3 font-bold">User</th>
                    <th className="px-4 py-3 font-bold">Role</th>
                    <th className="px-4 py-3 font-bold">Per-User Overrides</th>
                    <th className="px-4 py-3 font-bold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {users.map((u) => {
                    const isProtectedCeo =
                      u.role === "ceo" && actorRole !== "ceo";
                    return (
                      <tr key={u.id} className="hover:bg-gray-50">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-gray-900">
                            {u.name}
                          </p>
                          <p className="text-[11px] text-gray-500">{u.email}</p>
                        </td>
                        <td className="px-4 py-3">
                          {canManage && !isProtectedCeo ? (
                            <select
                              value={u.role}
                              onChange={(e) =>
                                handleRoleChange(u, e.target.value)
                              }
                              className="rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-gray-900"
                            >
                              {roles.map((r) => (
                                <option
                                  key={r.key}
                                  value={r.key}
                                  disabled={
                                    r.key === "ceo" && actorRole !== "ceo"
                                  }
                                >
                                  {r.label}
                                </option>
                              ))}
                              <option value="customer">
                                Customer (No Dashboard)
                              </option>
                            </select>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-gray-100 border border-gray-200 font-bold uppercase text-[10px] text-gray-800">
                              <Shield className="w-3 h-3" />
                              {u.role}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1">
                            {u.extraPermissions.length === 0 &&
                            u.deniedPermissions.length === 0 ? (
                              <span className="text-gray-500">
                                Inherits role defaults
                              </span>
                            ) : (
                              <>
                                {u.extraPermissions.map((p) => (
                                  <span
                                    key={`+${p}`}
                                    className="px-2 py-0.5 rounded bg-green-100 text-green-800 font-mono text-[10px]"
                                  >
                                    +{p}
                                  </span>
                                ))}
                                {u.deniedPermissions.map((p) => (
                                  <span
                                    key={`-${p}`}
                                    className="px-2 py-0.5 rounded bg-red-100 text-red-800 font-mono text-[10px]"
                                  >
                                    -{p}
                                  </span>
                                ))}
                              </>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {canManage && u.role !== "ceo" && (
                            <button
                              type="button"
                              onClick={() => openOverrides(u)}
                              className="inline-flex items-center gap-1 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 px-2.5 py-1.5 text-[11px] font-semibold text-gray-800"
                            >
                              <SlidersHorizontal className="w-3 h-3" />
                              Overrides
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {editingUser && (
          <div className="fixed inset-0 z-99999 bg-black/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-xl border border-gray-200 shadow-2xl max-w-xl w-full max-h-[85vh] flex flex-col overflow-hidden">
              <div className="p-5 border-b border-gray-200 flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold text-gray-900">
                    Per-User Overrides
                  </h2>
                  <p className="text-xs text-gray-500">
                    {editingUser.name} ({editingUser.email}) — role:{" "}
                    <strong>{editingUser.role}</strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="p-1.5 rounded-full hover:bg-gray-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 overflow-y-auto space-y-2">
                {catalog.map((perm) => {
                  const isExtra = draftExtra.includes(perm.key);
                  const isDenied = draftDenied.includes(perm.key);
                  const roleHasIt =
                    roles
                      .find((r) => r.key === editingUser.role)
                      ?.permissions.includes(perm.key) || false;

                  return (
                    <div
                      key={perm.key}
                      className="flex items-center justify-between gap-3 rounded-lg border border-gray-200 p-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-gray-900">
                          {perm.label}{" "}
                          <span className="text-[10px] font-normal text-gray-500">
                            ({perm.group})
                          </span>
                        </p>
                        <p className="text-[11px] text-gray-500">
                          Role default:{" "}
                          <strong>
                            {roleHasIt ? "Allowed" : "Not allowed"}
                          </strong>
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleOverride(perm.key, "extra")}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border font-semibold text-[11px] transition ${
                            isExtra
                              ? "bg-green-600 text-white border-green-600"
                              : "bg-white text-green-700 border-green-300 hover:bg-green-50"
                          }`}
                        >
                          <Check className="w-3 h-3" />
                          Grant
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleOverride(perm.key, "deny")}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border font-semibold text-[11px] transition ${
                            isDenied
                              ? "bg-red-600 text-white border-red-600"
                              : "bg-white text-red-700 border-red-300 hover:bg-red-50"
                          }`}
                        >
                          <X className="w-3 h-3" />
                          Deny
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="p-4 border-t border-gray-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingUser}
                  onClick={saveOverrides}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-primary text-white px-4 py-2 text-xs font-semibold hover:bg-primary/90 disabled:opacity-50"
                >
                  {savingUser && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  )}
                  Save Overrides
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </DefaultLayout>
  );
}
