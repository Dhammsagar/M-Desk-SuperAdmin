import {
  formatBytes,
  formatCount,
  formatINR,
  formatISTDate,
  formatISTDateTime,
  formatISTFull,
  formatISTTime,
  formatLakh,
  formatRelative,
  greeting,
  groupIN,
  istDayKey,
  parseINR,
  typeINR,
} from "../format";

describe("₹ en-IN formatting", () => {
  it("groups in lakhs and crores", () => {
    expect(groupIN("1")).toBe("1");
    expect(groupIN("999")).toBe("999");
    expect(groupIN("1000")).toBe("1,000");
    expect(groupIN("620000")).toBe("6,20,000");
    expect(groupIN("1234567")).toBe("12,34,567");
    expect(groupIN("112000000")).toBe("11,20,00,000");
  });

  it("formats whole rupees", () => {
    expect(formatINR(620000)).toBe("₹6,20,000");
    expect(formatINR(146500)).toBe("₹1,46,500");
    expect(formatINR(240000.6)).toBe("₹2,40,001");
    expect(formatINR(0)).toBe("₹0");
    expect(formatINR(-5000)).toBe("-₹5,000");
    expect(formatINR(null)).toBe("—");
    expect(formatINR(Number.NaN)).toBe("—");
  });

  it("compacts to lakh / crore for tiles", () => {
    expect(formatLakh(480000)).toBe("₹4.8 L");
    expect(formatLakh(1120000)).toBe("₹11.2 L");
    expect(formatLakh(500000)).toBe("₹5 L");
    expect(formatLakh(12000000)).toBe("₹1.2 Cr");
    expect(formatLakh(45000)).toBe("₹45,000");
  });

  it("counts use the same grouping", () => {
    expect(formatCount(3482)).toBe("3,482");
    expect(formatCount(168)).toBe("168");
    expect(formatCount(undefined)).toBe("—");
  });

  it("parses and live-formats typed amounts", () => {
    expect(parseINR("2,40,000")).toBe(240000);
    expect(parseINR("₹ 50000")).toBe(50000);
    expect(parseINR("")).toBeNull();
    expect(typeINR("240000")).toBe("2,40,000");
    expect(typeINR("00012a3")).toBe("123");
  });
});

describe("IST dates", () => {
  // 28 Nov 2026 04:08:12 UTC = 09:38:12 IST
  const t = "2026-11-28T04:08:12.000Z";

  it("formats in India time whatever the device zone", () => {
    expect(formatISTDate(t)).toBe("28 Nov 2026");
    expect(formatISTTime(t)).toBe("9:38 AM");
    expect(formatISTDateTime(t)).toBe("28 Nov, 09:38");
    expect(formatISTFull(t)).toBe("28 Nov 2026, 09:38:12 IST");
  });

  it("crosses midnight at IST, not UTC", () => {
    // 27 Nov 19:00 UTC is already 28 Nov 00:30 IST
    expect(istDayKey("2026-11-27T19:00:00Z")).toBe("2026-11-28");
    expect(formatISTTime("2026-11-27T19:00:00Z")).toBe("12:30 AM");
  });

  it("relative times", () => {
    const now = new Date("2026-11-28T04:12:00Z"); // 09:42 IST
    expect(formatRelative("2026-11-28T04:11:40Z", now)).toBe("just now");
    expect(formatRelative("2026-11-28T04:08:00Z", now)).toBe("4 min ago");
    expect(formatRelative("2026-11-28T01:00:00Z", now)).toBe("3 h ago");
    expect(formatRelative("2026-11-27T05:00:00Z", now)).toBe("Yesterday");
    expect(formatRelative("2026-11-25T05:00:00Z", now)).toBe("25 Nov");
    expect(formatRelative(null, now)).toBe("—");
  });

  it("greets by IST hour", () => {
    expect(greeting(new Date("2026-11-28T04:00:00Z"))).toBe("Good morning");
    expect(greeting(new Date("2026-11-28T09:00:00Z"))).toBe("Good afternoon");
    expect(greeting(new Date("2026-11-28T14:00:00Z"))).toBe("Good evening");
  });

  it("bad input shows a dash", () => {
    expect(formatISTDate("not a date")).toBe("—");
    expect(formatISTDate(undefined)).toBe("—");
  });
});

describe("sizes", () => {
  it("formats bytes", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(1468006)).toBe("1.4 MB");
    expect(formatBytes(2048)).toBe("2 KB");
  });
});
