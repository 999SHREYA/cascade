import { describe, expect, it, vi } from "vitest";
import { apiFetch, parseResponse } from "./api";

describe("parseResponse", () => {
  it("returns JSON on success", async () => {
    const res = new Response(JSON.stringify({ ok: true }), { status: 200 });
    await expect(parseResponse<{ ok: boolean }>(res)).resolves.toEqual({ ok: true });
  });

  it("throws API message on failure", async () => {
    const res = new Response(JSON.stringify({ message: "Invalid credentials" }), { status: 401 });
    await expect(parseResponse(res)).rejects.toThrow("Invalid credentials");
  });
});

describe("apiFetch", () => {
  it("attaches bearer token and credentials", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ id: "u1" }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await apiFetch("/api/auth/me", { token: "abc" });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.credentials).toBe("include");
    expect(new Headers(init.headers).get("Authorization")).toBe("Bearer abc");
    vi.unstubAllGlobals();
  });
});
