import { describe, expect, it } from "vitest";
import { statusLabel, trustTier } from "../types/domain";

describe("domain helpers", () => {
  it("maps report status labels", () => {
    expect(statusLabel("pending")).toBe("Pending");
    expect(statusLabel("accepted")).toBe("Approved");
    expect(statusLabel("rejected")).toBe("Rejected");
    expect(statusLabel("more_info")).toBe("In Review");
  });

  it("derives trust tiers", () => {
    expect(trustTier(0)).toBe("New");
    expect(trustTier(2)).toBe("Building");
    expect(trustTier(5)).toBe("Good");
    expect(trustTier(9)).toBe("Excellent");
  });
});
