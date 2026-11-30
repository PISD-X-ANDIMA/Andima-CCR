import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("CalendarModal and DatePicker adapt locale to active language", () => {
  const content = readFileSync("components/CalendarModal.tsx", "utf8");

  // Must import useLanguage
  assert.match(content, /useLanguage/, "CalendarModal must import useLanguage");

  // DatePicker must format date dynamically based on language, not hardcoded 'id-ID'
  assert.match(
    content,
    /language === "id" \? "id-ID" : "en-US"/,
    "DatePicker must format using active language locale"
  );

  // PeriodRangeCalendarModal must format month dynamically based on language, not hardcoded 'en-US'
  assert.match(
    content,
    /language === "id" \? "id-ID" : "en-US"/,
    "PeriodRangeCalendarModal must format using active language locale"
  );

  // Calendar month names and day names should support Indonesian translation
  assert.match(
    content,
    /Januari|Mei|Agustus|Desember|Minggu|Senin/,
    "Calendar grid must provide Indonesian month and day names"
  );
});
