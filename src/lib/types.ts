import type { BookmarkColor, LabelColor } from "@/lib/label-colors";

export type Stage = "production" | "preview";

export type Technician = {
  id: string;
  name: string;
  active: boolean;
  phone: string;
  email: string;
  position: string;
  joinedOn: string | null;
};

export type StaffHours = {
  technicianId: string;
  weekday: number;
  working: boolean;
  start: string;
  end: string;
  breakStart: string | null;
  breakEnd: string | null;
};

export type StaffLeave = {
  id: string;
  technicianId: string;
  startsOn: string;
  endsOn: string;
  note: string;
};

export type BookmarkMark = {
  id: string;
  bookmarkId: string;
  name: string;
  color: BookmarkColor;
  technicianId: string | null;
  startsOn: string;
  endsOn: string;
};

export type Customer = {
  id: string;
  name: string;
  phone: string;
  birthMonth: number | null;
  birthDay: number | null;
  notes: string;
  createdAt: string;
};

export type CustomerPhoto = {
  id: string;
  caption: string;
  contentType: string;
  createdAt: string;
};

export type AppointmentStatus = "pending" | "confirmed" | "completed" | "cancelled" | "no_show";

export type AppointmentService = {
  id: string;
  serviceId: string | null;
  key: string;
  name: string;
  priceCents: number | null;
  durationMinutes: number;
  manualPrice: boolean;
};

export type Appointment = {
  id: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  technicianId: string;
  technicianName: string;
  startsAt: string;
  endsAt: string;
  note: string;
  status: AppointmentStatus;
  walkIn: boolean;
  label: { id: string; name: string; color: LabelColor } | null;
  services: AppointmentService[];
};

export type CatalogService = {
  id: string;
  key: string;
  name: string;
  priceCents: number | null;
  durationMinutes: number;
  categoryId: string;
  categoryName: string;
  manualPrice: boolean;
  active: boolean;
  sortOrder: number;
};

export type ServiceCategory = {
  id: string;
  name: string;
  sortOrder: number;
};

export type PaymentItem = {
  key: string;
  label: string;
  amountCents: number;
  kind: string;
  technicianId: string | null;
  technicianName: string;
};

export type PayMethod = "cash" | "tng";

export type PaymentStatus = "paid" | "void";

export type Payment = {
  id: string;
  customerId: string;
  customerName: string;
  technicianId: string;
  technicianName: string;
  appointmentId: string | null;
  method: PayMethod;
  status: PaymentStatus;
  subtotalCents: number;
  chargesCents: number;
  totalCents: number;
  paidAt: string;
  items: PaymentItem[];
};

export type BirthdayNotice = {
  id: string;
  customerId: string;
  name: string;
  phone: string;
  birthMonth: number;
  birthDay: number;
  days: number;
  year: number;
  contactedAt: string | null;
};

export type Totals = {
  cash: number;
  tng: number;
  count: number;
};

export type AuditEntry = {
  id: string;
  actorName: string;
  action: string;
  entity: string;
  entityId: string;
  detail: string;
  createdAt: string;
};
