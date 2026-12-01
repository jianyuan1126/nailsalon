import { addDays, monthStart, salonToday, zonedRange } from "@/lib/format";
import { json, route } from "@/lib/guard";
import { birthdayNotices, listAppointments, listTechnicians, totals } from "@/lib/data";

export const GET = route(async (_request, viewer) => {
  const today = salonToday();
  const tomorrow = addDays(today, 1);
  const todayRange = zonedRange(today, tomorrow);
  const monthRange = zonedRange(monthStart(today), tomorrow);
  const [appointments, birthdays, todayTotals, monthTotals, technicians] = await Promise.all([
    listAppointments(viewer.stage, todayRange.start, todayRange.end),
    birthdayNotices(viewer.stage, today),
    totals(viewer.stage, todayRange.start, todayRange.end),
    totals(viewer.stage, monthRange.start, monthRange.end),
    listTechnicians(viewer.stage),
  ]);
  return json({
    today,
    appointments: appointments.filter((appointment) => appointment.status !== "cancelled"),
    birthdays,
    todayTotals,
    monthTotals,
    technicians,
  });
});
