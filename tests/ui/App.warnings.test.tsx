import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import type { Snapshot } from "../../src/domain/snapshot.js";
import App from "../../src/App.js";

const snapshotWithOrphan = {
  snapshotId: "warn-demo",
  rootId: "a",
  peopleById: {
    a: { id: "a", displayName: "A" },
    b: { id: "b", displayName: "B" },
  },
  baselineManagerById: { a: null, b: "inexistente" },
} satisfies Snapshot;

vi.mock("../../src/lib/fetchGraphSnapshot.js", () => ({
  fetchGraphSnapshot: vi.fn(),
}));

import { fetchGraphSnapshot } from "../../src/lib/fetchGraphSnapshot.js";

describe("App warnings", () => {
  beforeEach(() => {
    localStorage.removeItem("org-studio:graphRootEmail");
    localStorage.removeItem("org-studio:inspectorVisible");
    vi.mocked(fetchGraphSnapshot).mockReset();
    vi.mocked(fetchGraphSnapshot).mockImplementation(async () => snapshotWithOrphan);
  });

  it(
    "badge de warnings abre painel",
    async () => {
      const user = userEvent.setup();
      render(<App />);
      const input = screen.getByRole("textbox", { name: /email raiz/i });
      await user.clear(input);
      await user.type(input, "user@company.com");
      await user.click(screen.getByRole("button", { name: /atualizar do graph/i }));

      await waitFor(() => expect(vi.mocked(fetchGraphSnapshot)).toHaveBeenCalled());

      const badge = await screen.findByTitle("Warnings");
      expect(badge).toHaveTextContent("⚠");
      await user.click(badge);
      expect(screen.getByText(/ORPHAN_MANAGER|managerId inexistente/i)).toBeInTheDocument();
    },
    15_000
  );
});
