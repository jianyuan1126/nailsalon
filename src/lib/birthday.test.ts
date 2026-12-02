import assert from "node:assert/strict";
import test from "node:test";
import { daysUntilBirthday, reminderYear, shouldNotifyBirthday } from "./birthday.ts";

test("birthday today is notified", () => {
  assert.equal(daysUntilBirthday(12, 2, "2026-12-02"), 0);
  assert.equal(shouldNotifyBirthday(12, 2, "2026-12-02"), true);
});

test("birthday 30 days out is notified and 31 is not", () => {
  assert.equal(daysUntilBirthday(1, 1, "2026-12-02"), 30);
  assert.equal(shouldNotifyBirthday(1, 1, "2026-12-02"), true);
  assert.equal(daysUntilBirthday(1, 2, "2026-12-02"), 31);
  assert.equal(shouldNotifyBirthday(1, 2, "2026-12-02"), false);
});

test("a birthday that already passed waits until next year", () => {
  assert.equal(daysUntilBirthday(12, 1, "2026-12-02"), 364);
  assert.equal(shouldNotifyBirthday(12, 1, "2026-12-02"), false);
});

test("a reminder uses this year's birthday until the day has passed", () => {
  assert.equal(reminderYear(12, 20, "2026-12-02"), 2026);
  assert.equal(reminderYear(12, 2, "2026-12-02"), 2026);
  assert.equal(reminderYear(1, 1, "2026-12-02"), 2027);
  assert.equal(reminderYear(12, 1, "2026-12-02"), 2027);
});

test("Feb 29 is celebrated on Feb 28 in a non-leap year", () => {
  assert.equal(daysUntilBirthday(2, 29, "2027-02-28"), 0);
  assert.equal(daysUntilBirthday(2, 29, "2028-02-28"), 1);
});
