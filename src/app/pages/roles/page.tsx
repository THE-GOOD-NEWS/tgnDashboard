"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import DefaultLayout from "@/components/Layouts/DefaultLayout";
import {
  KeyRound,
  Plus,
  Trash2,
  Lock,
  Loader2,
  Check,
  AlertTriangle,
  RefreshCw,
} from "lucide-react";

interface PermissionDef {
  key: string;
  label: string;
  group: string;
  description: string;
}

interface RoleItem {
  id: string;
  key: string;
  label: string;
  description: string;
  permissions: string[];
  isSystem: boolean;
  isLocked: boolean;
  userCount: number;
}

export default function RolesPermissionsPage() {
  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [catalog, setCatalog] = useState<PermissionDef[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [newKey, setNewKey] = useState("");
  const [newLabel, setNewLabel] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [creating, setCreating] = useState(false);

  const loadRoles = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/roles", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Failed to load roles");
      }
      setRoles(data.roles || []);
      setCatalog(data.permissionCatalog || []);
    } catch (err: any) {
      setError(err?.message || "Failed to load roles");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRoles();
  }, [loadRoles]);

  const groupedCatalog = useMemo(() => {
    const map = new Map<string, PermissionDef[]>();
    for (const def of catalog) {
      const arr = map.get(def.group) || [];
      arr.push(def);
      map.set(def.group, arr);
    }
    return Array.from(map.entries());
  }, [catalog]);

  const handleTogglePermission = async (role: RoleItem, permKey: string) => {
    if (role.isLocked || role.key === "ceo") return;
    setFeedback(null);
    const hasIt = role.permissions.includes(permKey);
    const nextPermissions = hasIt
      ? role.permissions.filter((p) => p !== permKey)
      : [...role.permissions, permKey];

    setRoles((prev) =>
      prev.map((r) =>
        r.key === role.key ? { ...r, permissions: nextPermissions } : r
      )
    );
    setSavingKey(`${role.key}:${permKey}`);

    try {
      const res = await fetch("/api/admin/roles", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: role.key, permissions: nextPermissions }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || "Failed to update permission");
      }
      window.dispatchEvent(new Event("tgn-access-updated"));
      setFeedback({
        type: "success",
        text: `Updated '${role.label}' — ${hasIt ? "removed" : "granted"} ${permKey} (logged to Audit Logs).`,
      });
    } catch (err: any) {
      setRoles((prev) =>
        prev.map((r) =>
          r.key === role.key ? { ...r, permissions: role.permissions } : r
        )
      );
      setFeedback({
        type: "error",
        text: err?.message || "Could not save change",
      });
    } finally {
      setSavingKey(null);
    }
  };

  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/roles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          key: newKey,
          label: newLabel,
          description: newDesc,
          permissions: [],
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || "Failed to create role");
      }
      setShowCreate(false);
      setNewKey("");
      setNewLabel("");
      setNewDesc("");
      setFeedback({
        type: "success",
        text: `Created custom role '${json.role.label}'. Toggle its permissions below.`,
      });
      await loadRoles();
    } catch (err: any) {
      setFeedback({
        type: "error",
        text: err?.message || "Failed to create role",
      });
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteRole = async (role: RoleItem) => {
    if (role.isSystem || role.isLocked) return;
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/admin/roles?key=${encodeURIComponent(role.key)}`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || "Failed to delete role");
      }
      setFeedback({
        type: "success",
        text: `Deleted custom role '${role.label}'.`,
      });
      await loadRoles();
    } catch (err: any) {
      setFeedback({
        type: "error",
        text: err?.message || "Failed to delete role",
      });
    }
  };

  return (
    <DefaultLayout>
      <div className="p-4 max-h-[100vh] md:p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-black dark:text-white flex items-center gap-2">
              <KeyRound className="w-6 h-6 text-primary" />
              <span>Roles &amp; Permissions Matrix</span>
            </h1>
            <p className="text-sm text-gray-600 mt-1">
              Toggle tab and action permissions for any role live. Changes apply
              immediately and are recorded in Audit Logs.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start">
            <button
              type="button"
              onClick={loadRoles}
              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 px-3.5 py-2 text-xs font-semibold text-gray-700"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary text-white hover:bg-primary/90 px-4 py-2 text-xs font-semibold"
            >
              <Plus className="w-4 h-4" />
              New Custom Role
            </button>
          </div>
        </div>

        {feedback && (
          <div
            className={`rounded-lg px-4 py-3 text-xs font-semibold ${feedback.type === "success"
              ? "bg-green-50 text-green-800 border border-green-200"
              : "bg-red-50 text-red-800 border border-red-200"
              }`}
          >
            {feedback.text}
          </div>
        )}

        {loading ? (
          <div className="rounded-xl border bg-white p-12 flex items-center justify-center">
            <Loader2 className="w-7 h-7 animate-spin text-primary" />
          </div>
        ) : error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-red-800 space-y-2">
            <p className="font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4" />
              Access Restricted
            </p>
            <p className="text-sm">{error}</p>
          </div>
        ) : (
          <div className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
            <div className="overflow-auto max-h-[calc(100vh-120px)]">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="sticky top-0 z-20 bg-gray-50 shadow-[inset_0_-1px_0_0_#e5e7eb]">
                  <tr className="bg-gray-50">
                    <th className="sticky top-0 z-20 bg-gray-50 px-4 py-3.5 font-bold text-gray-900 min-w-[240px] shadow-[inset_0_-1px_0_0_#e5e7eb]">
                      Permission / Tab Action
                    </th>
                    {roles.map((role) => (
                      <th
                        key={role.key}
                        className="sticky top-0 z-20 bg-gray-50 px-4 py-3.5 text-center min-w-[125px] border-l border-gray-200 shadow-[inset_0_-1px_0_0_#e5e7eb]"
                      >
                        <div className="flex flex-col items-center gap-1">
                          <span className="font-bold text-gray-900 flex items-center gap-1">
                            {role.isLocked && (
                              <Lock className="w-3 h-3 text-amber-600" />
                            )}
                            {role.label}
                          </span>
                          <span className="text-[10px] font-medium text-gray-500">
                            {role.userCount} user(s)
                          </span>
                          {!role.isSystem && !role.isLocked && (
                            <button
                              type="button"
                              onClick={() => handleDeleteRole(role)}
                              className="text-[10px] text-red-600 hover:underline inline-flex items-center gap-0.5 mt-0.5"
                            >
                              <Trash2 className="w-2.5 h-2.5" />
                              Delete
                            </button>
                          )}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {groupedCatalog.map(([groupName, perms]) => (
                    <React.Fragment key={groupName}>
                      <tr className="bg-gray-100/70">
                        <td
                          colSpan={roles.length + 1}
                          className="px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-gray-600"
                        >
                          {groupName}
                        </td>
                      </tr>
                      {perms.map((perm) => (
                        <tr key={perm.key} className="hover:bg-gray-50">
                          <td className="px-4 py-3">
                            <p className="font-semibold text-gray-900">
                              {perm.label}
                            </p>
                            <p className="text-[11px] text-gray-500">
                              {perm.description}
                            </p>
                            <code className="text-[10px] text-purple-700">
                              {perm.key}
                            </code>
                          </td>
                          {roles.map((role) => {
                            const checked =
                              role.isLocked ||
                              role.permissions.includes(perm.key);
                            const isSaving =
                              savingKey === `${role.key}:${perm.key}`;
                            return (
                              <td
                                key={`${role.key}-${perm.key}`}
                                className="px-4 py-3 text-center border-l border-gray-200"
                              >
                                <button
                                  type="button"
                                  disabled={role.isLocked || isSaving}
                                  onClick={() =>
                                    handleTogglePermission(role, perm.key)
                                  }
                                  aria-label={`Toggle ${perm.label} for ${role.label}`}
                                  className={`inline-flex items-center justify-center w-7 h-7 rounded-md border transition ${checked
                                    ? role.isLocked
                                      ? "bg-gray-200 border-gray-300 text-gray-500 cursor-not-allowed"
                                      : "bg-primary border-primary text-white hover:bg-primary/90"
                                    : "bg-white border-gray-300 text-transparent hover:border-gray-500"
                                    }`}
                                >
                                  {isSaving ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin text-current" />
                                  ) : (
                                    <Check className="w-4 h-4" />
                                  )}
                                </button>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {showCreate && (
          <div className="fixed inset-0 z-99999 bg-black/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-xl border border-gray-200 shadow-2xl max-w-md w-full p-6 space-y-4">
              <div className="flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-primary" />
                <h2 className="text-lg font-bold text-gray-900">
                  Create Custom Role
                </h2>
              </div>

              <form onSubmit={handleCreateRole} className="space-y-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-gray-700">
                    Role Label
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Finance Manager"
                    value={newLabel}
                    onChange={(e) => {
                      setNewLabel(e.target.value);
                      if (!newKey) {
                        setNewKey(
                          e.target.value
                            .toLowerCase()
                            .replace(/[^a-z0-9]+/g, "_")
                            .replace(/^_+|_+$/g, "")
                        );
                      }
                    }}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-gray-700">
                    Role Key (slug)
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. finance_manager"
                    value={newKey}
                    onChange={(e) => setNewKey(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-mono text-gray-900"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-gray-700">
                    Description
                  </label>
                  <textarea
                    rows={2}
                    placeholder="What is this role responsible for?"
                    value={newDesc}
                    onChange={(e) => setNewDesc(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 resize-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowCreate(false)}
                    className="rounded-lg border border-gray-300 px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={creating}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-primary text-white px-4 py-2 text-xs font-semibold hover:bg-primary/90 disabled:opacity-50"
                  >
                    {creating && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    )}
                    Create Role
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </DefaultLayout>
  );
}
