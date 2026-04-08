import { describe, it, expect } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../../src/App.js";

describe("App search", () => {
  it("buscar mostra contador e destaca resultados", async () => {
    const user = userEvent.setup();
    render(<App />);
    const input = screen.getByPlaceholderText(/buscar por nome/i);
    await user.type(input, "Ricardo");
    expect(screen.getByText(/1 resultado/)).toBeInTheDocument();
    const header = screen.getByRole("banner");
    expect(within(header).getByRole("button", { name: "Ir para" })).toBeInTheDocument();
  });
});
