import { NextResponse } from "next/server";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { prisma } from "@/lib/prisma";
import { roundFigure } from "@/lib/money";
import { CATEGORIES, SPLIT_TYPES, type CategoryName, type SplitTypeName } from "@/lib/types";
import { parseVoiceExpenseTranscript, type VoiceMemberRef } from "@/lib/voiceExpenseParser";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const {
      transcript,
      audio,
      mimeType: rawMimeType,
      currencyHint,
      userId,
      members: rawMembers,
    } = body || {};

    if (!userId || typeof userId !== "string") {
      return NextResponse.json(
        {
          ok: false,
          error: "AUTH_REQUIRED",
          message: "Please sign in with a SplitRupee Pro account to use AI voice entry.",
        },
        { status: 401 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { isPro: true },
    });

    if (!user || !user.isPro) {
      return NextResponse.json(
        {
          ok: false,
          error: "PRO_REQUIRED",
          message: "AI Voice Expense Entry is exclusively available to SplitRupee Pro members.",
        },
        { status: 403 }
      );
    }

    const cleanTranscript = typeof transcript === "string" ? transcript.trim() : "";
    const cleanAudio = typeof audio === "string" ? audio.trim() : "";

    if (!cleanTranscript && !cleanAudio) {
      return NextResponse.json(
        {
          ok: false,
          error: "MISSING_INPUT",
          message: "Please speak or record an expense description first.",
        },
        { status: 400 }
      );
    }

    const members: VoiceMemberRef[] = Array.isArray(rawMembers)
      ? rawMembers
          .filter((m: any) => m && typeof m.id === "string" && typeof m.name === "string")
          .map((m: any) => ({ id: m.id, name: m.name }))
      : [];

    const fallbackCurrency = typeof currencyHint === "string" && currencyHint.trim() ? currencyHint.trim().toUpperCase() : "INR";
    const apiKey = process.env.GEMINI_API_KEY;

    // If no API key is configured, still support deterministic local transcript parsing
    if (!apiKey) {
      if (cleanTranscript) {
        const parsedLocal = parseVoiceExpenseTranscript(cleanTranscript, {
          members,
          defaultPayerId: userId,
          defaultCurrency: fallbackCurrency,
        });
        return NextResponse.json({
          ok: true,
          source: "local-fallback",
          data: {
            ...parsedLocal,
            transcript: cleanTranscript,
          },
        });
      }
      return NextResponse.json(
        { ok: false, error: "AI_CONFIG_ERROR", message: "AI API key is not configured." },
        { status: 500 }
      );
    }

    const genAI = new GoogleGenerativeAI(apiKey);
    const candidateModels = [
      "gemini-flash-lite-latest",
      "gemini-3.5-flash",
      "gemini-flash-latest",
      "gemini-2.5-flash",
    ];

    const memberRosterText =
      members.length > 0
        ? members.map((m) => `- ${m.name} (id: "${m.id}")`).join("\n")
        : "No member roster provided.";

    const prompt = `You are a precision voice-to-expense parser for SplitRupee, an Indian & travel group expense sharing app (supports English and Hinglish).
Extract structured expense details from the user's spoken input into a strict JSON object matching:
{
  "transcript": string, // Clean transcription of what was spoken
  "title": string, // Concise expense title (e.g. "Goa Dinner", "Uber to Airport", "Monthly Wi-Fi")
  "amount": number | null, // Whole round number (no decimals) if stated, otherwise null
  "currency": string, // 3-letter code e.g. "INR", "USD", "EUR", "GBP", "NPR", "THB", "AED". Default "${fallbackCurrency}"
  "category": "Food" | "Rent" | "Travel" | "Utilities" | "Shopping" | "Entertainment" | "Miscellaneous",
  "splitType": "EQUAL" | "EXACT" | "PERCENTAGE",
  "paidById": string | null, // Matching member id from roster if payer is mentioned, else null
  "includedMemberIds": string[] | null, // Matching member ids if specific people are named ("with Rahul and Diya"), else null for everyone
  "notes": string // Short 1-line note preserving helpful context
}

GROUP MEMBERS ROSTER:
${memberRosterText}

RULES:
1. Return ONLY valid JSON.
2. Round amount to clean whole integer (decimal <= .50 rounds down, > .50 rounds up).
3. If the speaker says "split equally" or names people without exact amounts, use "EQUAL".
4. Only return member IDs that exist in the GROUP MEMBERS ROSTER above.
5. Choose the closest category from the allowed list.`;

    let base64Audio = cleanAudio;
    let audioMimeType = typeof rawMimeType === "string" && rawMimeType ? rawMimeType : "audio/webm";
    if (base64Audio.startsWith("data:")) {
      const match = base64Audio.match(/^data:([^;]+);base64,(.+)$/s);
      if (match) {
        audioMimeType = match[1];
        base64Audio = match[2];
      }
    }
    base64Audio = base64Audio.replace(/\s/g, "");

    let parsedResult: any = null;
    let lastError: any = null;

    for (const modelName of candidateModels) {
      try {
        const model = genAI.getGenerativeModel({
          model: modelName,
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.1,
          },
        });

        const parts: any[] = [prompt];
        if (cleanTranscript) {
          parts.push(`Spoken transcript: "${cleanTranscript}"`);
        }
        if (base64Audio) {
          parts.push({
            inlineData: {
              data: base64Audio,
              mimeType: audioMimeType,
            },
          });
        }

        const result = await model.generateContent(parts);
        const rawText = result.response.text().trim();
        if (rawText) {
          const parsed = JSON.parse(rawText);
          if (parsed && typeof parsed === "object") {
            parsedResult = parsed;
            break;
          }
        }
      } catch (err: any) {
        lastError = err;
        console.debug(`[AI Voice Parse] Model ${modelName} failed, trying fallback:`, err?.message || err);
      }
    }

    if (!parsedResult) {
      if (cleanTranscript) {
        const parsedLocal = parseVoiceExpenseTranscript(cleanTranscript, {
          members,
          defaultPayerId: userId,
          defaultCurrency: fallbackCurrency,
        });
        return NextResponse.json({
          ok: true,
          source: "local-fallback",
          data: {
            ...parsedLocal,
            transcript: cleanTranscript,
          },
        });
      }

      return NextResponse.json(
        {
          ok: false,
          error: "VOICE_PARSE_FAILED",
          message:
            lastError?.message?.includes("503")
              ? "AI voice service is experiencing temporary peak load. Please retry or enter manually."
              : "Could not clearly detect expense details from your voice clip. Please try again.",
        },
        { status: 422 }
      );
    }

    const validMemberIds = new Set(members.map((m) => m.id));
    const category: CategoryName = CATEGORIES.includes(parsedResult.category)
      ? parsedResult.category
      : "Miscellaneous";
    const splitType: SplitTypeName = SPLIT_TYPES.includes(parsedResult.splitType)
      ? parsedResult.splitType
      : "EQUAL";
    const currency =
      typeof parsedResult.currency === "string" && parsedResult.currency.trim()
        ? parsedResult.currency.trim().toUpperCase().slice(0, 5)
        : fallbackCurrency;

    const rawAmount = Number(parsedResult.amount);
    const amount = !isNaN(rawAmount) && rawAmount > 0 ? roundFigure(rawAmount) : null;

    const paidById =
      typeof parsedResult.paidById === "string" && validMemberIds.has(parsedResult.paidById)
        ? parsedResult.paidById
        : null;

    const includedMemberIds = Array.isArray(parsedResult.includedMemberIds)
      ? parsedResult.includedMemberIds.filter((id: any) => typeof id === "string" && validMemberIds.has(id))
      : null;

    const resolvedTranscript =
      typeof parsedResult.transcript === "string" && parsedResult.transcript.trim()
        ? parsedResult.transcript.trim()
        : cleanTranscript;

    const title =
      typeof parsedResult.title === "string" && parsedResult.title.trim()
        ? parsedResult.title.trim()
        : "Voice Expense";

    return NextResponse.json({
      ok: true,
      source: "gemini",
      data: {
        transcript: resolvedTranscript,
        title,
        amount,
        currency,
        category,
        splitType,
        paidById,
        includedMemberIds: includedMemberIds && includedMemberIds.length > 0 ? includedMemberIds : null,
        notes:
          typeof parsedResult.notes === "string" && parsedResult.notes.trim()
            ? parsedResult.notes.trim()
            : resolvedTranscript
            ? `Voice note: "${resolvedTranscript}"`
            : "",
      },
    });
  } catch (error: any) {
    console.error("[POST /api/expenses/parse-voice] Error:", error);
    return NextResponse.json(
      {
        ok: false,
        error: "INTERNAL_ERROR",
        message: error?.message || "An unexpected error occurred while parsing voice input.",
      },
      { status: 500 }
    );
  }
}
