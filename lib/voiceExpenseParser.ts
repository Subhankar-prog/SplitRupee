import { CATEGORIES, type CategoryName, type SplitTypeName } from "@/lib/types";
import { roundFigure } from "@/lib/money";

export interface VoiceMemberRef {
  id: string;
  name: string;
}

export interface ParsedVoiceExpense {
  title: string;
  amount: number | null;
  currency: string;
  category: CategoryName;
  paidById: string | null;
  splitType: SplitTypeName;
  includedMemberIds: string[] | null;
  notes: string;
  confidence: "high" | "medium" | "low";
}

const CATEGORY_KEYWORDS: Array<{ category: CategoryName; words: string[] }> = [
  {
    category: "Travel",
    words: [
      "uber",
      "ola",
      "rapido",
      "cab",
      "taxi",
      "auto",
      "rickshaw",
      "bus",
      "train",
      "metro",
      "flight",
      "airline",
      "ticket",
      "petrol",
      "diesel",
      "fuel",
      "toll",
      "parking",
      "ferry",
      "bike",
      "scooter",
      "rental",
    ],
  },
  {
    category: "Rent",
    words: [
      "rent",
      "lease",
      "flat",
      "apartment",
      "pg",
      "hostel",
      "hotel",
      "stay",
      "room",
      "villa",
      "airbnb",
      "homestay",
      "deposit",
      "maintenance",
    ],
  },
  {
    category: "Utilities",
    words: [
      "wifi",
      "wi-fi",
      "internet",
      "broadband",
      "electricity",
      "power",
      "water",
      "gas",
      "cylinder",
      "recharge",
      "mobile",
      "phone",
      "maid",
      "cook",
      "housekeeper",
      "laundry",
      "utility",
      "utilities",
    ],
  },
  {
    category: "Food",
    words: [
      "food",
      "dinner",
      "lunch",
      "breakfast",
      "brunch",
      "snacks",
      "snack",
      "coffee",
      "tea",
      "chai",
      "cafe",
      "restaurant",
      "dhaba",
      "biryani",
      "pizza",
      "burger",
      "swiggy",
      "zomato",
      "meal",
      "meals",
      "drinks",
      "water bottle",
      "ice cream",
      "dessert",
    ],
  },
  {
    category: "Shopping",
    words: [
      "shopping",
      "shop",
      "groceries",
      "grocery",
      "mart",
      "supermarket",
      "mall",
      "clothes",
      "shirt",
      "shoes",
      "amazon",
      "flipkart",
      "blinkit",
      "zepto",
      "instamart",
      "store",
    ],
  },
  {
    category: "Entertainment",
    words: [
      "movie",
      "cinema",
      "pvr",
      "inox",
      "netflix",
      "spotify",
      "ott",
      "concert",
      "show",
      "game",
      "bowling",
      "club",
      "pub",
      "bar",
      "party",
      "museum",
      "park",
    ],
  },
];

function detectCurrency(text: string, fallback = "INR"): string {
  const lower = text.toLowerCase();
  if (/(₹|\brs\.?\b|\brupees?\b|\binr\b)/i.test(lower)) return "INR";
  if (/(\$|usd|\bdollars?\b)/i.test(lower)) return "USD";
  if (/(€|eur|\beuros?\b)/i.test(lower)) return "EUR";
  if (/(£|gbp|\bpounds?\b)/i.test(lower)) return "GBP";
  if (/(\bnpr\b|रू)/i.test(lower)) return "NPR";
  if (/(\bthb\b|฿|\bbaht\b)/i.test(lower)) return "THB";
  if (/(\baed\b|\bdirhams?\b)/i.test(lower)) return "AED";
  return fallback || "INR";
}

