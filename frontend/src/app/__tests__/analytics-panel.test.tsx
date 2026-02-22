import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AnalyticsPanel } from "../components/AnalyticsPanel";
import type { Report } from "../types/domain";

const sampleReports: Report[] = [
  {
    _id: "1",
    userId: "u1",
    mediaURL: "/uploads/r1.jpg",
    description: "Signal violation",
    location: { lat: 10, lng: 20 },
    violationType: "signal_violation",
    status: "accepted",
    aiConfidenceScore: 0.9,
    createdAt: new Date().toISOString()
  },
  {
    _id: "2",
    userId: "u1",
    mediaURL: "/uploads/r2.jpg",
    description: "Parking violation",
    location: { lat: 10, lng: 20 },
    violationType: "parking_violation",
    status: "pending",
    aiConfidenceScore: 0.8,
    createdAt: new Date().toISOString()
  }
];

describe("AnalyticsPanel", () => {
  it("renders chart sections", () => {
    render(<AnalyticsPanel reports={sampleReports} title="Citizen" />);

    expect(screen.getByText("Citizen - Status Breakdown")).toBeInTheDocument();
    expect(screen.getByText("Citizen - Violation Types")).toBeInTheDocument();
    expect(screen.getByText("signal_violation")).toBeInTheDocument();
    expect(screen.getByText("parking_violation")).toBeInTheDocument();
  });
});
