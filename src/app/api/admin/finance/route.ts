import { NextRequest, NextResponse } from "next/server";
import { ConnectDB } from "@/config/db";
import WorkshopModel from "@/app/models/workshopModel";
import WorkshopAttendanceRequestModel from "@/app/models/workshopAttendanceRequestModel";
import WorkshopPackageModel from "@/app/models/workshopPackageModel";
import WorkshopPackageRequestModel from "@/app/models/workshopPackageRequestModel";
import { requirePermission } from "@/lib/permissions";

export const dynamic = "force-dynamic";

function toMonthKey(dateInput: Date | string): string {
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return "unknown";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

function calculateWorkshopCost(
  costType: string,
  costAmount: number,
  approvedCount: number,
  confirmedRevenue: number
): number {
  const amt = Math.max(0, Number(costAmount) || 0);
  if (costType === "per_attendee_fixed") {
    return Math.round(amt * approvedCount);
  }
  if (costType === "per_attendee_percentage") {
    return Math.round(confirmedRevenue * (amt / 100));
  }
  // default: flat "total" per workshop
  return Math.round(amt);
}

export async function GET(req: NextRequest) {
  try {
    const auth = await requirePermission("finance:view", req);
    if (!auth.authorized) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    await ConnectDB();

    const { searchParams } = new URL(req.url);
    const fromParam = searchParams.get("from");
    const toParam = searchParams.get("to");

    const dateFilter: Record<string, Date> = {};
    if (fromParam) {
      const fromDate = new Date(fromParam);
      if (!Number.isNaN(fromDate.getTime())) {
        fromDate.setHours(0, 0, 0, 0);
        dateFilter.$gte = fromDate;
      }
    }
    if (toParam) {
      const toDate = new Date(toParam);
      if (!Number.isNaN(toDate.getTime())) {
        toDate.setHours(23, 59, 59, 999);
        dateFilter.$lte = toDate;
      }
    }

    const requestQuery =
      Object.keys(dateFilter).length > 0 ? { createdAt: dateFilter } : {};

    const [workshops, attendanceRequests, packages, packageRequests] =
      await Promise.all([
        WorkshopModel.find({})
          .select("_id title slug status price slots startDate attendance cost extraCost")
          .sort({ startDate: -1 })
          .lean<any[]>(),
        WorkshopAttendanceRequestModel.find(requestQuery)
          .select("workshopId status type howDidYouKnow checkedIn createdAt")
          .lean<any[]>(),
        WorkshopPackageModel.find({})
          .select("_id title slug price maxWorkshops")
          .sort({ createdAt: -1 })
          .lean<any[]>(),
        WorkshopPackageRequestModel.find(requestQuery)
          .select("packageId status selectedWorkshops createdAt")
          .lean<any[]>(),
      ]);

    const workshopPriceMap = new Map<string, number>();
    const workshopStatsMap = new Map<
      string,
      {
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
        approvedCount: number;
        pendingCount: number;
        rejectedCount: number;
        waitlistCount: number;
        checkedInCount: number;
        confirmedRevenue: number;
        pendingRevenue: number;
      }
    >();

    for (const w of workshops) {
      const id = w._id.toString();
      const price = Number(w.price) || 0;
      const slots = Number(w.slots) || 0;
      const costType =
        w.cost?.type === "per_attendee_fixed" ||
        w.cost?.type === "per_attendee_percentage"
          ? w.cost.type
          : "total";
      const costAmount = Number(w.cost?.amount) || 0;
      const costNotes = typeof w.cost?.notes === "string" ? w.cost.notes : "";
      const extraCostAmount = Math.max(0, Math.round(Number(w.extraCost?.cost) || 0));
      const extraCostNotes =
        typeof w.extraCost?.notes === "string" ? w.extraCost.notes : "";

      workshopPriceMap.set(id, price);
      workshopStatsMap.set(id, {
        id,
        title: w.title || "Untitled Workshop",
        status: w.status || "active",
        startDate: w.startDate ? new Date(w.startDate).toISOString() : null,
        price,
        slots,
        costType,
        costAmount,
        costNotes,
        extraCostAmount,
        extraCostNotes,
        approvedCount: 0,
        pendingCount: 0,
        rejectedCount: 0,
        waitlistCount: 0,
        checkedInCount: 0,
        confirmedRevenue: 0,
        pendingRevenue: 0,
      });
    }

    const packagePriceMap = new Map<string, number>();
    const packageStatsMap = new Map<
      string,
      {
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
    >();

    for (const p of packages) {
      const id = p._id.toString();
      const price = Number(p.price) || 0;
      packagePriceMap.set(id, price);
      packageStatsMap.set(id, {
        id,
        title: p.title || "Untitled Package",
        price,
        maxWorkshops: Number(p.maxWorkshops) || 0,
        approvedCount: 0,
        pendingCount: 0,
        rejectedCount: 0,
        confirmedRevenue: 0,
        pendingRevenue: 0,
      });
    }

    const monthlyMap = new Map<
      string,
      {
        month: string;
        workshopsRevenue: number;
        packagesRevenue: number;
        totalRevenue: number;
        approvedCount: number;
      }
    >();

    const sourceMap = new Map<
      string,
      {
        source: string;
        totalRequests: number;
        approvedCount: number;
        revenue: number;
      }
    >();

    let workshopApprovedRevenue = 0;
    let workshopPendingRevenue = 0;
    let workshopApprovedCount = 0;
    let workshopPendingCount = 0;
    let workshopRejectedCount = 0;

    for (const r of attendanceRequests) {
      const wid = r.workshopId ? r.workshopId.toString() : "";
      const stat = workshopStatsMap.get(wid);
      const price = workshopPriceMap.get(wid) || 0;
      const status = (r.status || "pending").toLowerCase();
      const source = r.howDidYouKnow || "Unknown";

      if (!sourceMap.has(source)) {
        sourceMap.set(source, {
          source,
          totalRequests: 0,
          approvedCount: 0,
          revenue: 0,
        });
      }
      const srcEntry = sourceMap.get(source)!;
      srcEntry.totalRequests++;

      if (r.type === "waitlist" && stat) {
        stat.waitlistCount++;
      }

      if (status === "approved") {
        workshopApprovedCount++;
        workshopApprovedRevenue += price;
        srcEntry.approvedCount++;
        srcEntry.revenue += price;
        if (stat) {
          stat.approvedCount++;
          stat.confirmedRevenue += price;
          if (r.checkedIn) stat.checkedInCount++;
        }
        const mk = toMonthKey(r.createdAt);
        if (mk !== "unknown") {
          const m = monthlyMap.get(mk) || {
            month: mk,
            workshopsRevenue: 0,
            packagesRevenue: 0,
            totalRevenue: 0,
            approvedCount: 0,
          };
          m.workshopsRevenue += price;
          m.totalRevenue += price;
          m.approvedCount++;
          monthlyMap.set(mk, m);
        }
      } else if (status === "rejected" || status === "archived") {
        workshopRejectedCount++;
        if (stat) stat.rejectedCount++;
      } else {
        workshopPendingCount++;
        workshopPendingRevenue += price;
        if (stat) {
          stat.pendingCount++;
          stat.pendingRevenue += price;
        }
      }
    }

    let packageApprovedRevenue = 0;
    let packagePendingRevenue = 0;
    let packageApprovedCount = 0;
    let packagePendingCount = 0;
    let packageRejectedCount = 0;

    for (const pr of packageRequests) {
      const pid = pr.packageId ? pr.packageId.toString() : "";
      const stat = packageStatsMap.get(pid);
      const price = packagePriceMap.get(pid) || 0;
      const status = (pr.status || "pending").toLowerCase();

      if (status === "approved") {
        packageApprovedCount++;
        packageApprovedRevenue += price;
        if (stat) {
          stat.approvedCount++;
          stat.confirmedRevenue += price;
        }
        const mk = toMonthKey(pr.createdAt);
        if (mk !== "unknown") {
          const m = monthlyMap.get(mk) || {
            month: mk,
            workshopsRevenue: 0,
            packagesRevenue: 0,
            totalRevenue: 0,
            approvedCount: 0,
          };
          m.packagesRevenue += price;
          m.totalRevenue += price;
          m.approvedCount++;
          monthlyMap.set(mk, m);
        }
      } else if (status === "rejected") {
        packageRejectedCount++;
        if (stat) stat.rejectedCount++;
      } else {
        packagePendingCount++;
        packagePendingRevenue += price;
        if (stat) {
          stat.pendingCount++;
          stat.pendingRevenue += price;
        }
      }
    }

    const totalSlots = workshops.reduce(
      (sum, w) => sum + (Number(w.slots) || 0),
      0
    );

    const workshopBreakdown = Array.from(workshopStatsMap.values())
      .map((w) => {
        const baseCost = calculateWorkshopCost(
          w.costType,
          w.costAmount,
          w.approvedCount,
          w.confirmedRevenue
        );
        const calculatedCost = baseCost + w.extraCostAmount;
        const netProfit = w.confirmedRevenue - calculatedCost;
        const marginPercent =
          w.confirmedRevenue > 0
            ? Math.round((netProfit / w.confirmedRevenue) * 100)
            : 0;
        return {
          ...w,
          baseCost,
          calculatedCost,
          netProfit,
          marginPercent,
          fillRate:
            w.slots > 0
              ? Math.min(100, Math.round((w.approvedCount / w.slots) * 100))
              : 0,
        };
      })
      .sort((a, b) => b.confirmedRevenue - a.confirmedRevenue);

    const totalFilledSeats = workshopBreakdown.reduce(
      (sum, w) => sum + w.approvedCount,
      0
    );
    const totalCost = workshopBreakdown.reduce(
      (sum, w) => sum + w.calculatedCost,
      0
    );

    const confirmedRevenue = workshopApprovedRevenue + packageApprovedRevenue;
    const pendingRevenue = workshopPendingRevenue + packagePendingRevenue;
    const netProfit = confirmedRevenue - totalCost;
    const marginPercent =
      confirmedRevenue > 0
        ? Math.round((netProfit / confirmedRevenue) * 100)
        : 0;
    const approvedCount = workshopApprovedCount + packageApprovedCount;
    const pendingCount = workshopPendingCount + packagePendingCount;
    const rejectedCount = workshopRejectedCount + packageRejectedCount;

    const packageBreakdown = Array.from(packageStatsMap.values()).sort(
      (a, b) => b.confirmedRevenue - a.confirmedRevenue
    );

    const monthlyTrend = Array.from(monthlyMap.values()).sort((a, b) =>
      a.month.localeCompare(b.month)
    );

    const sources = Array.from(sourceMap.values()).sort(
      (a, b) => b.revenue - a.revenue
    );

    return NextResponse.json({
      canExport:
        auth.access.role === "ceo" ||
        auth.access.permissions.includes("finance:export"),
      summary: {
        confirmedRevenue,
        pendingRevenue,
        totalCost,
        netProfit,
        marginPercent,
        workshopApprovedRevenue,
        packageApprovedRevenue,
        workshopPendingRevenue,
        packagePendingRevenue,
        approvedCount,
        pendingCount,
        rejectedCount,
        workshopsCount: workshops.length,
        packagesCount: packages.length,
        totalSlots,
        totalFilledSeats,
        fillRate:
          totalSlots > 0
            ? Math.min(100, Math.round((totalFilledSeats / totalSlots) * 100))
            : 0,
        averageTicket:
          approvedCount > 0 ? Math.round(confirmedRevenue / approvedCount) : 0,
      },
      workshopBreakdown,
      packageBreakdown,
      monthlyTrend,
      sources,
    });
  } catch (error) {
    console.error("GET /api/admin/finance error:", error);
    return NextResponse.json(
      { error: "Failed to load finance report" },
      { status: 500 }
    );
  }
}
