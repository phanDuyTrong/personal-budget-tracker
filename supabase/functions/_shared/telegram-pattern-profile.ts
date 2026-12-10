import { normalizeText } from "./telegram-parser.ts";

export type FieldSuggestion = {
  id: string;
  name: string;
  confidence: number;
  reason: string;
};

export type SpendingPatternProfile = {
  category?: FieldSuggestion;
  // The contact the user attaches most often per transaction type, used when
  // the message names nobody (most shop/service notes go to one contact).
  contactByType?: Partial<Record<"expense" | "income" | "transfer", string>>;
  contact?: FieldSuggestion;
  wallet?: FieldSuggestion;
  examples: Array<{
    description: string;
    amount: number;
    categoryName?: string | null;
    contactName?: string | null;
    walletName?: string | null;
  }>;
};

function normalizedPlainText(text: string) {
  return normalizeText(text)
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function importantTokens(text: string) {
  const stopWords = new Set([
    "bang",
    "bằng",
    "from",
    "with",
    "vao",
    "vào",
    "into",
    "tu",
    "từ",
    "sang",
    "to",
    "hom",
    "hôm",
    "nay",
    "qua",
    "today",
    "yesterday",
    "ngay",
    "ngày",
    "tien",
    "tiền",
    "vi",
    "ví",
    "wallet",
    "tai",
    "khoan",
    "tài",
    "khoản",
  ]);
  return normalizedPlainText(text)
    .split(" ")
    .map((token) => token.trim())
    .filter((token) => token.length > 1)
    .filter((token) => !/^\d/.test(token))
    .filter((token) => !stopWords.has(token));
}

// Document-frequency stats over a user's own past notes, used to tell a
// distinguishing word ("taxi", "netflix", "phương trang" - rare, appears in
// one or two notes) from a generic one ("đi", "ăn", "mua", "cho" - common
// verbs that show up across dozens of unrelated notes). Built per-user from
// whatever corpus is being matched against, not hardcoded, so it adapts to
// how *this* person actually writes instead of requiring a maintained list
// of "generic" words that breaks the next time someone's phrasing hits a
// word nobody thought to exclude.
export type CorpusStats = { documentFrequency: Map<string, number>; documentCount: number };

export function buildCorpusStats(texts: Array<string | null | undefined>): CorpusStats {
  const documentFrequency = new Map<string, number>();
  let documentCount = 0;
  texts.forEach((text) => {
    if (!text) return;
    const tokens = new Set(importantTokens(text));
    if (tokens.size === 0) return;
    documentCount += 1;
    tokens.forEach((token) => {
      documentFrequency.set(token, (documentFrequency.get(token) || 0) + 1);
    });
  });
  return { documentFrequency, documentCount };
}

export function tokenSpecificity(token: string, stats: CorpusStats) {
  if (stats.documentCount === 0) return 0.5;
  const frequency = stats.documentFrequency.get(token) || 0;
  // Fraction of the user's own past notes that do NOT contain this word.
  // A word only this one note uses scores near 1 (highly distinguishing);
  // a word that shows up in a big chunk of someone's notes ("đi", "ăn",
  // "mua"...) decays toward a small floor. This has to decay fast (linear
  // in how common the word is), not just "some" - a milder log-based decay
  // still let one generic shared word look like meaningful evidence once
  // it had enough repeats to accumulate (see suggestionFromScores).
  return Math.max(0.05, 1 - frequency / (stats.documentCount + 1));
}

// `stats` is optional so existing callers that match against a short, fixed
// list of entity names (wallets, categories, budget/goal names) - where
// "how common is this word across hundreds of past notes" isn't a
// meaningful question - keep their original unweighted behavior unchanged.
// Only callers scoring against a real corpus of past free-text notes
// (spending-pattern matching, AI few-shot memory lookup) pass `stats`.
export function scoreTextSimilarity(
  sourceText: string,
  candidateText: string,
  stats?: CorpusStats,
) {
  const sourceTokens = importantTokens(sourceText);
  const candidateTokens = new Set(importantTokens(candidateText));
  if (sourceTokens.length === 0 || candidateTokens.size === 0) return 0;
  const shared = sourceTokens.filter((token) => candidateTokens.has(token));
  const weightedShared = stats
    ? shared.reduce((sum, token) => sum + tokenSpecificity(token, stats), 0)
    : shared.length;
  const phraseBonus =
    normalizeText(candidateText).includes(normalizeText(sourceText)) ||
    normalizeText(sourceText).includes(normalizeText(candidateText))
      ? 2
      : 0;
  return weightedShared + phraseBonus;
}

export function suggestionFromScores(
  scores: Map<
    string,
    { score: number; count: number; name: string; reason: string }
  >,
  minimumConfidence = 0.55,
) {
  const ranked = [...scores.entries()].sort((a, b) => {
    if (b[1].score !== a[1].score) return b[1].score - a[1].score;
    return b[1].count - a[1].count;
  });
  const best = ranked[0];
  const second = ranked[1];
  if (!best) return undefined;
  // Confidence is driven almost entirely by how strong the single best
  // piece of evidence is (a saturating curve, via score/(score+1.2)), not
  // by a flat baseline plus bonuses - a fixed floor is exactly what let
  // "some match exists" alone look confident regardless of whether that
  // match was actually meaningful. Repetition and having a clear lead over
  // the next-best alternative still help, but only up to a small, capped
  // amount, so volume of weak matches can never substitute for one strong,
  // specific one.
  const margin = second
    ? Math.max(0, best[1].score - second[1].score)
    : best[1].score;
  const repetitionBonus = Math.min(0.1, Math.log(1 + best[1].count) * 0.02);
  const marginBonus = Math.min(0.1, margin * 0.03);
  const confidence = Math.min(
    0.95,
    best[1].score / (best[1].score + 1.2) + repetitionBonus + marginBonus,
  );
  if (confidence < minimumConfidence) return undefined;
  return {
    id: best[0],
    name: best[1].name,
    confidence: Math.round(confidence * 100) / 100,
    reason: best[1].reason,
  };
}

export function addSuggestionScore(
  scores: Map<
    string,
    { score: number; count: number; name: string; reason: string }
  >,
  id: string | null | undefined,
  name: string | null | undefined,
  score: number,
  reason: string,
) {
  if (!id || !name || score <= 0) return;
  const current = scores.get(id) || { score: 0, count: 0, name, reason };
  scores.set(id, {
    // Keep the single BEST similarity seen for this id, not a running sum.
    // Summing meant dozens of weak, coincidental matches (anything sharing
    // one common word) could out-accumulate one strong, specific match -
    // "matched 40 times, barely" beating "matched twice, closely". `count`
    // still records how often it came up, for a small repetition bonus in
    // suggestionFromScores, but it no longer drives the primary score.
    score: Math.max(current.score, score),
    count: current.count + 1,
    name: current.name || name,
    reason: current.reason || reason,
  });
}

// Below this, the shared words are evidence of nothing in particular (e.g.
// one generic verb like "đi"/"ăn" with specificity near its floor). The
// flat bonuses below (expense-type nudge, memory correction bonus) are
// meant to break ties between otherwise-similar matches, not to rescue a
// match that has no real textual similarity to begin with - gating on the
// raw `similarity` before any bonus is added keeps that true regardless of
// how large a given bonus is.
export const MIN_MEANINGFUL_SIMILARITY = 0.3;

export const NEIGHBOR_K = 7;
// Tuned with scripts/backtest-telegram-parse.ts on the user's history: 0.3
// asks again for roughly 1 in 10 notes; higher values ask far more often for
// a few points of precision.
export const ACCEPT_CONFIDENCE = 0.3;

// Vote among the K past notes most similar to the message. Each neighbour
// votes with its similarity; a row with no value for the field votes for
// "none". Summing over neighbours (instead of keeping the single best match)
// lets a habit ("quán xá → Dịch vụ") beat one coincidental look-alike.
// An identical note (same important words) is reused outright.
const tokenKeyCache = new Map<string, string>();
function tokenKey(description: string) {
  let key = tokenKeyCache.get(description);
  if (key === undefined) {
    key = importantTokens(description).join(" ");
    if (tokenKeyCache.size > 20000) tokenKeyCache.clear();
    tokenKeyCache.set(description, key);
  }
  return key;
}

// The contact to fill when the parser found none. Never for transfers, and
// never for a debt naming someone the parser could not match: a loan booked
// on the wrong person is worse than a question. Everyday spending with an
// unknown companion ("ăn với anh Tấn") keeps the user's habit, which the
// backtest shows is what they pick (asking there would hit ~1 in 4 notes).
export function habitualContactFor(
  parsed: { type: "expense" | "income" | "transfer"; contactId: string | null; isDebt: boolean; unmatched: string[] },
  profile: Pick<SpendingPatternProfile, "contactByType">,
) {
  if (parsed.contactId || parsed.type === "transfer") return null;
  if (parsed.isDebt && parsed.unmatched.includes("contact")) return null;
  return profile.contactByType?.[parsed.type] || null;
}

export function neighborSuggestion(
  text: string,
  rows: any[],
  stats: CorpusStats,
  field: "category" | "contact",
): FieldSuggestion | undefined {
  const idKey = field === "category" ? "category_id" : "contact_id";
  const key = importantTokens(text).join(" ");
  if (key) {
    // Rows are ordered by priority (corrections first, then newest), so the
    // first identical note wins.
    const same = rows.find((row) => tokenKey(row.description || "") === key);
    if (same && same[idKey]) {
      return { id: same[idKey], name: same[field]?.name || "", confidence: 0.95, reason: `same note: ${same.description}` };
    }
  }
  const neighbours = rows
    .map((row) => ({ row, similarity: scoreTextSimilarity(text, row.description || "", stats) * (row.weight || 1) }))
    .filter((item) => item.similarity >= MIN_MEANINGFUL_SIMILARITY)
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, NEIGHBOR_K);
  const votes = new Map<string, { score: number; name: string; reason: string }>();
  let total = 0;
  neighbours.forEach(({ row, similarity }) => {
    total += similarity;
    const id = row[idKey] || "";
    const current = votes.get(id) || { score: 0, name: row[field]?.name || "", reason: `similar past note: ${row.description}` };
    current.score += similarity;
    votes.set(id, current);
  });
  const [bestId, best] = [...votes.entries()].sort((a, b) => b[1].score - a[1].score)[0] || [];
  if (!bestId || !best || total === 0) return undefined;
  const confidence = (best.score / total) * Math.min(1, total / 2);
  if (confidence < ACCEPT_CONFIDENCE) return undefined;
  return { id: bestId, name: best.name, confidence: Math.round(confidence * 100) / 100, reason: best.reason };
}

