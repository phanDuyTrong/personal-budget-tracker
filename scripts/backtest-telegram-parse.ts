// Offline backtest for Telegram transaction parsing. Read-only.
// Usage: npx -y tsx scripts/backtest-telegram-parse.ts <dump.json> [historyLimit]
// dump.json = { wallets, categories, contacts,
//   history: [id, description, type, category_id, contact_id, wallet_id, to_wallet_id, created_at][],
//   cases:   [source_text, created_at, transaction_id, bot_category_id, bot_contact_id, bot_wallet_id, bot_type][] }
// Never commit a dump: it is the user's real data.
import { readFileSync } from "node:fs";
const modules = process.env.MODULES || "../supabase/functions/_shared";
const { parseTelegramTransaction } = await import(`${modules}/telegram-parser.ts`);
const { computeSpendingPatternProfile, habitualContactFor } = await import(`${modules}/telegram-pattern-profile.ts`);

const dump = JSON.parse(readFileSync(process.argv[2], "utf8"));
const historyLimit = Number(process.argv[3] || 250);
// CASES=web: score on notes the user typed on the web (labels chosen by the
// user, not anchored on a bot guess): the latest 300 non-Telegram rows.
if (process.env.CASES === "web") {
  const telegramIds = new Set(dump.cases.map((c: any[]) => c[2]));
  dump.cases = dump.history
    .filter((r: any[]) => !telegramIds.has(r[0]) && r[1])
    .slice(-300)
    .map((r: any[]) => [`${r[1]} 50k`, r[7], r[0], r[3], r[4], r[5], r[2]]);
}
const byId = new Map(dump.history.map((r: any[]) => [r[0], r]));
const categoryName = new Map(dump.categories.map((c: any) => [c.id, c.name]));
const contactName = new Map(dump.contacts.map((c: any) => [c.id, c.name]));
const parentOf = new Map(dump.categories.map((c: any) => [c.id, c.parent_id]));
const root = (id: string | null) => { let cur = id; while (cur && parentOf.get(cur)) cur = parentOf.get(cur) as string; return cur; };
const walletName = new Map(dump.wallets.map((w: any) => [w.id, w.name]));
const context = { wallets: dump.wallets, categories: dump.categories, contacts: dump.contacts, timeZone: "Asia/Ho_Chi_Minh" };

const score = { n: 0, cat: 0, catBot: 0, catNull: 0, contactAsked: 0, catFilledOk: 0, catFilled: 0, catGroup: 0, catGroupBot: 0, contact: 0, contactBot: 0, type: 0, typeBot: 0, wallet: 0, walletBot: 0 };
const misses: string[] = [];
const contactMisses: string[] = [];
for (const [text, createdAt, txId, botCat, botContact, botWallet, botType] of dump.cases) {
  const final = byId.get(txId) as any[] | undefined;
  if (!final) continue;
  const past = dump.history
    .filter((r: any[]) => r[7] < createdAt && r[0] !== txId)
    .slice(-historyLimit)
    .reverse()
    .map((r: any[]) => ({
      type: r[2], description: r[1], category_id: r[3], contact_id: r[4], wallet_id: r[5],
      category: r[3] ? { name: categoryName.get(r[3]) } : null,
      contact: r[4] ? { name: contactName.get(r[4]) } : null,
      wallet: r[5] ? { name: walletName.get(r[5]) } : null,
    }));
  const parsed: any = parseTelegramTransaction(text, { ...context, now: new Date(createdAt) });
  if (!parsed.ok) continue;
  const profile = computeSpendingPatternProfile(text, past, [], null);
  if (parsed.type !== "transfer" && !parsed.categoryId && profile.category) parsed.categoryId = profile.category.id;
  // Mirror applySpendingPatternProfile in the webhook.
  parsed.contactId ||= habitualContactFor(parsed, profile);
  if (profile.wallet && !text.toLowerCase().match(/tiền mặt|tài khoản|tk\b/)) parsed.walletId ||= profile.wallet.id;

  const [, , fType, fCat, fContact, fWallet] = final;
  score.n++;
  score.type += +(parsed.type === fType); score.typeBot += +(botType === fType);
  score.wallet += +(!fWallet || parsed.walletId === fWallet); score.walletBot += +(!fWallet || botWallet === fWallet);
  if (fType !== "transfer") {
    score.cat += +((parsed.categoryId || null) === fCat); score.catBot += +((botCat || null) === fCat);
    score.catNull += +(!parsed.categoryId);
    if (parsed.categoryId) { score.catFilled++; score.catFilledOk += +(parsed.categoryId === fCat); }
    score.catGroup += +(root(parsed.categoryId || null) === root(fCat)); score.catGroupBot += +(root(botCat || null) === root(fCat));
    if (parsed.categoryId && parsed.categoryId !== fCat)
      misses.push(`${text}  →  ${categoryName.get(parsed.categoryId)} (đúng: ${categoryName.get(fCat) ?? "—"})`);
  } else {
    score.cat += 1; score.catBot += 1; score.catGroup += 1; score.catGroupBot += 1;
  }
  if ((parsed.contactId || null) !== fContact) contactMisses.push(`${text}  →  ${contactName.get(parsed.contactId) ?? "—"} (đúng: ${contactName.get(fContact) ?? "—"})`);
  score.contactAsked += +(!parsed.contactId && parsed.unmatched.includes("contact"));
  score.contact += +((parsed.contactId || null) === fContact); score.contactBot += +((botContact || null) === fContact);
}
const pct = (v: number) => `${((100 * v) / score.n).toFixed(1)}%`;
console.log(`cases ${score.n} (history limit ${historyLimit})`);
console.log(`category  bot ${pct(score.catBot)}  new ${pct(score.cat)}  (left empty: ${score.catNull})`);
console.log(`filled ${score.catFilled}, correct when filled ${((100 * score.catFilledOk) / Math.max(1, score.catFilled)).toFixed(1)}%`);
console.log(`cat group bot ${pct(score.catGroupBot)}  new ${pct(score.catGroup)}`);
console.log(`contact   bot ${pct(score.contactBot)}  new ${pct(score.contact)}`);
console.log(`contact: bot asks instead of guessing in ${score.contactAsked} cases`);
console.log(`type      bot ${pct(score.typeBot)}  new ${pct(score.type)}`);
console.log(`wallet    bot ${pct(score.walletBot)}  new ${pct(score.wallet)}`);
console.log("wrong category guesses:\n " + misses.slice(0, Number(process.env.SHOW ?? 15)).join("\n "));
if (process.env.SHOW_CONTACT) console.log("wrong contacts:\n " + contactMisses.slice(0, 40).join("\n "));
