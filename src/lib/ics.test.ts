import assert from "node:assert/strict";
import test from "node:test";
import { buildCalendar, dateStamp, kualaStamp } from "./ics.ts";

test("calendar stamps stay in Kuala Lumpur time", () => {
  assert.equal(kualaStamp("2026-12-02T02:00:00.000Z"), "20261202T100000");
  assert.equal(dateStamp("2026-12-10"), "20261210");
});

test("an appointment carries a reminder and folded text", () => {
  const body = buildCalendar([
    {
      uid: "appt-1@kitro",
      summary: "Yuki, 测试顾客",
      description: "Mani",
      start: "20261202T100000",
      end: "20261202T104500",
      allDay: false,
      alarmMinutes: 30,
    },
  ]);
  assert.match(body, /DTSTART;TZID=Asia\/Kuala_Lumpur:20261202T100000/);
  assert.match(body, /TRIGGER:-PT30M/);
  assert.match(body, /Yuki\\, 测试顾客/);
  assert.match(body, /\r\n/);
});

test("leave is an all-day event and can stay quiet", () => {
  const body = buildCalendar([
    {
      uid: "leave-1@kitro",
      summary: "Yvonne 休假",
      description: "",
      start: "2026-12-10",
      end: "2026-12-11",
      allDay: true,
      alarmMinutes: 0,
    },
  ]);
  assert.match(body, /DTSTART;VALUE=DATE:20261210/);
  assert.match(body, /DTEND;VALUE=DATE:20261211/);
  assert.equal(body.includes("VALARM"), false);
});