function extractAmount(text: string): number | null {
  // Prefer amounts near currency markers or standalone numbers (ignoring percentages)
  const sanitized = text.replace(/\b\d+(?:\.\d+)?\s*(%|percent|percentage)\b/gi, " ");
  const currencyMatch = sanitized.match(
    /(?:₹|rs\.?|inr|\$|usd|€|eur|£|gbp|npr|thb|aed)\s*([\d,]+(?:\.\d{1,2})?)/i
  );
  if (currencyMatch) {
    const num = parseFloat(currencyMatch[1].replace(/,/g, ""));
    if (!isNaN(num) && num > 0) return roundFigure(num);
  }

  const trailingCurrencyMatch = sanitized.match(
    /([\d,]+(?:\.\d{1,2})?)\s*(?:rupees?|rs\.?|inr|dollars?|usd|euros?|eur|pounds?|gbp|npr|thb|aed)\b/i
  );
  if (trailingCurrencyMatch) {
    const num = parseFloat(trailingCurrencyMatch[1].replace(/,/g, ""));
    if (!isNaN(num) && num > 0) return roundFigure(num);
  }

  const plainMatches = sanitized.match(/\b(\d{1,7}(?:,\d{2,3})*(?:\.\d{1,2})?)\b/g);
  if (plainMatches && plainMatches.length > 0) {
    for (const raw of plainMatches) {
      const num = parseFloat(raw.replace(/,/g, ""));
      if (!isNaN(num) && num > 0) return roundFigure(num);
    }
  }
  return null;
}

function detectCategory(text: string): CategoryName {
  const lower = text.toLowerCase();
  for (const entry of CATEGORY_KEYWORDS) {
    for (const word of entry.words) {
      const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (new RegExp(`\\b${escaped}\\b`, "i").test(lower)) {
        return entry.category;
      }
    }
  }
  return CATEGORIES.includes("Miscellaneous") ? "Miscellaneous" : "Food";
}

function detectSplitType(text: string): SplitTypeName {
  const lower = text.toLowerCase();
  if (/\b(percent|percentage|%)\b/i.test(lower)) return "PERCENTAGE";
  if (/\b(exact|unequal|custom amount)\b/i.test(lower)) return "EXACT";
  return "EQUAL";
}

