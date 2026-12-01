export type Technician = {
  id: string;
  name: string;
  active: boolean;
};

export type Customer = {
  id: string;
  name: string;
  phone: string;
  birthMonth: number;
  birthDay: number;
  createdAt: string;
};

export type AppointmentStatus = "booked" | "done" | "cancelled";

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
};

export type PaymentItem = {
  key: string;
  label: string;
  amountCents: number;
};

export type PayMethod = "cash" | "tng";

export type Payment = {
  id: string;
  customerId: string;
  customerName: string;
  technicianId: string;
  technicianName: string;
  appointmentId: string | null;
  method: PayMethod;
  totalCents: number;
  paidAt: string;
  items: PaymentItem[];
};

export type BirthdayNotice = {
  id: string;
  name: string;
  phone: string;
  birthMonth: number;
  birthDay: number;
  days: number;
};

export type Totals = {
  cash: number;
  tng: number;
  count: number;
};
