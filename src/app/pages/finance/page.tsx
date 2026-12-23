"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import DefaultLayout from "@/components/Layouts/DefaultLayout";
import {
  DollarSign,
  Download,
  Loader2,
  AlertTriangle,
  RefreshCw,
  Clock,
  CheckCircle2,
  Users,
  TrendingUp,
} from "lucide-react";

interface WorkshopRow {
  id: string;
  title: string;
  status: string;
  startDate: string | null;
  price: number;
  slots: number;
  costType: "total" | "per_attendee_fixed" | "per_attendee_percentage";
  costAmount: number;
  costNotes: string;
  extraCostAmount: number;
  extraCostNotes: string;
  baseCost: number;
  calculatedCost: number;
  netProfit: number;
  marginPercent: number;
  approvedCount: number;
  pendingCount: number;
  rejectedCount: number;
  waitlistCount: number;
  checkedInCount: number;
  confirmedRevenue: number;
  pendingRevenue: number;
  fillRate: number;
}

interface PackageRow {
  id: string;
  title: string;
  price: number;
  maxWorkshops: number;
  approvedCount: number;
  pendingCount: number;
  rejectedCount: number;
  confirmedRevenue: number;
  pendingRevenue: number;
}

interface MonthlyPoint {
  month: string;
  workshopsRevenue: number;
  packagesRevenue: number;
  totalRevenue: number;
  approvedCount: number;
}

interface SourceRow {
  source: string;
  totalRequests: number;
  approvedCount: number;
  revenue: number;
}

interface FinanceReport {
  canExport: boolean;
  summary: {
    confirmedRevenue: number;
    pendingRevenue: number;
    totalCost: number;
    netProfit: number;
    marginPercent: number;
    workshopApprovedRevenue: number;
    packageApprovedRevenue: number;
    workshopPendingRevenue: number;
    packagePendingRevenue: number;
    approvedCount: number;
    pendingCount: number;
    rejectedCount: number;
    workshopsCount: number;
    packagesCount: number;
    totalSlots: number;
    totalFilledSeats: number;
    fillRate: number;
    averageTicket: number;
  };
  workshopBreakdown: WorkshopRow[];
  packageBreakdown: PackageRow[];
  monthlyTrend: MonthlyPoint[];
  sources: SourceRow[];
}

function formatMoney(amount: number): string {
  return `${(Number(amount) || 0).toLocaleString()} EGP`;
}

function formatCostBasis(w: WorkshopRow): string {
  if (!w.costAmount) return "No cost set";
  if (w.costType === "per_attendee_fixed") {
    return `${w.costAmount.toLocaleString()} EGP / attendee`;
  }
  if (w.costType === "per_attendee_percentage") {
    return `${w.costAmount}% of revenue`;
  }
  return `Flat total`;
}

