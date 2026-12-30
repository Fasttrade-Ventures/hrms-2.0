import { beforeEach, describe, expect, it, vi } from "vitest";

const send = vi.hoisted(() => vi.fn());
const provision = vi.hoisted(() => vi.fn());

vi.mock("@hrms/platform", async (original) => ({
  ...(await original<typeof import("@hrms/platform")>()),
  isSaasMode: () => true,
  sendSignupConfirmationEmail: send,
}));
vi.mock("@/lib/platform/provision-tenant", () => ({ provisionTenant: provision }));
vi.mock("@/lib/billing/subscriptions", () => ({ createSubscriptionOnRegister: vi.fn() }));
vi.mock("@/lib/audit/log-auth-event", () => ({ logAuthEvent: vi.fn() }));
vi.mock("@/lib/auth/organization-context", () => ({ setActiveOrganizationCookie: vi.fn() }));
vi.mock("@/lib/auth/client-ip", () => ({
  getClientIp: async () => "203.0.113.1",
  clientIpFromForwarded: () => "203.0.113.1",
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { signInWithPassword: async () => ({ data: { user: { id: "user-1" } }, error: null }) },
  }),
}));

import { buildSignupConfirmationEmail } from "../../packages/platform/src/mail/signup-confirmation";
import { confirmSignupAction, requestSignupAction } from "@/app/(auth)/auth/register/actions";
import { POST } from "@/app/api/register/route";
import { createSignupToken, readSignupToken, type SignupDetails } from "@/lib/auth/signup-token";
import { clearRateLimitStore } from "@/lib/rate-limit";

const details: SignupDetails = {
  company: "Kedai Maju",
  fullName: "Aina Rahman",
  email: "aina@example.com",
  planTier: "core",
  billingInterval: "year",
};

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

function linkToken(): string {
  return new URL(send.mock.calls[0]![0].confirmationLink).searchParams.get("token")!;
}

beforeEach(() => {
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-secret");
  vi.useRealTimers();
  clearRateLimitStore();
  send.mockReset().mockResolvedValue({ sent: true });
  provision.mockReset().mockResolvedValue({ organizationId: "org-1", slug: "kedai-maju" });
});

describe("signup token", () => {
  it("round-trips the details and hides them in the link", () => {
    const token = createSignupToken(details);
    expect(readSignupToken(token)).toEqual(details);
    expect(Buffer.from(token, "base64url").toString("latin1")).not.toContain("aina");
  });

  it("rejects expired, altered and malformed tokens", () => {
    const token = createSignupToken(details, 0);
    expect(readSignupToken(token, 24 * 3_600_000 - 1)).toEqual(details);
    expect(readSignupToken(token, 24 * 3_600_000)).toBeNull();

    const bytes = Buffer.from(createSignupToken(details), "base64url");
    bytes[bytes.length - 1]! ^= 1;
    expect(readSignupToken(bytes.toString("base64url"))).toBeNull();
    expect(readSignupToken("")).toBeNull();
    expect(readSignupToken("abc")).toBeNull();
  });

  it("rejects a token made with another key", () => {
    const token = createSignupToken(details);
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "other-secret");
    expect(readSignupToken(token)).toBeNull();
  });
});

describe("company signup", () => {
  it("creates nothing until the emailed link is used", async () => {
    const state = await requestSignupAction({}, form(details));
    expect(state).toEqual({ sent: true, details });
    expect(send.mock.calls[0]![0].to).toBe(details.email);
    expect(provision).not.toHaveBeenCalled();

    await confirmSignupAction({}, form({ token: linkToken(), password: "password123" })).catch(() => {});
    expect(provision).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ company: details.company, email: details.email, productTier: "core" }),
    );
  });

  it("does not create a company through the public API", async () => {
    const response = await POST(
      new Request("http://localhost/api/register", {
        method: "POST",
        body: JSON.stringify({ ...details, password: "password123" }),
      }),
    );
    expect(response.status).toBe(202);
    expect(send).toHaveBeenCalledTimes(1);
    expect(provision).not.toHaveBeenCalled();
  });

  it("refuses to create a company without a valid link", async () => {
    const state = await confirmSignupAction({}, form({ token: "made-up", password: "password123" }));
    expect(state.error).toMatch(/expired/);
    expect(provision).not.toHaveBeenCalled();
  });

  it("points to sign in when the email already has an account", async () => {
    provision.mockRejectedValue(new Error("A user with this email address has already been registered"));
    const state = await confirmSignupAction(
      {},
      form({ token: createSignupToken(details), password: "password123" }),
    );
    expect(state.accountExists).toBe(true);
  });

  it("sends at most 3 links an hour to one address", async () => {
    vi.useFakeTimers();
    for (let i = 0; i < 4; i += 1) {
      await requestSignupAction({}, form(details));
      vi.advanceTimersByTime(20_000);
    }
    expect(send).toHaveBeenCalledTimes(3);
  });

  it("reports a failed email and keeps what was typed", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    send.mockResolvedValue({ sent: false, reason: "request_failed", detail: "down" });
    const state = await requestSignupAction({}, form(details));
    expect(state.sent).toBeUndefined();
    expect(state.error).toMatch(/couldn't send/);
    expect(state.details).toEqual(details);
  });
});

describe("signup email", () => {
  it("contains the link and expiry", () => {
    const email = buildSignupConfirmationEmail({ confirmationLink: "https://hr.test/c?token=t", validHours: 24 });
    expect(email.text).toContain("https://hr.test/c?token=t");
    expect(email.html).toContain('href="https://hr.test/c?token=t"');
    expect(email.text).toContain("24 hours");
  });
});
