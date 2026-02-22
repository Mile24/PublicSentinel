import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LoginPage } from "../components/LoginPage";

describe("LoginPage", () => {
  it("submits login form", () => {
    const onLogin = vi.fn().mockResolvedValue(undefined);
    const onRegister = vi.fn().mockResolvedValue(undefined);

    render(<LoginPage onLogin={onLogin} onRegister={onRegister} />);

    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "user@test.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "Secret@123" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign In" }));

    expect(onLogin).toHaveBeenCalledWith("user@test.com", "Secret@123");
  });

  it("switches to register and submits", () => {
    const onLogin = vi.fn().mockResolvedValue(undefined);
    const onRegister = vi.fn().mockResolvedValue(undefined);

    render(<LoginPage onLogin={onLogin} onRegister={onRegister} />);

    fireEvent.click(screen.getByRole("button", { name: "Register" }));

    fireEvent.change(screen.getByLabelText("Full Name"), { target: { value: "Jane User" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "jane@test.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "Secret@123" } });
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    expect(onRegister).toHaveBeenCalledWith("Jane User", "jane@test.com", "Secret@123");
  });
});
