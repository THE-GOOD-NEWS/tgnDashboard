"use client";

import React, { useCallback, useEffect, useState } from "react";
import DefaultLayout from "@/components/Layouts/DefaultLayout";
import { History, Loader2, AlertTriangle, RefreshCw } from "lucide-react";

interface AuditLogItem {
  id: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetLabel: string | null;
  details: string;
  createdAt: string;
}

function formatDateTime(iso: string) {
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/audit-logs", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || "Failed to load audit logs");
      }
      setLogs(json.logs || []);
    } catch (err: any) {
      setError(err?.message || "Failed to load audit logs");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  return (
    <DefaultLayout>
      <div className="p-4 md:p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-black flex items-center gap-2">
              <History className="w-6 h-6 text-primary" />
              <span>Authority &amp; Access Audit Logs</span>
            </h1>
            <p className="text-sm text-gray-600 mt-1">
              Full history of role changes, permission matrix toggles, and
              per-user access overrides.
            </p>
          </div>

          <button
            type="button"
            onClick={loadLogs}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 px-3.5 py-2 text-xs font-semibold text-gray-700 self-start"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>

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
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-gray-50 border-b border-gray-200 text-gray-600 uppercase text-[11px]">
                  <tr>
                    <th className="px-4 py-3 font-bold">Time</th>
                    <th className="px-4 py-3 font-bold">Action</th>
                    <th className="px-4 py-3 font-bold">Actor</th>
                    <th className="px-4 py-3 font-bold">Target</th>
                    <th className="px-4 py-3 font-bold">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {logs.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-10 text-center text-gray-500"
                      >
                        No permission or role changes recorded yet.
                      </td>
                    </tr>
                  ) : (
                    logs.map((log) => (
                      <tr key={log.id} className="hover:bg-gray-50">
                        <td className="px-4 py-2.5 whitespace-nowrap text-gray-500">
                          {formatDateTime(log.createdAt)}
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <span
                            className={`inline-block px-2 py-0.5 rounded font-mono text-[10px] font-bold ${
                              log.action === "ROLE_CREATED"
                                ? "bg-green-100 text-green-800"
                                : log.action === "ROLE_DELETED"
                                ? "bg-red-100 text-red-800"
                                : log.action === "ROLE_UPDATED"
                                ? "bg-purple-100 text-purple-800"
                                : log.action === "USER_ROLE_CHANGED"
                                ? "bg-blue-100 text-blue-800"
                                : "bg-amber-100 text-amber-900"
                            }`}
                          >
                            {log.action}
                          </span>
                        </td>
                        <td className="px-4 py-2.5">
                          <p className="font-semibold text-gray-900">
                            {log.actorEmail}
                          </p>
                          <p className="text-[10px] uppercase text-gray-500">
                            {log.actorRole}
                          </p>
                        </td>
                        <td className="px-4 py-2.5 font-medium text-gray-900">
                          {log.targetLabel || "—"}
                        </td>
                        <td className="px-4 py-2.5 text-gray-600">
                          {log.details}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </DefaultLayout>
  );
}
