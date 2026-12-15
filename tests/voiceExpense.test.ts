import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { parseVoiceExpenseTranscript } from "@/lib/voiceExpenseParser";

const { mockPrisma, mockGenerateContent } = vi.hoisted(() => ({
  mockPrisma: {
    user: {
      findUnique: vi.fn(),
    },
  },
  mockGenerateContent: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: mockPrisma,
}));

vi.mock("@google/generative-ai", () => ({
  GoogleGenerativeAI: vi.fn().mockImplementation(() => ({
    getGenerativeModel: vi.fn().mockReturnValue({
      generateContent: mockGenerateContent,
    }),
  })),
}));

import { POST as parseVoicePost } from "@/app/api/expenses/parse-voice/route";

const SAMPLE_MEMBERS = [
  { id: "u1", name: "Aarav Sharma" },
  { id: "u2", name: "Rahul Verma" },
  { id: "u3", name: "Diya Patel" },
];

describe("Voice Expense Parser (lib/voiceExpenseParser.ts)", () => {
  it("extracts amount, title, category, and subset participants from natural English", () => {
    const parsed = parseVoiceExpenseTranscript(
      "Paid 1200 for Goa dinner with Rahul and Diya equally",
      { members: SAMPLE_MEMBERS, defaultPayerId: "u1", defaultCurrency: "INR" }
    );

    expect(parsed.amount).toBe(1200);
    expect(parsed.currency).toBe("INR");
    expect(parsed.category).toBe("Food");
    expect(parsed.splitType).toBe("EQUAL");
    expect(parsed.title.toLowerCase()).toContain("goa dinner");
    expect(parsed.includedMemberIds).toEqual(expect.arrayContaining(["u2", "u3"]));
    expect(parsed.confidence).toBe("high");
  });

  it("identifies payer and travel category from Hinglish phrasing", () => {
    const parsed = parseVoiceExpenseTranscript("Rahul ne 650 diya Uber cab ka", {
      members: SAMPLE_MEMBERS,
      defaultPayerId: "u1",
    });

    expect(parsed.amount).toBe(650);
    expect(parsed.category).toBe("Travel");
    expect(parsed.paidById).toBe("u2");
  });

  it("detects foreign currency and percentage split mode", () => {
    const parsed = parseVoiceExpenseTranscript(
      "Split $45 hotel stay by percentage",
      { members: SAMPLE_MEMBERS, defaultPayerId: "u1", defaultCurrency: "INR" }
    );

    expect(parsed.amount).toBe(45);
    expect(parsed.currency).toBe("USD");
    expect(parsed.category).toBe("Rent");
    expect(parsed.splitType).toBe("PERCENTAGE");
  });
});

describe("POST /api/expenses/parse-voice (Pro-gated Hybrid Endpoint)", () => {
  const originalGeminiKey = process.env.GEMINI_API_KEY;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    if (originalGeminiKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = originalGeminiKey;
    }
  });

  it("returns 401 when userId is missing", async () => {
    const req = new Request("http://localhost/api/expenses/parse-voice", {
      method: "POST",
      body: JSON.stringify({ transcript: "Paid 500 for lunch" }),
    });
    const res = await parseVoicePost(req);
    const json = await res.json();
    expect(res.status).toBe(401);
    expect(json.error).toBe("AUTH_REQUIRED");
  });

  it("returns 403 PRO_REQUIRED for non-Pro users", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ isPro: false });

    const req = new Request("http://localhost/api/expenses/parse-voice", {
      method: "POST",
      body: JSON.stringify({ userId: "u1", transcript: "Paid 500 for lunch" }),
    });
    const res = await parseVoicePost(req);
    const json = await res.json();
    expect(res.status).toBe(403);
    expect(json.error).toBe("PRO_REQUIRED");
  });

  it("returns 400 when neither transcript nor audio is provided", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ isPro: true });

    const req = new Request("http://localhost/api/expenses/parse-voice", {
      method: "POST",
      body: JSON.stringify({ userId: "u1", transcript: "   " }),
    });
    const res = await parseVoicePost(req);
    const json = await res.json();
    expect(res.status).toBe(400);
    expect(json.error).toBe("MISSING_INPUT");
  });

  it("falls back to local parser cleanly for Pro users when GEMINI_API_KEY is missing", async () => {
    delete process.env.GEMINI_API_KEY;
    mockPrisma.user.findUnique.mockResolvedValue({ isPro: true });

    const req = new Request("http://localhost/api/expenses/parse-voice", {
      method: "POST",
      body: JSON.stringify({
        userId: "u1",
        transcript: "Paid 900 for WiFi bill",
        members: SAMPLE_MEMBERS,
      }),
    });
    const res = await parseVoicePost(req);
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.ok).toBe(true);
    expect(json.source).toBe("local-fallback");
    expect(json.data.amount).toBe(900);
    expect(json.data.category).toBe("Utilities");
  });

  it("parses and sanitizes Gemini output for Pro users when GEMINI_API_KEY is set", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    mockPrisma.user.findUnique.mockResolvedValue({ isPro: true });
    mockGenerateContent.mockResolvedValue({
      response: {
        text: () =>
          JSON.stringify({
            transcript: "Paid 1499.7 for Anjuna dinner with Rahul",
            title: "Anjuna Dinner",
            amount: 1499.7,
            currency: "inr",
            category: "Food",
            splitType: "EQUAL",
            paidById: "u1",
            includedMemberIds: ["u1", "u2", "nonexistent-id"],
            notes: "Dinner at Anjuna",
          }),
      },
    });

    const req = new Request("http://localhost/api/expenses/parse-voice", {
      method: "POST",
      body: JSON.stringify({
        userId: "u1",
        transcript: "Paid 1499.7 for Anjuna dinner with Rahul",
        members: SAMPLE_MEMBERS,
      }),
    });
    const res = await parseVoicePost(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.ok).toBe(true);
    expect(json.source).toBe("gemini");
    expect(json.data.title).toBe("Anjuna Dinner");
    expect(json.data.amount).toBe(1500);
    expect(json.data.currency).toBe("INR");
    expect(json.data.category).toBe("Food");
    expect(json.data.includedMemberIds).toEqual(["u1", "u2"]);
  });
});