export function mostUsedContactByType(rows: any[]) {
  const counts = new Map<string, Map<string, number>>();
  rows.forEach((row) => {
    if (!row.contact_id || !row.type) return;
    const perType = counts.get(row.type) || new Map<string, number>();
    perType.set(row.contact_id, (perType.get(row.contact_id) || 0) + 1);
    counts.set(row.type, perType);
  });
  const result: SpendingPatternProfile["contactByType"] = {};
  counts.forEach((perType, type) => {
    const best = [...perType.entries()].sort((a, b) => b[1] - a[1])[0];
    if (best) result[type as "expense"] = best[0];
  });
  return result;
}

// Pure scoring over already-loaded rows, so the webhook and the offline
// backtest share exactly the same logic.
export function computeSpendingPatternProfile(
  text: string,
  data: any[] | null,
  memoryRows: any[] | null,
  memoryError: unknown = null,
): SpendingPatternProfile {
  const stats = buildCorpusStats([
    ...(data || []).map((row: any) => row.description),
    ...(memoryRows || []).flatMap((memory: any) => [
      memory.source_text,
      memory.parsed_payload?.description,
      memory.parsed_payload?.corrected_by,
    ]),
  ]);

  const categoryScores = new Map<
    string,
    { score: number; count: number; name: string; reason: string }
  >();
  const contactScores = new Map<
    string,
    { score: number; count: number; name: string; reason: string }
  >();
  const walletScores = new Map<
    string,
    { score: number; count: number; name: string; reason: string }
  >();
  const examples: SpendingPatternProfile["examples"] = [];

  (data || []).forEach((row: any) => {
    const description = row.description || "";
    const similarity = scoreTextSimilarity(text, description, stats);
    if (similarity < MIN_MEANINGFUL_SIMILARITY) return;
    const score = similarity + (row.type === "expense" ? 0.5 : 0);
    if (examples.length < 6) {
      examples.push({
        description,
        amount: Number(row.amount || 0),
        categoryName: row.category?.name || null,
        contactName: row.contact?.name || null,
        walletName: row.wallet?.name || null,
      });
    }
    addSuggestionScore(
      categoryScores,
      row.category_id,
      row.category?.name,
      score,
      `similar past note: ${description}`,
    );
    addSuggestionScore(
      contactScores,
      row.contact_id,
      row.contact?.name,
      score,
      `similar past note: ${description}`,
    );
    addSuggestionScore(
      walletScores,
      row.wallet_id,
      row.wallet?.name,
      Math.max(0, score - 0.5),
      `similar past note: ${description}`,
    );
  });

  if (!memoryError) {
    (memoryRows || []).forEach((memory: any) => {
      const parsed = memory.parsed_payload || {};
      const sourceText = memory.source_text || "";
      const correctedBy = parsed.corrected_by || "";
      const similarity = Math.max(
        scoreTextSimilarity(text, sourceText, stats),
        scoreTextSimilarity(text, correctedBy, stats),
        scoreTextSimilarity(text, parsed.description || "", stats),
      );
      if (similarity < MIN_MEANINGFUL_SIMILARITY) return;
      const correctionBonus = correctedBy ? 1.4 : 0.6;
      const score = similarity + correctionBonus;

      if (examples.length < 8) {
        examples.push({
          description: parsed.description || sourceText,
          amount: Number(parsed.amount || 0),
          categoryName: parsed.category_name || null,
          contactName: parsed.contact_name || null,
          walletName: parsed.wallet_name || null,
        });
      }

      addSuggestionScore(
        categoryScores,
        parsed.category_id,
        parsed.category_name,
        score,
        correctedBy
          ? `corrected pattern: ${correctedBy}`
          : `memory pattern: ${sourceText}`,
      );
      addSuggestionScore(
        contactScores,
        parsed.contact_id,
        parsed.contact_name,
        score,
        correctedBy
          ? `corrected pattern: ${correctedBy}`
          : `memory pattern: ${sourceText}`,
      );
      addSuggestionScore(
        walletScores,
        parsed.wallet_id,
        parsed.wallet_name,
        Math.max(0, score - 0.4),
        correctedBy
          ? `corrected pattern: ${correctedBy}`
          : `memory pattern: ${sourceText}`,
      );
    });
  }

  // Corrections made through the bot outrank plain history (weight 3, and
  // listed first so an identical corrected note is reused outright).
  const correctionRows = memoryError
    ? []
    : (memoryRows || [])
      .filter((memory: any) => memory.parsed_payload?.corrected_by)
      .map((memory: any) => {
        const parsed = memory.parsed_payload;
        return {
          description: memory.source_text || "",
          category_id: parsed.category_id || null,
          contact_id: parsed.contact_id || null,
          category: { name: parsed.category_name || "" },
          contact: { name: parsed.contact_name || "" },
          weight: 3,
        };
      });
  const votingRows = [...correctionRows, ...(data || [])];
  return {
    category: neighborSuggestion(text, votingRows, stats, "category"),
    contact: neighborSuggestion(text, votingRows, stats, "contact"),
    contactByType: mostUsedContactByType(data || []),
    wallet: suggestionFromScores(walletScores, 0.65),
    examples,
  };
}
