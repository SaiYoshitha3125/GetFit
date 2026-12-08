import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SegmentedProteinBar } from "../components/dashboard/SegmentedProteinBar";

describe("SegmentedProteinBar", () => {
  it("renders one segment per 10g of protein goal and shows grams remaining", () => {
    render(<SegmentedProteinBar currentG={85} goalG={150} />);

    const segments = screen.getAllByTestId("protein-segment");
    expect(segments).toHaveLength(15);
    expect(screen.getByText("85g")).toBeInTheDocument();
    expect(screen.getByText("65g left")).toBeInTheDocument();
  });

  it("shows Goal Hit state when protein meets or exceeds target", () => {
    render(<SegmentedProteinBar currentG={162} goalG={150} />);

    expect(screen.getByText("Goal Hit!")).toBeInTheDocument();
    expect(screen.getByText(/\+12g over/)).toBeInTheDocument();
  });
});