function formatDateInput(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? "");
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export default function FinancePage() {
  const [data, setData] = useState<FinanceReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [activeTab, setActiveTab] = useState<"workshops" | "packages" | "sources">("workshops");

  const loadReport = useCallback(
    async (from = fromDate, to = toDate, silent = false) => {
      if (!silent) setLoading(true);
      else setRefreshing(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (from) params.set("from", from);
        if (to) params.set("to", to);
        const qs = params.toString();
        const res = await fetch(`/api/admin/finance${qs ? `?${qs}` : ""}`, {
          cache: "no-store",
        });
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json?.error || "Access denied");
        }
        setData(json);
      } catch (err: any) {
        setError(err?.message || "Failed to load finance report");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [fromDate, toDate]
  );

  useEffect(() => {
    loadReport("", "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const applyPreset = (preset: "all" | "30d" | "90d" | "year") => {
    const now = new Date();
    let f = "";
    let t = "";
    if (preset === "30d") {
      const start = new Date(now);
      start.setDate(start.getDate() - 30);
      f = formatDateInput(start);
      t = formatDateInput(now);
    } else if (preset === "90d") {
      const start = new Date(now);
      start.setDate(start.getDate() - 90);
      f = formatDateInput(start);
      t = formatDateInput(now);
    } else if (preset === "year") {
      const start = new Date(now.getFullYear(), 0, 1);
      f = formatDateInput(start);
      t = formatDateInput(now);
    }
    setFromDate(f);
    setToDate(t);
    loadReport(f, t, true);
  };

  const maxMonthlyRevenue = useMemo(() => {
    if (!data?.monthlyTrend?.length) return 1;
    return Math.max(...data.monthlyTrend.map((m) => m.totalRevenue), 1);
  }, [data]);

  const handleExportCsv = () => {
    if (!data || !data.canExport) return;
    const rows: (string | number)[][] = [
      [
        "Section",
        "Name",
        "Status/Info",
        "Price (EGP)",
        "Approved",
        "Pending",
        "Rejected",
        "Confirmed Revenue (EGP)",
        "Cost Rule",
        "Base Cost (EGP)",
        "Extra Cost (EGP)",
        "Extra Cost Notes",
        "Total Cost (EGP)",
        "Net Profit (EGP)",
        "Margin (%)",
        "Pending Revenue (EGP)",
      ],
    ];
    for (const w of data.workshopBreakdown) {
      rows.push([
        "Workshop",
        w.title,
        `${w.status} | Fill ${w.fillRate}% (${w.approvedCount}/${w.slots})`,
        w.price,
        w.approvedCount,
        w.pendingCount,
        w.rejectedCount,
        w.confirmedRevenue,
        formatCostBasis(w),
        w.baseCost,
        w.extraCostAmount,
        w.extraCostNotes || "",
        w.calculatedCost,
        w.netProfit,
        w.marginPercent,
        w.pendingRevenue,
      ]);
    }
    for (const p of data.packageBreakdown) {
      rows.push([
        "Package",
        p.title,
        `Max ${p.maxWorkshops} workshops`,
        p.price,
        p.approvedCount,
        p.pendingCount,
        p.rejectedCount,
        p.confirmedRevenue,
        "—",
        0,
        0,
        "",
        0,
        p.confirmedRevenue,
        100,
        p.pendingRevenue,
      ]);
    }
    const csv = rows.map((r) => r.map(escapeCsvCell).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tgn-finance-report-${formatDateInput(new Date())}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <DefaultLayout>
      <div className="p-4 md:p-6 space-y-6">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-black flex items-center gap-2">
              <DollarSign className="w-6 h-6 text-green-700" />
              <span>Finance</span>
            </h1>
            <p className="text-sm text-gray-600 mt-1">
              Live revenue breakdown, pending approvals, seat utilization, and
              acquisition source reports.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={refreshing}
              onClick={() => loadReport(fromDate, toDate, true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 px-3.5 py-2 text-xs font-semibold text-gray-700"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`}
              />
              Refresh
            </button>

            {data?.canExport && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary text-white hover:bg-primary/90 px-4 py-2 text-xs font-semibold"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
            )}
          </div>
        </div>

        {/* Date Filters */}
        <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: "all", label: "All Time" },
              { id: "30d", label: "Last 30 Days" },
              { id: "90d", label: "Last 90 Days" },
              { id: "year", label: "This Year" },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p.id as any)}
                className="rounded-full border border-gray-300 bg-gray-50 hover:bg-primary hover:text-white hover:border-primary px-3 py-1 text-xs font-semibold text-gray-700 transition"
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="rounded-lg border border-gray-300 px-2.5 py-1.5 text-gray-900"
            />
            <span className="text-gray-500">to</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="rounded-lg border border-gray-300 px-2.5 py-1.5 text-gray-900"
            />
            <button
              type="button"
              onClick={() => loadReport(fromDate, toDate, true)}
              className="rounded-lg bg-gray-900 text-white px-3 py-1.5 font-semibold hover:bg-gray-800"
            >
              Apply
            </button>
          </div>
        </div>

        {loading ? (
          <div className="rounded-xl border bg-white p-12 flex items-center justify-center">
            <Loader2 className="w-7 h-7 animate-spin text-primary" />
          </div>
        ) : error || !data ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-red-800 space-y-2">
            <p className="font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4" />
              Access Restricted
            </p>
            <p className="text-sm">{error}</p>
          </div>
        ) : (
          <>
            {/* KPI Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
              <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-gray-500 uppercase">
                    Confirmed Revenue
                  </span>
                  <CheckCircle2 className="w-4 h-4 text-green-600" />
                </div>
                <p className="text-2xl font-bold mt-2 text-gray-900">
                  {formatMoney(data.summary.confirmedRevenue)}
                </p>
                <p className="text-[11px] text-gray-500 mt-1">
                  Workshops: {formatMoney(data.summary.workshopApprovedRevenue)}{" "}
                  · Packages: {formatMoney(data.summary.packageApprovedRevenue)}
                </p>
              </div>

              <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-gray-500 uppercase">
                    Total Cost
                  </span>
                  <DollarSign className="w-4 h-4 text-red-600" />
                </div>
                <p className="text-2xl font-bold mt-2 text-red-700">
                  {formatMoney(data.summary.totalCost)}
                </p>
                <p className="text-[11px] text-gray-500 mt-1">
                  Sum of workshop costs
                </p>
              </div>

              <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-gray-500 uppercase">
                    Net Profit
                  </span>
                  <TrendingUp className="w-4 h-4 text-green-700" />
                </div>
                <p
                  className={`text-2xl font-bold mt-2 ${
                    data.summary.netProfit >= 0
                      ? "text-green-700"
                      : "text-red-700"
                  }`}
                >
                  {formatMoney(data.summary.netProfit)}
                </p>
                <p className="text-[11px] text-gray-500 mt-1">
                  Margin: {data.summary.marginPercent}%
                </p>
              </div>

              <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-gray-500 uppercase">
                    Pending Pipeline
                  </span>
                  <Clock className="w-4 h-4 text-amber-600" />
                </div>
                <p className="text-2xl font-bold mt-2 text-amber-700">
                  {formatMoney(data.summary.pendingRevenue)}
                </p>
                <p className="text-[11px] text-gray-500 mt-1">
                  {data.summary.pendingCount} request(s) awaiting approval
                </p>
              </div>

              <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-gray-500 uppercase">
                    Fill Rate &amp; Bookings
                  </span>
                  <Users className="w-4 h-4 text-primary" />
                </div>
                <p className="text-2xl font-bold mt-2 text-gray-900">
                  {data.summary.fillRate}%
                </p>
                <p className="text-[11px] text-gray-500 mt-1">
                  {data.summary.approvedCount} approved · Avg.{" "}
                  {formatMoney(data.summary.averageTicket)}
                </p>
              </div>
            </div>

            {/* Monthly Revenue Trend Chart */}
            <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-gray-900">
                    Monthly Confirmed Revenue Trend
                  </h2>
                  <p className="text-xs text-gray-500">
                    Breakdown of approved workshop &amp; package revenue by
                    month.
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[11px] font-semibold text-gray-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-primary" />
                    Workshops
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-purple-500" />
                    Packages
                  </span>
                </div>
              </div>

              {data.monthlyTrend.length === 0 ? (
                <div className="py-8 text-center text-xs text-gray-500">
                  No confirmed revenue in the selected date range.
                </div>
              ) : (
                <div className="flex items-end gap-3 overflow-x-auto pt-4 pb-2 min-h-[180px]">
                  {data.monthlyTrend.map((m) => {
                    const totalH = Math.max(
                      8,
                      Math.round((m.totalRevenue / maxMonthlyRevenue) * 140)
                    );
                    const pkgShare =
                      m.totalRevenue > 0
                        ? Math.round((m.packagesRevenue / m.totalRevenue) * 100)
                        : 0;
                    return (
                      <div
                        key={m.month}
                        className="flex flex-col items-center gap-1.5 min-w-[68px] flex-1"
                        title={`${m.month}: ${formatMoney(m.totalRevenue)} (${m.approvedCount} approved)`}
                      >
                        <span className="text-[10px] font-bold text-gray-700 whitespace-nowrap">
                          {m.totalRevenue.toLocaleString()}
                        </span>
                        <div
                          className="w-full max-w-[44px] rounded-t-md overflow-hidden flex flex-col justify-end bg-gray-100"
                          style={{ height: `${totalH}px` }}
                        >
                          <div
                            className="w-full bg-purple-500"
                            style={{ height: `${pkgShare}%` }}
                          />
                          <div
                            className="w-full bg-primary"
                            style={{ height: `${100 - pkgShare}%` }}
                          />
                        </div>
                        <span className="text-[10px] font-semibold text-gray-500">
                          {m.month}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Breakdown Tabs */}
            <div className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
              <div className="flex items-center gap-1 border-b border-gray-200 bg-gray-50 px-4 pt-2">
                {[
                  {
                    id: "workshops",
                    label: `By Workshop (${data.workshopBreakdown.length})`,
                  },
                  {
                    id: "packages",
                    label: `By Package (${data.packageBreakdown.length})`,
                  },
                  {
                    id: "sources",
                    label: `By Acquisition Source (${data.sources.length})`,
                  },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id as any)}
                    className={`px-4 py-2.5 text-xs font-bold border-b-2 transition ${
                      activeTab === tab.id
                        ? "border-primary text-primary bg-white rounded-t-lg"
                        : "border-transparent text-gray-600 hover:text-gray-900"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="overflow-auto max-h-[500px]">
                {activeTab === "workshops" && (
                  <table className="w-full text-xs text-left border-collapse">
                    <thead className="sticky top-0 z-10 bg-gray-50 text-gray-600 uppercase text-[11px] shadow-[inset_0_-1px_0_0_#e5e7eb]">
                      <tr>
                        <th className="px-4 py-3 font-bold">Workshop</th>
                        <th className="px-4 py-3 font-bold">Status</th>
                        <th className="px-4 py-3 font-bold text-right">Price</th>
                        <th className="px-4 py-3 font-bold text-center">
                          Approved / Slots
                        </th>
                        <th className="px-4 py-3 font-bold text-center">
                          Pending
                        </th>
                        <th className="px-4 py-3 font-bold text-center">
                          Checked-In
                        </th>
                        <th className="px-4 py-3 font-bold text-right">
                          Confirmed Rev.
                        </th>
                        <th className="px-4 py-3 font-bold text-right">
                          Cost
                        </th>
                        <th className="px-4 py-3 font-bold text-right">
                          Net Profit
                        </th>
                        <th className="px-4 py-3 font-bold text-right">
                          Pending Rev.
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {data.workshopBreakdown.length === 0 ? (
                        <tr>
                          <td
                            colSpan={10}
                            className="px-4 py-10 text-center text-gray-500"
                          >
                            No workshops found.
                          </td>
                        </tr>
                      ) : (
                        data.workshopBreakdown.map((w) => (
                          <tr key={w.id} className="hover:bg-gray-50">
                            <td className="px-4 py-3 font-semibold text-gray-900 max-w-[240px]">
                              <p className="truncate">{w.title}</p>
                              {w.waitlistCount > 0 && (
                                <span className="text-[10px] text-amber-700">
                                  {w.waitlistCount} waitlist request(s)
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-gray-100 text-gray-700">
                                {w.status}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right font-medium text-gray-700 whitespace-nowrap">
                              {formatMoney(w.price)}
                            </td>
                            <td className="px-4 py-3 text-center whitespace-nowrap">
                              <span className="font-bold text-gray-900">
                                {w.approvedCount} / {w.slots}
                              </span>
                              <span className="ml-1.5 text-[10px] text-gray-500">
                                ({w.fillRate}%)
                              </span>
                            </td>
                            <td className="px-4 py-3 text-center text-amber-700 font-semibold">
                              {w.pendingCount}
                            </td>
                            <td className="px-4 py-3 text-center text-green-700 font-semibold">
                              {w.checkedInCount}
                            </td>
                            <td className="px-4 py-3 text-right font-bold text-green-700 whitespace-nowrap">
                              {formatMoney(w.confirmedRevenue)}
                            </td>
                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              <p className="font-semibold text-red-700">
                                {formatMoney(w.calculatedCost)}
                              </p>
                              <p className="text-[10px] text-gray-500">
                                {formatCostBasis(w)}
                              </p>
                              {w.extraCostAmount > 0 && (
                                <p
                                  className="text-[10px] text-amber-700"
                                  title={w.extraCostNotes || "Extra cost"}
                                >
                                  + {formatMoney(w.extraCostAmount)} extra
                                  {w.extraCostNotes
                                    ? ` (${w.extraCostNotes})`
                                    : ""}
                                </p>
                              )}
                            </td>
                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              <p
                                className={`font-bold ${
                                  w.netProfit >= 0
                                    ? "text-green-700"
                                    : "text-red-700"
                                }`}
                              >
                                {formatMoney(w.netProfit)}
                              </p>
                              <p className="text-[10px] text-gray-500">
                                {w.marginPercent}% margin
                              </p>
                            </td>
                            <td className="px-4 py-3 text-right font-semibold text-amber-700 whitespace-nowrap">
                              {formatMoney(w.pendingRevenue)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                )}

                {activeTab === "packages" && (
                  <table className="w-full text-xs text-left border-collapse">
                    <thead className="sticky top-0 z-10 bg-gray-50 text-gray-600 uppercase text-[11px] shadow-[inset_0_-1px_0_0_#e5e7eb]">
                      <tr>
                        <th className="px-4 py-3 font-bold">Package</th>
                        <th className="px-4 py-3 font-bold text-right">Price</th>
                        <th className="px-4 py-3 font-bold text-center">
                          Approved
                        </th>
                        <th className="px-4 py-3 font-bold text-center">
                          Pending
                        </th>
                        <th className="px-4 py-3 font-bold text-center">
                          Rejected
                        </th>
                        <th className="px-4 py-3 font-bold text-right">
                          Confirmed Rev.
                        </th>
                        <th className="px-4 py-3 font-bold text-right">
                          Pending Rev.
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {data.packageBreakdown.length === 0 ? (
                        <tr>
                          <td
                            colSpan={7}
                            className="px-4 py-10 text-center text-gray-500"
                          >
                            No workshop packages found.
                          </td>
                        </tr>
                      ) : (
                        data.packageBreakdown.map((p) => (
                          <tr key={p.id} className="hover:bg-gray-50">
                            <td className="px-4 py-3 font-semibold text-gray-900">
                              <p>{p.title}</p>
                              <span className="text-[10px] text-gray-500">
                                Up to {p.maxWorkshops} workshop(s)
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right font-medium text-gray-700 whitespace-nowrap">
                              {formatMoney(p.price)}
                            </td>
                            <td className="px-4 py-3 text-center font-bold text-green-700">
                              {p.approvedCount}
                            </td>
                            <td className="px-4 py-3 text-center font-semibold text-amber-700">
                              {p.pendingCount}
                            </td>
                            <td className="px-4 py-3 text-center text-red-600">
                              {p.rejectedCount}
                            </td>
                            <td className="px-4 py-3 text-right font-bold text-green-700 whitespace-nowrap">
                              {formatMoney(p.confirmedRevenue)}
                            </td>
                            <td className="px-4 py-3 text-right font-semibold text-amber-700 whitespace-nowrap">
                              {formatMoney(p.pendingRevenue)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                )}

                {activeTab === "sources" && (
                  <table className="w-full text-xs text-left border-collapse">
                    <thead className="sticky top-0 z-10 bg-gray-50 text-gray-600 uppercase text-[11px] shadow-[inset_0_-1px_0_0_#e5e7eb]">
                      <tr>
                        <th className="px-4 py-3 font-bold">Source</th>
                        <th className="px-4 py-3 font-bold text-center">
                          Total Requests
                        </th>
                        <th className="px-4 py-3 font-bold text-center">
                          Approved
                        </th>
                        <th className="px-4 py-3 font-bold text-center">
                          Conversion
                        </th>
                        <th className="px-4 py-3 font-bold text-right">
                          Confirmed Revenue
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {data.sources.length === 0 ? (
                        <tr>
                          <td
                            colSpan={5}
                            className="px-4 py-10 text-center text-gray-500"
                          >
                            No source data in this range.
                          </td>
                        </tr>
                      ) : (
                        data.sources.map((s) => {
                          const conv =
                            s.totalRequests > 0
                              ? Math.round(
                                  (s.approvedCount / s.totalRequests) * 100
                                )
                              : 0;
                          return (
                            <tr key={s.source} className="hover:bg-gray-50">
                              <td className="px-4 py-3 font-semibold text-gray-900">
                                {s.source}
                              </td>
                              <td className="px-4 py-3 text-center text-gray-700">
                                {s.totalRequests}
                              </td>
                              <td className="px-4 py-3 text-center font-bold text-green-700">
                                {s.approvedCount}
                              </td>
                              <td className="px-4 py-3 text-center font-semibold text-gray-700">
                                {conv}%
                              </td>
                              <td className="px-4 py-3 text-right font-bold text-green-700 whitespace-nowrap">
                                {formatMoney(s.revenue)}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </DefaultLayout>
  );
}
