import { budgetFigures } from "./budget-period.ts";
import { fetchAllRows } from "./fetch-all.ts";

type SupabaseLikeClient = {
  from: (table: string) => any;
};

export type WeeklyAlertPreferences = {
  enabled?: boolean;
  budgetEnabled?: boolean;
  goalEnabled?: boolean;
  inactivityEnabled?: boolean;
  inactivityDays?: number;
};

function formatAmount(amount: number) {
  return `${new Intl.NumberFormat("vi-VN").format(amount)}₫`;
}

function formatCompactAmount(amount: number) {
  const abs = Math.abs(amount);
  const short = (value: number, unit: string) =>
    `${value.toFixed(1).replace(/\.0$/, "").replace(".", ",")}${unit}`;
  if (abs >= 1_000_000_000) return short(amount / 1_000_000_000, " tỷ");
  if (abs >= 1_000_000) return short(amount / 1_000_000, "tr");
  if (abs >= 1_000) return `${Math.round(amount / 1_000)}k`;
  return `${Math.round(amount)}`;
}

function emojiForLabel(name?: string | null) {
  const normalized = (name || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (!normalized) return "🏷️";
  if (/(khach san|homestay|hotel|resort|luu tru)/.test(normalized)) return "🏨";
  if (/(an uong|an sang|an trua|an toi|food|drink|cafe|tra sua|pizza|burger|nuoc)/.test(normalized)) return "🍕";
  if (/(ve may bay|san bay|plane|flight|airfare)/.test(normalized)) return "✈️";
  if (/(taxi|grab|xe om|bus|tau|ve xe|thue xe|xang xe|parking|gui xe)/.test(normalized)) return "🚕";
  if (/(mua qua|qua|gift|shopping|mua sam|quan ao|my pham)/.test(normalized)) return "🎁";
  if (/(giai tri|xem phim|karaoke|game|concert|tour|vui choi)/.test(normalized)) return "🎉";
  if (/(suc khoe|benh|thuoc|y te|kham)/.test(normalized)) return "💊";
  if (/(ca nhan|hair|toc|nail|spa|skin|cham soc)/.test(normalized)) return "🧴";
  if (/(cho tien|nguoi than|gia dinh|tu thien|charity|donate)/.test(normalized)) return "💌";
  if (/(luong|salary|bonus|thuong|income|refund|hoan tien)/.test(normalized)) return "💰";
  if (/(debt|cong no|tra no|cho muon|muon tien)/.test(normalized)) return "🤝";
  if (/(du lich|trip|travel)/.test(normalized)) return "🧳";
  return "🏷️";
}

function todayInTimeZone(now = new Date(), timeZone = "Asia/Ho_Chi_Minh") {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (type: string) =>
    parts.find((part) => part.type === type)?.value || "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function startOfMonth(dateString: string) {
  return `${dateString.slice(0, 7)}-01`;
}

function addDays(dateString: string, days: number) {
  const date = new Date(`${dateString}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function diffDays(fromDate: string, toDate: string) {
  const from = new Date(`${fromDate}T00:00:00.000Z`);
  const to = new Date(`${toDate}T00:00:00.000Z`);
  return Math.round((to.getTime() - from.getTime()) / 86400000);
}

function collectCategoryIds(
  categories: Array<{ id: string; parent_id?: string | null }>,
  rootId?: string | null,
) {
  if (!rootId) return [];
  const ids = new Set<string>();
  const stack = [rootId];
  while (stack.length) {
    const current = stack.pop();
    if (!current || ids.has(current)) continue;
    ids.add(current);
    categories.forEach((category) => {
      if (category.parent_id === current) stack.push(category.id);
    });
  }
  return [...ids];
}

function budgetEmoji(ratio: number) {
  if (ratio >= 1) return "🔴";
  if (ratio >= 0.8) return "🟡";
  return "🟢";
}

function budgetLabel(ratio: number) {
  if (ratio >= 1) return "vượt ngân sách";
  if (ratio >= 0.8) return "sắp chạm ngưỡng";
  return "vẫn an toàn";
}

function enrichGoal(goal: any, today = new Date()) {
  const target = Number(goal.target_amount || 0);
  const current = Number(goal.current_amount || 0);
  const percentage =
    target > 0 ? Math.min(Math.round((current / target) * 100), 100) : 0;
  const remaining = Math.max(target - current, 0);
  let requiredMonthlySaving: number | null = null;
  let daysLeft: number | null = null;
  if (goal.deadline) {
    const deadline = new Date(goal.deadline);
    const monthsLeft =
      (deadline.getFullYear() - today.getFullYear()) * 12 +
      (deadline.getMonth() - today.getMonth());
    daysLeft = Math.ceil((deadline.getTime() - today.getTime()) / 86400000);
    requiredMonthlySaving = monthsLeft > 0 ? Math.ceil(remaining / monthsLeft) : remaining;
  }
  return {
    ...goal,
    percentage,
    remaining,
    requiredMonthlySaving,
    daysLeft,
  };
}

function goalEmoji(goal: any) {
  if (goal.percentage >= 100) return "🟢";
  if (goal.daysLeft !== null && goal.daysLeft !== undefined) {
    if (goal.daysLeft < 0) return "🔴";
    if (goal.daysLeft <= 30) return "🔴";
    if (goal.daysLeft <= 60) return "🟡";
  }
  if (goal.percentage >= 80) return "🟢";
  return "🟡";
}

function shouldWarnGoal(goal: any) {
  if (goal.percentage >= 100) return false;
  if (goal.daysLeft !== null && goal.daysLeft !== undefined) {
    if (goal.daysLeft < 0) return true;
    if (goal.daysLeft <= 60) return true;
  }
  return false;
}

export type BudgetProgress = {
  totalLimit: number;
  budgetSpent: number;
  monthSpent: number;
  elapsedRatio: number;
  spentRatio: number;
  daysLeft: number;
  perDay: number;
  status: "ok" | "fast" | "over";
  topWeek: Array<{ name: string; amount: number }>;
};

export function summarizeBudgetProgress({
  budgets,
  categories,
  expenseRows,
  today,
}: {
  budgets: Array<{ amount: number | string; category_id: string; is_yearly?: boolean | null }>;
  categories: Array<{ id: string; name: string; parent_id?: string | null }>;
  expenseRows: Array<{ amount: number | string; category_id: string | null; date: string }>;
  today: string;
}): BudgetProgress {
  const monthStart = startOfMonth(today);
  const weekStart = addDays(today, -6);
  const monthRows = expenseRows.filter((tx) => tx.date >= monthStart && tx.date <= today);
  const yearRows = expenseRows.filter((tx) => tx.date >= `${today.slice(0, 4)}-01-01` && tx.date <= today);
  const sum = (rows: Array<{ amount: number | string }>) =>
    rows.reduce((total, tx) => total + Number(tx.amount || 0), 0);

  // Shortcut: a budget nested under another budgeted category is counted twice.
  // No nested budgets exist today; revisit if one is added.
  let totalLimit = 0;
  let budgetSpent = 0;
  budgets.forEach((budget) => {
    const ids = collectCategoryIds(categories, budget.category_id);
    const inBudget = (tx: { category_id: string | null }) => !!tx.category_id && ids.includes(tx.category_id);
    const figures = budgetFigures({
      amount: budget.amount,
      isYearly: budget.is_yearly,
      monthSpent: sum(monthRows.filter(inBudget)),
      ytdSpent: sum(yearRows.filter(inBudget)),
    });
    totalLimit += figures.totalLimit;
    budgetSpent += figures.totalSpent;
  });

  const day = Number(today.slice(8, 10));
  const [year, month] = today.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const daysLeft = daysInMonth - day + 1;
  const elapsedRatio = day / daysInMonth;
  const spentRatio = totalLimit > 0 ? budgetSpent / totalLimit : 0;
  const status = budgetSpent > totalLimit
    ? "over"
    : spentRatio > elapsedRatio + 0.05
      ? "fast"
      : "ok";

  const nameById = new Map(categories.map((category) => [category.id, category.name]));
  const byName = new Map<string, number>();
  expenseRows
    .filter((tx) => tx.date >= weekStart && tx.date <= today)
    .forEach((tx) => {
      const name = (tx.category_id && nameById.get(tx.category_id)) || "Khác";
      byName.set(name, (byName.get(name) || 0) + Number(tx.amount || 0));
    });
  const topWeek = [...byName.entries()]
    .map(([name, amount]) => ({ name, amount }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 3);

  return {
    totalLimit,
    budgetSpent,
    monthSpent: sum(monthRows),
    elapsedRatio,
    spentRatio,
    daysLeft,
    perDay: Math.floor(Math.max(totalLimit - budgetSpent, 0) / daysLeft),
    status,
    topWeek,
  };
}

function progressLines(progress: BudgetProgress) {
  const pct = (ratio: number) => `${Math.round(ratio * 100)}%`;
  const pace = {
    ok: "🟢 đang chi đúng nhịp",
    fast: "🟡 đang chi nhanh hơn lịch",
    over: "🔴 đã vượt tổng ngân sách",
  }[progress.status];
  const lines = [
    `💰 Ngân sách: ${formatCompactAmount(progress.budgetSpent)} / ${formatCompactAmount(progress.totalLimit)} (${pct(progress.spentRatio)})`,
    `📅 Tháng đã qua ${pct(progress.elapsedRatio)} → ${pace}`,
    progress.status === "over"
      ? `👉 Đã vượt ${formatCompactAmount(progress.budgetSpent - progress.totalLimit)}, còn ${progress.daysLeft} ngày nữa hết tháng`
      : `👉 Còn ${formatCompactAmount(progress.totalLimit - progress.budgetSpent)} cho ${progress.daysLeft} ngày ≈ ${formatCompactAmount(progress.perDay)}/ngày`,
    `🧾 Tổng chi tháng (cả mục ngoài ngân sách): ${formatCompactAmount(progress.monthSpent)}`,
  ];
  if (progress.topWeek.length) {
    lines.push(
      `🔎 7 ngày qua chi nhiều nhất: ${progress.topWeek.map((item) => `${item.name} ${formatCompactAmount(item.amount)}`).join(" · ")}`,
    );
  }
  return lines;
}

export async function buildWeeklyAlert(
  supabase: SupabaseLikeClient,
  userId: string,
  timeZone = "Asia/Ho_Chi_Minh",
  preferences: WeeklyAlertPreferences = {},
) {
  const today = todayInTimeZone(new Date(), timeZone);
  const monthStart = startOfMonth(today);
  const budgetEnabled = preferences.budgetEnabled !== false;
  const goalEnabled = preferences.goalEnabled !== false;
  const inactivityEnabled = preferences.inactivityEnabled === true;
  const inactivityDays = Math.max(
    1,
    Number(preferences.inactivityDays || 7),
  );
  const weekStart = addDays(today, -6);
  const yearStart = `${today.slice(0, 4)}-01-01`;
  const expenseFrom = weekStart < yearStart ? weekStart : yearStart;

  const [
    { data: budgets, error: budgetError },
    { data: categories, error: categoryError },
    { data: expenseRows, error: expenseError },
    { data: goals, error: goalError },
    { data: latestTransaction, error: latestTransactionError },
  ] = await Promise.all([
    supabase
      .from("budgets")
      .select("id,amount,is_yearly,category_id,category:categories(id,name,parent_id)")
      .eq("user_id", userId),
    supabase
      .from("categories")
      .select("id,name,parent_id")
      .eq("user_id", userId),
    fetchAllRows(() =>
      supabase
        .from("transactions_net")
        .select("amount:net_amount,category_id,date")
        .eq("user_id", userId)
        .eq("type", "expense")
        .gte("date", expenseFrom)
        .lte("date", today)
    ).then((data) => ({ data, error: null })),
    supabase
      .from("goals")
      .select("id,name,target_amount,current_amount,deadline,status")
      .eq("user_id", userId),
    supabase
      .from("transactions")
      .select("date")
      .eq("user_id", userId)
      .order("date", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (budgetError) throw budgetError;
  if (categoryError) throw categoryError;
  if (expenseError) throw expenseError;
  if (goalError) throw goalError;
  if (latestTransactionError) throw latestTransactionError;

  const budgetRows = budgetEnabled
    ? (budgets || [])
      .map((budget: any) => {
        const categoryIds = collectCategoryIds(categories || [], budget.category_id);
        const spentFrom = (from: string) => (expenseRows || [])
          .filter((tx: any) => tx.date >= from && categoryIds.includes(tx.category_id))
          .reduce((sum: number, tx: any) => sum + Number(tx.amount || 0), 0);
        const { limit, spent, percentage } = budgetFigures({
          amount: budget.amount,
          isYearly: budget.is_yearly,
          monthSpent: spentFrom(monthStart),
          ytdSpent: spentFrom(yearStart),
        });
        return {
          name: `${budget.category?.name || "Khác"}${budget.is_yearly ? " (năm)" : ""}`,
          spent,
          limit,
          ratio: percentage / 100,
        };
      })
      .filter((row: any) => row.ratio >= 0.8)
      .sort((a: any, b: any) => b.ratio - a.ratio)
    : [];

  const goalRows = goalEnabled
    ? (goals || [])
      .map((goal: any) => enrichGoal(goal))
      .filter((goal: any) => shouldWarnGoal(goal))
      .sort((a: any, b: any) => {
        const aDays = a.daysLeft ?? 999999;
        const bDays = b.daysLeft ?? 999999;
        return aDays - bDays;
      })
    : [];

  const latestDate = latestTransaction?.date || null;
  const inactivityRow = inactivityEnabled
    ? latestDate
      ? diffDays(latestDate, today) >= inactivityDays
        ? { days: diffDays(latestDate, today), latestDate }
        : null
      : { days: inactivityDays, latestDate: null }
    : null;

  const progress = budgetEnabled && (budgets || []).length
    ? summarizeBudgetProgress({
      budgets: budgets || [],
      categories: categories || [],
      expenseRows: expenseRows || [],
      today,
    })
    : null;

  if (
    !progress &&
    budgetRows.length === 0 &&
    goalRows.length === 0 &&
    !inactivityRow
  ) {
    return null;
  }

  const lines = [`📬 Check-in tuần · tháng ${Number(today.slice(5, 7))}`];
  if (progress) lines.push("", ...progressLines(progress));
  if (budgetRows.length === 0 && goalRows.length === 0 && !inactivityRow) {
    lines.push("", "✅ Không có mục nào cần lưu ý.");
  }

  if (budgetRows.length) {
    lines.push("", "📒 Budget:");
    budgetRows.slice(0, 6).forEach((budget: any) => {
      lines.push(
        `${budgetEmoji(budget.ratio)} ${emojiForLabel(budget.name)} ${budget.name}: ${formatCompactAmount(budget.spent)}/${formatCompactAmount(budget.limit)} (${Math.round(budget.ratio * 100)}%) • ${budgetLabel(budget.ratio)}`,
      );
    });
  }

  if (goalRows.length) {
    lines.push("", "🎯 Goals:");
    goalRows.slice(0, 6).forEach((goal: any) => {
      const deadlineText =
        goal.daysLeft === null || goal.daysLeft === undefined
          ? "chưa có deadline"
          : goal.daysLeft < 0
            ? `trễ ${Math.abs(goal.daysLeft)} ngày`
            : `còn ${goal.daysLeft} ngày`;
      lines.push(
        `${goalEmoji(goal)} ${goal.name}: ${goal.percentage}% • còn ${formatAmount(Number(goal.remaining || 0))} • ${deadlineText}`,
      );
    });
  }

  if (inactivityRow) {
    lines.push("", "⏳ Activity:");
    if (inactivityRow.latestDate) {
      lines.push(
        `🫥 Bạn đã không ghi giao dịch nào trong ${inactivityRow.days} ngày rồi đó. Giao dịch gần nhất là ${inactivityRow.latestDate}.`,
      );
    } else {
      lines.push(
        `🫥 Mình chưa thấy giao dịch nào gần đây. Nếu bạn vẫn đang chi tiêu mỗi ngày, ghi vài dòng để dashboard và budget bám sát hơn nha.`,
      );
    }
  }

  lines.push(
    "",
    "Muốn soi kỹ hơn thì cứ hỏi mình kiểu “ngân sách tháng này”, “goal nào đang chậm”, “tuần rồi mình tiêu gì”, hoặc “chi tiêu chuyến Đà Lạt” nha ✨",
  );

  return lines.join("\n");
}
