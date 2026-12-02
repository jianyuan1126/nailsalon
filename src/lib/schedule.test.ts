import assert from "node:assert/strict";
import test from "node:test";
import { hasDuplicatePhone } from "./phone.ts";
import {
  appointmentMinutes,
  appointmentSpan,
  hoursProblem,
  rangesOverlap,
  scheduleProblem,
  type HoursRow,
} from "./schedule.ts";

const openDay: HoursRow = {
  weekday: 1,
  working: true,
  start: "10:00",
  end: "20:00",
  breakStart: "13:00",
  breakEnd: "14:00",
};

test("duration follows the services and never drops under 15 minutes", () => {
  assert.equal(appointmentMinutes([45, 20]), 65);
  assert.equal(appointmentMinutes([]), 15);
  assert.equal(appointmentMinutes([0, 0]), 15);
});

test("the end time is the start plus the duration, still on the same day", () => {
  const span = appointmentSpan("2026-12-02", "10:00", 45);
  assert.equal("error" in span, false);
  if (!("error" in span)) {
    assert.equal(span.startsAt, "2026-12-02T02:00:00.000Z");
    assert.equal(span.endsAt, "2026-12-02T02:45:00.000Z");
  }
  const late = appointmentSpan("2026-12-02", "23:00", 90);
  assert.equal("error" in late && late.error, "结束时间要在同一天");
});

test("the same staff cannot take two overlapping slots", () => {
  const ten = Date.parse("2026-12-02T02:00:00.000Z");
  const eleven = Date.parse("2026-12-02T03:00:00.000Z");
  const half = Date.parse("2026-12-02T02:30:00.000Z");
  const noon = Date.parse("2026-12-02T04:00:00.000Z");
  assert.equal(rangesOverlap(ten, eleven, eleven, noon), false);
  assert.equal(rangesOverlap(ten, eleven, half, noon), true);
});

test("a slot must sit inside working hours and outside break and leave", () => {
  const ok = appointmentSpan("2026-12-02", "10:00", 45);
  if ("error" in ok) throw new Error(ok.error);
  assert.equal(scheduleProblem("2026-12-02", ok.startsAt, ok.endsAt, openDay, []), null);

  const breakSlot = appointmentSpan("2026-12-02", "12:30", 60);
  if ("error" in breakSlot) throw new Error(breakSlot.error);
  assert.equal(scheduleProblem("2026-12-02", breakSlot.startsAt, breakSlot.endsAt, openDay, []), "这个时间和休息时间重叠");

  const early = appointmentSpan("2026-12-02", "09:00", 45);
  if ("error" in early) throw new Error(early.error);
  assert.equal(scheduleProblem("2026-12-02", early.startsAt, early.endsAt, openDay, []), "这个时间不在上班时间内");

  assert.match(
    scheduleProblem("2026-12-02", ok.startsAt, ok.endsAt, { ...openDay, working: false }, []) ?? "",
    /不上班/,
  );
  assert.match(
    scheduleProblem("2026-12-02", ok.startsAt, ok.endsAt, openDay, [{ startsOn: "2026-12-02", endsOn: "2026-12-03" }]) ?? "",
    /请假/,
  );
});

test("a break has to sit inside the working day", () => {
  assert.equal(hoursProblem(openDay), null);
  assert.equal(hoursProblem({ ...openDay, end: "10:00" }), "下班时间要晚于上班时间");
  assert.equal(hoursProblem({ ...openDay, breakStart: "09:30", breakEnd: "10:30" }), "休息要在上班时间里");
  assert.equal(hoursProblem({ ...openDay, working: false, start: "20:00", end: "10:00" }), null);
});

test("the same phone number cannot be saved twice", () => {
  const rows = [{ id: "a", digits: "0123456789" }];
  assert.equal(hasDuplicatePhone(rows, "0123456789"), true);
  assert.equal(hasDuplicatePhone(rows, "0123456789", "a"), false);
  assert.equal(hasDuplicatePhone(rows, ""), false);
  assert.equal(hasDuplicatePhone(rows, "0199999999"), false);
});
