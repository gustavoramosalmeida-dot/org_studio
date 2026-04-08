import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../../src/App.js";

describe("App collapse", () => {
  it("colapsar esconde filhos", async () => {
    const user = userEvent.setup();
    render(<App />);
    const collapseBtns = screen.getAllByLabelText(/colapsar/i);
    await user.click(collapseBtns[0]!);
    expect(screen.queryByText("Bruno")).not.toBeInTheDocument();
  });
});
