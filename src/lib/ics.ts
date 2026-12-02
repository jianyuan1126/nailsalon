const TZ = "Asia/Kuala_Lumpur";

export type CalendarEvent = {
  uid: string;
  summary: string;
  description: string;
  start: string;
  end: string;
  allDay: boolean;
  alarmMinutes: number;
};

export function buildCalendar(events: CalendarEvent[]): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Kitro Nail Salon//ZH",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Kitro",
    "X-WR-TIMEZONE:Asia/Kuala_Lumpur",
    "BEGIN:VTIMEZONE",
    "TZID:Asia/Kuala_Lumpur",
    "BEGIN:STANDARD",
    "DTSTART:19700101T000000",
    "TZOFFSETFROM:+0800",
    "TZOFFSETTO:+0800",
    "END:STANDARD",
    "END:VTIMEZONE",
  ];
  for (const event of events) lines.push(...eventLines(event));
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

export function kualaStamp(iso: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const read = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "00";
  return `${read("year")}${read("month")}${read("day")}T${read("hour")}${read("minute")}${read("second")}`;
}

export function dateStamp(isoDate: string): string {
  return isoDate.replaceAll("-", "");
}

function eventLines(event: CalendarEvent): string[] {
  const lines = ["BEGIN:VEVENT", `UID:${event.uid}`, `SUMMARY:${text(event.summary)}`];
  if (event.description) lines.push(`DESCRIPTION:${text(event.description)}`);
  if (event.allDay) {
    lines.push(`DTSTART;VALUE=DATE:${dateStamp(event.start)}`, `DTEND;VALUE=DATE:${dateStamp(event.end)}`);
  } else {
    lines.push(`DTSTART;TZID=${TZ}:${event.start}`, `DTEND;TZID=${TZ}:${event.end}`);
  }
  lines.push("END:VEVENT");
  if (event.alarmMinutes > 0) {
    lines.splice(lines.length - 1, 0, "BEGIN:VALARM", `TRIGGER:${trigger(event.alarmMinutes)}`, "ACTION:DISPLAY", `DESCRIPTION:${text(event.summary)}`, "END:VALARM");
  }
  return lines;
}

function trigger(minutes: number): string {
  if (minutes % 1440 === 0) return `-P${minutes / 1440}D`;
  return `-PT${minutes}M`;
}

function text(value: string): string {
  return value.replaceAll("\\", "\\\\").replaceAll("\n", "\\n").replaceAll(",", "\\,").replaceAll(";", "\\;");
}

function fold(line: string): string {
  const encoder = new TextEncoder();
  const pieces: string[] = [];
  let current = "";
  let size = 0;
  for (const char of line) {
    const width = encoder.encode(char).length;
    if (current && size + width > 73) {
      pieces.push(current);
      current = ` ${char}`;
      size = 1 + width;
    } else {
      current += char;
      size += width;
    }
  }
  if (current) pieces.push(current);
  return pieces.join("\r\n");
}