function matchMemberByText(segment: string, members: VoiceMemberRef[]): VoiceMemberRef | null {
  const lowerSeg = segment.toLowerCase().trim();
  if (!lowerSeg) return null;

  // Check full name first, then first name
  for (const m of members) {
    const full = m.name.toLowerCase().trim();
    if (full && new RegExp(`\\b${full.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(lowerSeg)) {
      return m;
    }
  }
  for (const m of members) {
    const first = m.name.toLowerCase().trim().split(/\s+/)[0];
    if (first && first.length >= 2 && new RegExp(`\\b${first.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(lowerSeg)) {
      return m;
    }
  }
  return null;
}

function extractPayerAndParticipants(
  text: string,
  members: VoiceMemberRef[]
): { paidById: string | null; includedMemberIds: string[] | null } {
  if (members.length === 0) return { paidById: null, includedMemberIds: null };

  let paidById: string | null = null;
  const paidByPattern = text.match(/\bpaid\s+by\s+([a-z][a-z\s]{1,30}?)(?=\s+(?:for|on|with|between|and\s+\d|$))/i);
  if (paidByPattern) {
    paidById = matchMemberByText(paidByPattern[1], members)?.id || null;
  }

  if (!paidById) {
    // e.g. "Rahul paid 800" or "Rahul ne 800 diya"
    const leadingPayer = text.match(/^([a-z][a-z\s]{1,25}?)\s+(?:paid|spent|gave|ne)\b/i);
    if (leadingPayer) {
      paidById = matchMemberByText(leadingPayer[1], members)?.id || null;
    }
  }

  // Match all mentioned members in the transcript for inclusion
  const lower = text.toLowerCase();
  const mentionedIds: string[] = [];
  for (const m of members) {
    const full = m.name.toLowerCase().trim();
    const first = full.split(/\s+/)[0];
    const hasFull = full && new RegExp(`\\b${full.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(lower);
    const hasFirst =
      first && first.length >= 2 && new RegExp(`\\b${first.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(lower);
    if (hasFull || hasFirst) {
      mentionedIds.push(m.id);
    }
  }

  // Only restrict included members when explicit group-scoping prepositions or 2+ names appear
  const hasExplicitSubsetCue = /\b(with|between|split\s+with|for\s+me\s+and|only)\b/i.test(lower);
  let includedMemberIds: string[] | null = null;
  if (mentionedIds.length > 0 && (hasExplicitSubsetCue || mentionedIds.length >= 2)) {
    const set = new Set(mentionedIds);
    if (paidById) set.add(paidById);
    includedMemberIds = Array.from(set);
  }

  return { paidById, includedMemberIds };
}

function extractTitle(text: string, members: VoiceMemberRef[]): string {
  let cleaned = text
    .replace(/\b(add|create|log|record|new)\s+(an?\s+)?expense\b/gi, " ")
    .replace(/\b(i|we)\s+(paid|spent|split|shared)\b/gi, " ")
    .replace(/\bpaid\s+by\s+[a-z][a-z\s]{1,25}?\b/gi, " ")
    .replace(/\b(split|divide|share)\s+(it\s+)?(equally|evenly|by\s+percentage|by\s+percent|exact(?:ly)?)\b/gi, " ")
    .replace(/\b(equally|evenly|exact\s+amounts?)\b/gi, " ")
    .replace(/(?:₹|rs\.?|inr|\$|usd|€|eur|£|gbp|npr|thb|aed)\s*[\d,]+(?:\.\d{1,2})?/gi, " ")
    .replace(/[\d,]+(?:\.\d{1,2})?\s*(?:rupees?|rs\.?|inr|dollars?|usd|euros?|eur|pounds?|gbp|npr|thb|aed)/gi, " ")
    .replace(/\b\d{1,7}(?:,\d{2,3})*(?:\.\d{1,2})?\b/g, " ")
    .replace(/\b(with|between|among)\s+[a-z][a-z\s,&]{1,50}$/gi, " ")
    .replace(/\b(paid|spent|for|on|the|ka|ki|ke|ne|diya)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

  // Strip standalone member names from the generated title if other words remain
  for (const m of members) {
    const first = m.name.trim().split(/\s+/)[0];
    if (first && first.length >= 2) {
      const next = cleaned.replace(new RegExp(`\\b${first.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi"), " ").replace(/\s+/g, " ").trim();
      if (next.length >= 2) cleaned = next;
    }
  }

  cleaned = cleaned.replace(/^[,.\-–—\s]+|[,.\-–—\s]+$/g, "").trim();
  if (!cleaned) return "";
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

export function parseVoiceExpenseTranscript(
  rawTranscript: string,
  options?: {
    members?: VoiceMemberRef[];
    defaultPayerId?: string;
    defaultCurrency?: string;
  }
): ParsedVoiceExpense {
  const transcript = (rawTranscript || "").trim();
  const members = options?.members || [];
  const amount = extractAmount(transcript);
  const currency = detectCurrency(transcript, options?.defaultCurrency || "INR");
  const category = detectCategory(transcript);
  const splitType = detectSplitType(transcript);
  const { paidById, includedMemberIds } = extractPayerAndParticipants(transcript, members);
  const title = extractTitle(transcript, members) || (category !== "Miscellaneous" ? `${category} Expense` : "Voice Expense");

  const confidence: ParsedVoiceExpense["confidence"] =
    amount !== null && title.length >= 2
      ? "high"
      : amount !== null || title.length >= 3
      ? "medium"
      : "low";

  return {
    title,
    amount,
    currency,
    category,
    paidById: paidById || options?.defaultPayerId || null,
    splitType,
    includedMemberIds,
    notes: transcript ? `Voice note: "${transcript}"` : "",
    confidence,
  };
}
