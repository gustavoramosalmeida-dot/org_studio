import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../../src/App.js";

const snapshotWithOrphan = {
  snapshotId: "warn-demo",
  rootId: "a",
  peopleById: {
    a: { id: "a", displayName: "A" },
    b: { id: "b", displayName: "B" },
  },
  baselineManagerById: { a: null, b: "inexistente" },
};

describe("App warnings", () => {
  it("badge de warnings abre painel", async () => {
    const user = userEvent.setup();
    render(<App />);
    const fileInput = screen.getByLabelText(/importar snapshot/i);
    const file = new File([JSON.stringify(snapshotWithOrphan)], "test.json", {
      type: "application/json",
    });
    await user.upload(fileInput, file);
    const badge = await screen.findByTitle("Warnings");
    expect(badge).toHaveTextContent("⚠");
    await user.click(badge);
    expect(screen.getByText(/ORPHAN_MANAGER|managerId inexistente/i)).toBeInTheDocument();
  });
});
