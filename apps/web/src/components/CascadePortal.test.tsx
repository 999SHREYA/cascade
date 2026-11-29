import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { CascadePortal } from "./CascadePortal";

describe("CascadePortal login", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/api/health")) {
          return new Response(JSON.stringify({ database: "up", redis: "up" }), { status: 200 });
        }
        if (url.includes("/api/auth/refresh")) {
          return new Response(JSON.stringify({ message: "Missing refresh token" }), { status: 401 });
        }
        return new Response(JSON.stringify({ message: "not found" }), { status: 404 });
      }),
    );
  });

  it("renders the login form with seed credentials", async () => {
    render(<CascadePortal />);
    expect(await screen.findByRole("button", { name: /sign in/i })).toBeInTheDocument();
    expect(screen.getByDisplayValue("lead@cascade.dev")).toBeInTheDocument();
    expect(screen.getByText(/DB: up/i)).toBeInTheDocument();
  });
});
