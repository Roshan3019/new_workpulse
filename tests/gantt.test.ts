import { describe, expect, it } from "vitest";
import { axisRangeForDays, clippedRange, positionPct, widthPct } from "@/features/calendar/gantt-layout";

const axis = { start: 540, end: 1260 }; // 9:00 AM – 9:00 PM

describe("gantt layout", () => {
  it("covers everyone's working hours snapped to whole hours", () => {
    expect(axisRangeForDays([
      { workStart: "09:00", workEnd: "18:00" },
      { workStart: "12:00", workEnd: "21:00" },
      { workStart: "10:30", workEnd: "19:45" },
    ])).toEqual({ start: 540, end: 1260 });
  });

  it("falls back to 9–6 when there are no people", () => {
    expect(axisRangeForDays([])).toEqual({ start: 540, end: 1080 });
  });

  it("positions bars by actual start/end minutes", () => {
    expect(positionPct(540, axis)).toBe(0);
    expect(positionPct(1260, axis)).toBe(100);
    expect(positionPct(900, axis)).toBeCloseTo(50);
    expect(widthPct([600, 780], axis)).toBeCloseTo(25); // 10:00–13:00 = quarter of 9–21
  });

  it("clips bars to the visible axis", () => {
    expect(clippedRange(0, 600, axis)).toEqual([540, 600]);
    expect(clippedRange(1200, 1439, axis)).toEqual([1200, 1260]);
    expect(clippedRange(1260, 1400, axis)).toBeNull();
    expect(clippedRange(0, 540, axis)).toBeNull();
  });

  it("widens the axis to cover out-of-hours bookings so they are not dropped", () => {
    const axis = axisRangeForDays(
      [{ workStart: "10:00", workEnd: "19:00" }],
      [{ startMin: 120, endMin: 240 }] // 02:00–04:00
    );
    expect(axis).toEqual({ start: 120, end: 1140 });
    expect(clippedRange(120, 240, axis)).not.toBeNull();
  });
});

import { outsideHours } from "@/features/calendar/gantt-layout";

describe("outsideHours (Fix 2 shading)", () => {
  it("shades the time before and after working hours on the shared axis", () => {
    expect(outsideHours([600, 1080], axis)).toEqual([[540, 600], [1080, 1260]]);
  });
  it("shades nothing when working hours cover the whole axis", () => {
    expect(outsideHours([540, 1260], axis)).toEqual([]);
  });
  it("shades the whole axis on a day the person does not work", () => {
    expect(outsideHours(null, axis)).toEqual([[540, 1260]]);
  });
});
