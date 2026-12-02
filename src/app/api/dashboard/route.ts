import { isAdmin } from "@/lib/access";
import { countAppointments, listAppointments } from "@/lib/bookings";
import { customerCount, listPayments, totals } from "@/lib/data";
import { addDays, monthStart, salonToday, zonedRange } from "@/lib/format";
import { json, route } from "@/lib/guard";
import { listBirthdayReminders } from "@/lib/reminders";
import { listTechnicians } from "@/lib/staff";

export const GET = route(async (_request, viewer) => {
  const today = salonToday();
  const tomorrow = addDays(today, 1);
  const todayRange = zonedRange(today, tomorrow);
  const monthRange = zonedRange(monthStart(today), tomorrow);
  const upcomingRange = zonedRange(tomorrow, addDays(today, 8));
  const salesTechnician = isAdmin(viewer.role) ? null : viewer.technicianId ?? "";
  const [appointments, upcoming, birthdays, todayTotals, monthTotals, technicians, counts, customers, recent] =
    await Promise.all([
      listAppointments(viewer.stage, { start: todayRange.start, end: todayRange.end }),
      listAppointments(viewer.stage, { start: upcomingRange.start, end: upcomingRange.end }),
      listBirthdayReminders(viewer.stage, today),
      totals(viewer.stage, todayRange.start, todayRange.end, salesTechnician),
      totals(viewer.stage, monthRange.start, monthRange.end, salesTechnician),
      listTechnicians(viewer.stage),
      countAppointments(viewer.stage, todayRange.start, todayRange.end),
      customerCount(viewer.stage),
      listPayments(viewer.stage, { start: null, end: null, technicianId: salesTechnician, limit: 6 }),
    ]);
  return json({
    today,
    ownSales: salesTechnician !== null,
    appointments: appointments.filter((appointment) => appointment.status !== "cancelled"),
    upcoming: upcoming.filter((appointment) => appointment.status === "pending" || appointment.status === "confirmed"),
    birthdays: birthdays.filter((notice) => !notice.contactedAt),
    todayTotals,
    monthTotals,
    technicians,
    completedCount: counts.completed,
    cancelledCount: counts.cancelled,
    customerCount: customers,
    recentPayments: recent.filter((payment) => payment.status === "paid"),
  });
});
