import { describe, it, expect, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../../src/App.js";

describe("App inspector toggle", () => {
  beforeEach(() => {
    localStorage.removeItem("org-studio:inspectorVisible");
  });

  it("oculta e mostra o painel Inspector no modo normal (atalho teclado)", async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(screen.getByRole("complementary", { name: /inspector/i })).toBeInTheDocument();

    await user.keyboard("{i}");
    expect(screen.queryByRole("complementary", { name: /inspector/i })).not.toBeInTheDocument();

    await user.keyboard("{i}");
    expect(screen.getByRole("complementary", { name: /inspector/i })).toBeInTheDocument();
  });
});
