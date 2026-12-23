"use client";

import React, { useCallback, useEffect, useState } from "react";
import DefaultLayout from "@/components/Layouts/DefaultLayout";
import {
  Bell,
  Send,
  Users,
  Smartphone,
  AlertTriangle,
  RefreshCw,
  Trash2,
  Loader2,
  CheckCircle2,
  Globe,
} from "lucide-react";

interface NotificationStats {
  activeDevices: number;
  totalSubscribers: number;
  registeredUsers: number;
  guests: number;
  unresponsiveCount: number;
}

interface SubscribedDevice {
  id: string;
  visitorId: string | null;
  role: string;
  language: string;
  device: {
    browser: string;
    os: string;
    deviceType: string;
    label: string;
  };
  linkedAccount: {
    id: string;
    name: string;
    email: string;
    role: string;
  } | null;
  healthStatus: "Verified on Device" | "Subscribed" | "Unresponsive";
  lastPushSentAt: string | null;
  unacknowledgedPushCount: number;
  createdAt: string;
}

interface BroadcastRow {
  id: string;
  title: string;
  body: string;
  url: string;
  audience: string;
  status: string;
  deliveredCount: number;
  expiredRemovedCount: number;
  failedCount: number;
  createdAt: string;
}

export default function NotificationsPage() {
  const [configured, setConfigured] = useState(true);
  const [stats, setStats] = useState<NotificationStats>({
    activeDevices: 0,
    totalSubscribers: 0,
    registeredUsers: 0,
    guests: 0,
    unresponsiveCount: 0,
  });
  const [devices, setDevices] = useState<SubscribedDevice[]>([]);
  const [broadcasts, setBroadcasts] = useState<BroadcastRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<"history" | "devices">("history");

  // Broadcast form
  const [audience, setAudience] = useState("all");
  const [targetEmail, setTargetEmail] = useState("");
  const [titleEn, setTitleEn] = useState("");
  const [bodyEn, setBodyEn] = useState("");
  const [titleAr, setTitleAr] = useState("");
  const [bodyAr, setBodyAr] = useState("");
  const [url, setUrl] = useState("/en/app");
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed to load notifications");
      setConfigured(Boolean(data.configured));
      setStats(data.stats);
      setDevices(data.devices || []);
      setBroadcasts(data.broadcasts || []);
    } catch (err: any) {
      setFeedback({ type: "error", text: err?.message || "Load error" });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!titleEn.trim() && !titleAr.trim()) {
      setFeedback({ type: "error", text: "Enter at least an English or Arabic title." });
      return;
    }
    if (!bodyEn.trim() && !bodyAr.trim()) {
      setFeedback({ type: "error", text: "Enter at least an English or Arabic message body." });
      return;
    }

    setSending(true);
    try {
      const res = await fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          audience,
          targetEmail,
          titleEn,
          bodyEn,
          titleAr,
          bodyAr,
          url,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed to send");

      setFeedback({
        type: "success",
        text: `Sent! Delivered: ${data.deliveredCount} · Expired removed: ${data.expiredRemovedCount} · Failed: ${data.failedCount}`,
      });
      setTitleEn("");
      setBodyEn("");
      setTitleAr("");
      setBodyAr("");
      await loadData(true);
    } catch (err: any) {
      setFeedback({ type: "error", text: err?.message || "Failed to send notification" });
    } finally {
      setSending(false);
    }
  };

  const handleDeleteDevice = async (id: string) => {
    try {
      const res = await fetch(`/api/notifications?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Failed to remove device");
      await loadData(true);
    } catch (err: any) {
      setFeedback({ type: "error", text: err?.message || "Failed to remove device" });
    }
  };

  const handlePrune = async () => {
    try {
      const res = await fetch("/api/notifications?pruneUnresponsive=true", {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Prune failed");
      setFeedback({
        type: "success",
        text: `Pruned ${data.removedCount} unresponsive device(s).`,
      });
      await loadData(true);
    } catch (err: any) {
      setFeedback({ type: "error", text: err?.message || "Failed to prune" });
    }
  };

  return (
    <DefaultLayout>
      <div className="p-4 md:p-6 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-black flex items-center gap-2">
              <Bell className="w-6 h-6 text-primary" />
              <span>Push Notifications</span>
            </h1>
            <p className="text-sm text-gray-600 mt-1">
              Send instant Web Push alerts to PWA &amp; browser subscribers and manage active devices.
            </p>
          </div>
          <button
            type="button"
            disabled={refreshing}
            onClick={() => loadData(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3.5 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>

        {!configured && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              VAPID keys are not configured in <code>tgnDashboard/.env.local</code>. Add{" "}
              <code>NEXT_PUBLIC_VAPID_PUBLIC_KEY</code>, <code>VAPID_PRIVATE_KEY</code>, and{" "}
              <code>VAPID_SUBJECT</code>.
            </span>
          </div>
        )}

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-semibold text-gray-500 uppercase">
              <span>Active Devices</span>
              <Smartphone className="w-4 h-4 text-primary" />
            </div>
            <p className="text-2xl font-bold mt-2 text-black">{stats.activeDevices}</p>
          </div>
          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-semibold text-gray-500 uppercase">
              <span>Registered Users</span>
              <Users className="w-4 h-4 text-emerald-600" />
            </div>
            <p className="text-2xl font-bold mt-2 text-emerald-700">{stats.registeredUsers}</p>
          </div>
          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-semibold text-gray-500 uppercase">
              <span>Guests</span>
              <Globe className="w-4 h-4 text-blue-600" />
            </div>
            <p className="text-2xl font-bold mt-2 text-blue-700">{stats.guests}</p>
          </div>
          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-semibold text-gray-500 uppercase">
              <span>Unresponsive</span>
              <AlertTriangle className="w-4 h-4 text-amber-600" />
            </div>
            <p className="text-2xl font-bold mt-2 text-amber-700">{stats.unresponsiveCount}</p>
          </div>
        </div>

        {/* Compose Broadcast */}
        <form
          onSubmit={handleSend}
          className="rounded-xl border bg-white p-6 shadow-sm space-y-4"
        >
          <h2 className="text-lg font-bold text-black flex items-center gap-2">
            <Send className="w-5 h-5 text-primary" />
            <span>Send Push Broadcast</span>
          </h2>

          {feedback && (
            <div
              className={`rounded-lg px-4 py-3 text-xs font-medium flex items-center gap-2 ${
                feedback.type === "success"
                  ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                  : "bg-red-50 text-red-700 border border-red-200"
              }`}
            >
              {feedback.type === "success" ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">Audience</label>
              <select
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              >
                <option value="all">All Subscribers</option>
                <option value="registered">Registered Users Only</option>
                <option value="guests">Guests Only</option>
                <option value="email">Specific User Email</option>
              </select>
            </div>
            {audience === "email" && (
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Target Email</label>
                <input
                  type="email"
                  required
                  value={targetEmail}
                  onChange={(e) => setTargetEmail(e.target.value)}
                  placeholder="user@example.com"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">Target URL (relative)</label>
              <input
                type="text"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="/en/app"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-3 rounded-lg border border-gray-200 p-4">
              <p className="text-xs font-bold uppercase text-gray-500">English</p>
              <input
                type="text"
                value={titleEn}
                onChange={(e) => setTitleEn(e.target.value)}
                placeholder="New Good News +10 Mounir!"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
              <textarea
                rows={2}
                value={bodyEn}
                onChange={(e) => setBodyEn(e.target.value)}
                placeholder="Read today's uplifting story and claim your coins."
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="space-y-3 rounded-lg border border-gray-200 p-4" dir="rtl">
              <p className="text-xs font-bold uppercase text-gray-500">العربية</p>
              <input
                type="text"
                value={titleAr}
                onChange={(e) => setTitleAr(e.target.value)}
                placeholder="خبر حلو جديد +١٠ منير!"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
              <textarea
                rows={2}
                value={bodyAr}
                onChange={(e) => setBodyAr(e.target.value)}
                placeholder="اقرأ قصة اليوم الإيجابية واحصل على عملاتك."
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={sending || !configured}
            className="inline-flex items-center gap-2 rounded-lg bg-primary text-white px-5 py-2.5 text-sm font-bold hover:bg-primary/90 disabled:opacity-50"
          >
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>{sending ? "Sending..." : "Send Broadcast"}</span>
          </button>
        </form>

        {/* Tabs */}
        <div className="rounded-xl border bg-white shadow-sm overflow-hidden">
          <div className="flex items-center justify-between border-b bg-gray-50 px-4 pt-2">
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => setActiveTab("history")}
                className={`px-4 py-2.5 text-xs font-bold border-b-2 transition ${
                  activeTab === "history"
                    ? "border-primary text-primary bg-white rounded-t-lg"
                    : "border-transparent text-gray-600"
                }`}
              >
                Broadcast History ({broadcasts.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("devices")}
                className={`px-4 py-2.5 text-xs font-bold border-b-2 transition ${
                  activeTab === "devices"
                    ? "border-primary text-primary bg-white rounded-t-lg"
                    : "border-transparent text-gray-600"
                }`}
              >
                Subscribed Devices ({devices.length})
              </button>
            </div>
            {activeTab === "devices" && stats.unresponsiveCount > 0 && (
              <button
                type="button"
                onClick={handlePrune}
                className="mb-1.5 rounded-lg bg-amber-100 text-amber-800 px-3 py-1 text-xs font-bold hover:bg-amber-200"
              >
                Prune {stats.unresponsiveCount} Unresponsive
              </button>
            )}
          </div>

          {loading ? (
            <div className="p-10 flex justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
            </div>
          ) : activeTab === "history" ? (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-gray-50 text-gray-600 uppercase text-[11px] border-b">
                  <tr>
                    <th className="px-4 py-3">Title</th>
                    <th className="px-4 py-3">Audience</th>
                    <th className="px-4 py-3 text-center">Delivered</th>
                    <th className="px-4 py-3 text-center">Expired</th>
                    <th className="px-4 py-3 text-center">Failed</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {broadcasts.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-gray-500">
                        No broadcasts sent yet.
                      </td>
                    </tr>
                  ) : (
                    broadcasts.map((b) => (
                      <tr key={b.id} className="hover:bg-gray-50">
                        <td className="px-4 py-3 font-semibold max-w-[260px]">
                          <p className="truncate text-black">{b.title}</p>
                          <p className="text-[11px] text-gray-500 truncate">{b.body}</p>
                        </td>
                        <td className="px-4 py-3">{b.audience}</td>
                        <td className="px-4 py-3 text-center font-bold text-emerald-700">{b.deliveredCount}</td>
                        <td className="px-4 py-3 text-center text-amber-700">{b.expiredRemovedCount}</td>
                        <td className="px-4 py-3 text-center text-red-600">{b.failedCount}</td>
                        <td className="px-4 py-3 uppercase font-bold text-[10px]">{b.status}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-gray-500">
                          {new Date(b.createdAt).toLocaleString()}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-gray-50 text-gray-600 uppercase text-[11px] border-b">
                  <tr>
                    <th className="px-4 py-3">Device</th>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Lang</th>
                    <th className="px-4 py-3">Health</th>
                    <th className="px-4 py-3">Subscribed</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {devices.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                        No subscribed devices yet.
                      </td>
                    </tr>
                  ) : (
                    devices.map((d) => (
                      <tr key={d.id} className="hover:bg-gray-50">
                        <td className="px-4 py-3 font-medium text-black">
                          <p>{d.device.label}</p>
                          <p className="text-[10px] text-gray-500">{d.device.os}</p>
                        </td>
                        <td className="px-4 py-3">
                          {d.linkedAccount ? (
                            <div>
                              <p className="font-semibold">{d.linkedAccount.name}</p>
                              <p className="text-[10px] text-gray-500">{d.linkedAccount.email}</p>
                            </div>
                          ) : (
                            <span className="text-gray-400">Guest</span>
                          )}
                        </td>
                        <td className="px-4 py-3 uppercase font-bold">{d.language}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              d.healthStatus === "Unresponsive"
                                ? "bg-amber-100 text-amber-800"
                                : d.healthStatus === "Verified on Device"
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-blue-100 text-blue-800"
                            }`}
                          >
                            {d.healthStatus}
                          </span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-gray-500">
                          {new Date(d.createdAt).toLocaleDateString()}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteDevice(d.id)}
                            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-red-600 hover:bg-red-50"
                            title="Remove device"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </DefaultLayout>
  );
}
