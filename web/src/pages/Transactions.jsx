import { Progress } from "@/components/ui/compat";
import React, { useEffect, useState, useMemo } from "react";
import { format, getMonth, getYear, parseISO } from "date-fns";
import {
  CheckIcon,
  PlusIcon,
  PencilIcon,
  TrashIcon,
  MinusIcon,
  MagnifyingGlassIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ArrowDownTrayIcon,
  ArrowsRightLeftIcon,
  DocumentDuplicateIcon,
  FunnelIcon,
} from "@heroicons/react/24/outline";
import { DataTable } from "@/components/ui/DataTable";
import { Input } from "@/components/ui/compat";
import { Select, SelectItem } from "@/components/ui/compat";
import { Autocomplete, AutocompleteItem } from "@/components/ui/compat";
import { Button } from "@/components/ui/compat";
import { Pagination } from "@/components/ui/compat";
import { Chip } from "@/components/ui/compat";
import { Tooltip } from "@/components/ui/compat";
import { useLocation, useNavigate } from "react-router-dom";

import {
  useTransactions,
  useTransactionMutations,
  useAllTransactions,
} from "@/features/transactions/hooks";
import { TRANSACTION_SORT_MODES } from "@/features/transactions/sort";
import { useWallets } from "@/features/wallets/hooks";
import { useCategories } from "@/features/categories/hooks";
import { useContacts } from "@/features/contacts/hooks";
import { useTrips } from "@/features/trips/hooks";
import { useBudgets, useBudgetMutations } from "@/features/budgets/hooks";
import { useGoals } from "@/features/goals/hooks";
import { useSettingsStore } from "@/stores/settingsStore";
import { viFilter } from "@/lib/filters";
import { toISODate } from "@/lib/date";
import { parseMoneyInput } from "@/lib/money";
import { useSlidingIndicator } from "@/lib/motion";
import { useDateFormat, useT } from "@/hooks/useTranslation";
import {
  Modal,
  AmountInput,
  Field,
  EmptyState,
  AmountDisplay,
  ConfirmModal,
  Textarea,
  PageHeader,
  Panel,
  DynamicIcon,
  DatePicker as CustomDatePicker,
} from "@/components/ui";
import { useToast } from "@/components/ui/useToast";

const getEmptyForm = () => ({
  amount: "",
  type: "expense",
  walletId: "",
  categoryId: "",
  contactId: "",
  tripId: "",
  description: "",
  date: toISODate(new Date()),
  isRecurring: false,
  isDebt: false,
  toWalletId: "",
  linkedTransactionId: "",
});

const getErrorMessage = (err, fallback) =>
  err instanceof Error && err.message ? err.message : fallback;

function QuickBudgetModal({
  open,
  onClose,
  categoryName,
  amount,
  onAmountChange,
  onSubmit,
  isSaving,
}) {
  const t = useT();
  return (
    <Modal open={open} onClose={onClose} title={t("budgets.createBudget")} size="sm">
      <form onSubmit={onSubmit} className="pb-4 space-y-5">
        <div className="rounded-2xl border border-primary/15 bg-primary/5 p-4">
          <p className="text-xs font-semibold text-muted-foreground">
            {t("common.category")}
          </p>
          <p className="mt-2 text-sm font-bold text-foreground">
            {categoryName || t("dashboard.selectedCategory")}
          </p>
        </div>
        <Field label={t("tx.monthlyBudgetAmount")}>
          <AmountInput
            value={amount}
            onChange={(event) => onAmountChange(event.target.value)}
            placeholder="0"
            required
          />
        </Field>
        <div className="flex justify-end gap-2 border-t border-border pt-4">
          <Button variant="light" onClick={onClose} isDisabled={isSaving}>
            {t("common.cancel")}
          </Button>
          <Button color="primary" type="submit" isLoading={isSaving}>
            {t("budgets.createBudget")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function SelectionBox({ isSelected, isIndeterminate = false, label, onChange }) {
  const active = isSelected || isIndeterminate;

  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={isSelected}
      data-selected={active ? "true" : "false"}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onChange?.(!isSelected || isIndeterminate);
      }}
      className={`${active ? "bg-primary border-primary text-primary-foreground" : "border-muted-foreground/70 text-transparent"} flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] border-[1.5px] transition hover:border-primary hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/70 focus-visible:ring-offset-2 focus-visible:ring-offset-background`}
    >
      {isIndeterminate ? (
        <MinusIcon className="h-3.5 w-3.5" strokeWidth={3} />
      ) : (
        <CheckIcon className="h-3.5 w-3.5" strokeWidth={3} />
      )}
    </button>
  );
}

export function TransactionModal({ open, onClose, transaction, onDelete }) {
  const t = useT();
  const fmtDate = useDateFormat();
  const { currency } = useSettingsStore();
  const sym = currency === "VND" ? "₫" : "$";

  const isDuplicate = transaction?.intent === "duplicate";
  const txData = transaction?.data || transaction || null;

  const buildFormState = React.useCallback(
    () =>
      txData
        ? {
            ...txData,
            amount: txData.amount,
            walletId: txData.wallet_id || txData.walletId || "",
            toWalletId: txData.to_wallet_id || txData.toWalletId || "",
            categoryId: txData.category_id || txData.categoryId || "",
            contactId: txData.contact_id || txData.contactId || "",
            tripId: txData.trip_id || txData.tripId || "",
            linkedTransactionId:
              txData.linked_transaction_id || txData.linkedTransactionId || "",
            isDebt:
              txData.is_debt !== undefined ? !!txData.is_debt : !!txData.isDebt,
            date: isDuplicate
              ? toISODate(new Date())
              : format(new Date(txData.date || new Date()), "yyyy-MM-dd"),
          }
        : getEmptyForm(),
    [isDuplicate, txData],
  );
  const [form, setForm] = useState(buildFormState);
  const [quickBudgetOpen, setQuickBudgetOpen] = useState(false);
  const [quickBudgetAmount, setQuickBudgetAmount] = useState("");
  const { create, update } = useTransactionMutations();
  const { create: createBudget } = useBudgetMutations();
  const { data: wallets = [] } = useWallets();
  const { data: categoryTree = [] } = useCategories();
  const { data: contacts = [] } = useContacts();
  const { data: trips = [] } = useTrips();
  // Contact is "who this transaction's counterparty is" (who I paid / who paid
  // me), not a settlement key - the expense side is often paid to a vendor
  // while the income side comes back from individual people repaying their
  // share, so linking must search across all expenses, not just same-contact
  // ones.
  const canLinkRepayment = form.type === "income";
  const { data: linkableExpenses = [] } = useAllTransactions(
    { type: "expense" },
    { enabled: canLinkRepayment },
  );
  const toast = useToast();
  const parsedFormDate = useMemo(() => {
    try {
      return form.date ? parseISO(form.date) : new Date();
    } catch {
      return new Date();
    }
  }, [form.date]);
  const budgetMonth = getMonth(parsedFormDate) + 1;
  const budgetYear = getYear(parsedFormDate);
  const { data: budgets = [] } = useBudgets({ month: budgetMonth, year: budgetYear });
  const { data: goals = [] } = useGoals({ excludeStatus: "archived" });

  // Detect if selected category belongs to "Du lịch" tree
  const isTravelCategory = useMemo(() => {
    if (!form.categoryId) return false;
    const findTravelRoot = (nodes) => {
      for (const node of nodes) {
        if (
          node.name.toLowerCase().includes("du lịch") ||
          node.name.toLowerCase().includes("travel")
        ) {
          const ids = new Set();
          const collect = (n) => {
            ids.add(n.id);
            if (n.children) n.children.forEach(collect);
          };
          collect(node);
          return ids;
        }
        if (node.children) {
          const r = findTravelRoot(node.children);
          if (r) return r;
        }
      }
      return null;
    };
    const travelIds = findTravelRoot(categoryTree);
    return travelIds ? travelIds.has(form.categoryId) : false;
  }, [form.categoryId, categoryTree]);

  const flatCats = useMemo(() => {
    const flat = [];
    const traverse = (cats, level = 0) => {
      cats.forEach((c) => {
        flat.push({ ...c, label: (level > 0 ? "　" : "") + c.name });
        if (c.children) traverse(c.children, level + 1);
      });
    };
    traverse(categoryTree);
    return flat;
  }, [categoryTree]);

  const isEdit = !!txData?.id && !isDuplicate;
  const activeBudget = useMemo(
    () =>
      form.type === "expense"
        ? budgets.find(
            (budget) =>
              (budget.category_id || budget.category?.id) === form.categoryId,
          ) || null
        : null,
    [budgets, form.categoryId, form.type],
  );
  const hasBudgetOpportunity =
    form.type === "expense" && !!form.categoryId && !activeBudget;
  const activeBudgetPercent = useMemo(() => {
    if (!activeBudget) return 0;
    const amount = Number(activeBudget.amount || 0);
    const spent = Number(activeBudget.spent || 0);
    return amount > 0 ? Math.round((spent / amount) * 100) : 0;
  }, [activeBudget]);
  const linkedGoals = useMemo(
    () =>
      goals.filter(
        (goal) => goal.walletId && goal.walletId === form.walletId && goal.status !== "archived",
      ),
    [form.walletId, goals],
  );
  useEffect(() => {
    setForm(buildFormState());
  }, [buildFormState]);

  useEffect(() => {
    if (!isTravelCategory && form.tripId) {
      setForm((prev) => ({ ...prev, tripId: "" }));
    }
  }, [form.tripId, isTravelCategory]);

  useEffect(() => {
    if (form.type !== "transfer" && form.toWalletId) {
      setForm((prev) => ({ ...prev, toWalletId: "" }));
    }
  }, [form.toWalletId, form.type]);

  useEffect(() => {
    if (!canLinkRepayment && form.linkedTransactionId) {
      setForm((prev) => ({ ...prev, linkedTransactionId: "" }));
    }
  }, [canLinkRepayment, form.linkedTransactionId]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const parsedAmount = parseMoneyInput(form.amount);
      if (parsedAmount <= 0) {
        throw new Error(t("tx.errAmount"));
      }
      if (!form.walletId) {
        throw new Error(t("tx.errWallet"));
      }
      if (form.type !== "transfer" && !form.categoryId) {
        throw new Error(t("tx.errCategory"));
      }
      if (
        form.type === "transfer" &&
        (!form.toWalletId || form.toWalletId === form.walletId)
      ) {
        throw new Error(t("tx.errDestination"));
      }

      if (isEdit) {
        await update.mutateAsync({
          id: txData.id,
          ...form,
          contactId: form.contactId === OTHER_VALUE ? "" : form.contactId,
        });
      } else {
        await create.mutateAsync({
          ...form,
          contactId: form.contactId === OTHER_VALUE ? "" : form.contactId,
        });
      }
      toast(t(isEdit ? "tx.updated" : "tx.created"), "success");
      onClose();
    } catch (err) {
      toast(getErrorMessage(err, t("tx.saveError")), "error");
    }
  };

  const handleFormChange = (field, value) =>
    setForm((p) => ({ ...p, [field]: value }));

  const handleQuickBudgetCreate = async (event) => {
    event.preventDefault();
    try {
      await createBudget.mutateAsync({
        categoryId: form.categoryId,
        amount: quickBudgetAmount || form.amount,
        period: "monthly",
        rollover: false,
        startDate: `${budgetYear}-${String(budgetMonth).padStart(2, "0")}-01`,
      });
      toast(t("tx.budgetCreated"), "success");
      setQuickBudgetOpen(false);
      setQuickBudgetAmount("");
    } catch (err) {
      toast(getErrorMessage(err, t("tx.budgetError")), "error");
    }
  };

  const isSaving = create.isPending || update.isPending;
  const hasExtraDetails =
    !!form.linkedTransactionId;
  const budgetTone =
    activeBudgetPercent > 90 ? "danger" : activeBudgetPercent > 75 ? "warning" : "success";

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? t("tx.editTitle") : isDuplicate ? t("tx.duplicateTitle") : t("tx.newTitle")}
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <TypeSwitch value={form.type} onChange={(type) => handleFormChange("type", type)} />

        <Field label={t("tx.amountWith", { sym })}>
          <AmountInput
            placeholder="0"
            size="lg"
            classNames={{
              inputWrapper: "h-16 px-4",
              input: "text-3xl font-semibold tabular-nums tracking-tight placeholder:font-normal",
            }}
            value={form.amount}
            onChange={(e) => handleFormChange("amount", e.target.value)}
            required
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label={form.type === "transfer" ? t("tx.fromWallet") : t("common.wallet")}>
            <Autocomplete
              placeholder={t("tx.chooseWallet")}
              defaultFilter={viFilter}
              selectedKey={form.walletId || null}
              onSelectionChange={(key) => handleFormChange("walletId", key || "")}
              isRequired
            >
              {wallets.map((a) => (
                <AutocompleteItem key={a.id} textValue={a.name}>
                  {a.name}
                </AutocompleteItem>
              ))}
            </Autocomplete>
          </Field>
          <Field label={t("common.date")}>
            <CustomDatePicker
              value={form.date}
              onChange={(val) => handleFormChange("date", val)}
            />
          </Field>
        </div>

        {form.type === "transfer" ? (
          <Field label={t("tx.toWallet")}>
            <Autocomplete
              placeholder={t("tx.chooseDestination")}
              defaultFilter={viFilter}
              selectedKey={form.toWalletId || null}
              onSelectionChange={(key) => handleFormChange("toWalletId", key || "")}
              isRequired
            >
              {wallets
                .filter((a) => a.id !== form.walletId)
                .map((a) => (
                  <AutocompleteItem key={a.id} textValue={a.name}>
                    {a.name}
                  </AutocompleteItem>
                ))}
            </Autocomplete>
          </Field>
        ) : (
          <Field label={t("common.category")}>
            <Autocomplete
              placeholder={t("tx.chooseCategory")}
              defaultFilter={viFilter}
              selectedKey={form.categoryId || null}
              onSelectionChange={(key) => handleFormChange("categoryId", key || "")}
            >
              {flatCats.map((cat) => (
                <AutocompleteItem key={cat.id} textValue={cat.name}>
                  {cat.label}
                </AutocompleteItem>
              ))}
            </Autocomplete>
          </Field>
        )}

        {activeBudget && (
          <div className="rounded-2xl bg-muted p-3.5">
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="font-medium text-foreground">
                {t("tx.budgetNamed", { name: activeBudget.category?.name || t("common.category") })}
              </span>
              <span className="tabular-nums text-muted-foreground">
                {Number(activeBudget.spent || 0).toLocaleString()} / {Number(activeBudget.amount || 0).toLocaleString()} {sym} · {activeBudgetPercent}%
              </span>
            </div>
            <Progress value={Math.min(activeBudgetPercent, 100)} color={budgetTone} size="sm" className="mt-2" aria-label={t("dashboard.budgetUsed")} />
          </div>
        )}
        {hasBudgetOpportunity && (
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-warning/10 p-3.5">
            <p className="text-xs text-foreground">
              {t("tx.noBudgetIn", { month: fmtDate(parsedFormDate, "LLLL yyyy") })}
            </p>
            <Button
              type="button"
              size="sm"
              color="warning"
              variant="flat"
              onPress={() => {
                setQuickBudgetAmount(form.amount || "");
                setQuickBudgetOpen(true);
              }}
            >
              {t("budgets.createBudget")}
            </Button>
          </div>
        )}
        {isTravelCategory && (
          <Field label={t("transactions.trip")}>
            <Autocomplete
              placeholder={t("tx.chooseTrip")}
              defaultFilter={viFilter}
              selectedKey={form.tripId || null}
              onSelectionChange={(key) => handleFormChange("tripId", key || "")}
            >
              {trips.map((trip) => (
                <AutocompleteItem key={trip.id} textValue={trip.name}>
                  {trip.name}
                </AutocompleteItem>
              ))}
            </Autocomplete>
          </Field>
        )}

        <Field label={t("tx.forWho")}>
          <Autocomplete
            placeholder={t("tx.chooseContact")}
            defaultFilter={viFilter}
            selectedKey={form.contactId || null}
            onSelectionChange={(key) => handleFormChange("contactId", key || "")}
          >
            <AutocompleteItem key={OTHER_VALUE} textValue={t("tx.other")}>
              {t("tx.other")}
            </AutocompleteItem>
            {contacts.map((c) => (
              <AutocompleteItem key={c.id} textValue={c.name}>
                {c.name}
              </AutocompleteItem>
            ))}
          </Autocomplete>
          {form.contactId && form.contactId !== OTHER_VALUE && (
            <label htmlFor="isDebt" className="mt-2 flex min-h-11 cursor-pointer items-center gap-3 rounded-xl bg-field px-3.5 text-sm">
              <input
                type="checkbox"
                id="isDebt"
                checked={form.isDebt}
                onChange={(e) => handleFormChange("isDebt", e.target.checked)}
                className="h-4 w-4 accent-[var(--primary)]"
              />
              {t("transactions.recordAsDebt")}
            </label>
          )}
        </Field>

        <Field label={t("tx.note")}>
          <Textarea
            placeholder={t("tx.notePlaceholder")}
            value={form.description || ""}
            onChange={(e) => handleFormChange("description", e.target.value)}
            rows={3}
            inputClassName="min-h-24 text-base leading-relaxed"
          />
        </Field>

        {canLinkRepayment && (
        <details className="group rounded-2xl bg-muted" open={hasExtraDetails || undefined}>
          <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
            {t("tx.moreDetails")}
            <span className="text-xs font-normal text-muted-foreground">
              {t("tx.repayment")}
              <span className="ml-1 inline-block transition-transform group-open:rotate-180" aria-hidden="true">⌄</span>
            </span>
          </summary>
          <div className="space-y-4 px-4 pb-4">
            {canLinkRepayment && (
              <Field label={t("tx.repaymentFor")}>
                <Autocomplete
                  placeholder={t("tx.chooseEarlier")}
                  defaultFilter={viFilter}
                  selectedKey={form.linkedTransactionId || null}
                  onSelectionChange={(key) => handleFormChange("linkedTransactionId", key || "")}
                >
                  {linkableExpenses.map((expense) => (
                    <AutocompleteItem key={expense.id} textValue={expense.description || t("transactions.expense")}>
                      {`${fmtDate(new Date(expense.date), "d MMM")} • ${Number(expense.amount).toLocaleString()} ${sym} • ${expense.description || t("transactions.expense")}`}
                    </AutocompleteItem>
                  ))}
                </Autocomplete>
                <p className="mt-1 text-xs text-muted-foreground">
                  {t("tx.repaymentHint")}
                </p>
              </Field>
            )}
          </div>
        </details>
        )}

        {linkedGoals.length > 0 && (
          <div className="rounded-2xl bg-success/10 p-3.5">
            <p className="text-xs font-medium text-foreground">{t("tx.goalsFunded")}</p>
            <ul className="mt-2 space-y-1">
              {linkedGoals.map((goal) => (
                <li key={goal.id} className="flex items-center justify-between gap-3 text-xs">
                  <span className="truncate">{goal.name}</span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">{Number(goal.percentage || 0)}%</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="sticky bottom-0 -mx-5 flex gap-2 border-t border-border bg-popover px-5 pt-3 pb-1 sm:-mx-6 sm:px-6">
          {isEdit && onDelete && (
            <Button
              isIconOnly
              color="danger"
              variant="flat"
              aria-label={t("transactions.deleteTitle")}
              title={t("transactions.deleteTitle")}
              onPress={() => onDelete(txData.id)}
              isDisabled={isSaving}
            >
              <TrashIcon className="h-5 w-5" />
            </Button>
          )}
          <Button variant="light" className="ml-auto hidden sm:inline-flex" onPress={onClose} isDisabled={isSaving}>
            {t("common.cancel")}
          </Button>
          <Button color="primary" type="submit" size="lg" className="flex-1 sm:h-10 sm:flex-none sm:text-sm" isLoading={isSaving}>
            {isEdit ? t("common.saveChanges") : isDuplicate ? t("transactions.duplicate") : t("transactions.addTransaction")}
          </Button>
        </div>
      </form>
      {quickBudgetOpen && (
        <QuickBudgetModal
          open
          onClose={() => setQuickBudgetOpen(false)}
          categoryName={flatCats.find((category) => category.id === form.categoryId)?.name}
          amount={quickBudgetAmount}
          onAmountChange={setQuickBudgetAmount}
          onSubmit={handleQuickBudgetCreate}
          isSaving={createBudget.isPending}
        />
      )}
    </Modal>
  );
}

const TYPE_OPTIONS = [
  { key: "expense", active: "text-destructive dark:text-red-400" },
  { key: "income", active: "text-success dark:text-green-400" },
  { key: "transfer", active: "text-foreground" },
];

function TypeSwitch({ value, onChange }) {
  const t = useT();
  const groupRef = React.useRef(null);
  // the white pill springs to the chosen type
  const pillRef = useSlidingIndicator(groupRef, '[aria-checked="true"]', [value]);
  return (
    <div ref={groupRef} role="radiogroup" aria-label={t("tx.typeLabel")} className="relative grid grid-cols-3 gap-1 rounded-full bg-muted p-1">
      <span ref={pillRef} aria-hidden="true" className="pointer-events-none absolute left-0 top-0 rounded-full bg-raised opacity-0 shadow-sm" />
      {TYPE_OPTIONS.map((option) => {
        const checked = value === option.key;
        return (
          <button
            key={option.key}
            type="button"
            role="radio"
            aria-checked={checked}
            onClick={() => onChange(option.key)}
            className={`relative z-[1] h-10 rounded-full text-sm font-medium transition-colors ${checked ? option.active : "text-muted-foreground hover:text-foreground"}`}
          >
            {t(`transactions.${option.key}`)}
          </button>
        );
      })}
    </div>
  );
}

function collectCategoryAndDescendantIds(categories, selectedId) {
  if (!selectedId || selectedId === "all") return [];

  const findNode = (nodes) => {
    for (const node of nodes || []) {
      if (node.id === selectedId) return node;
      const childMatch = findNode(node.children);
      if (childMatch) return childMatch;
    }
    return null;
  };

  const collectIds = (node) => [
    node.id,
    ...((node.children || []).flatMap((child) => collectIds(child))),
  ];

  const selectedNode = findNode(categories);
  return selectedNode ? collectIds(selectedNode) : [selectedId];
}

function buildFiltersFromLocation(location) {
  const searchParams = new URLSearchParams(location.search);
  return {
    type: searchParams.get("type") || "all",
    search: searchParams.get("search") || "",
    walletId: searchParams.get("wallet_id") || "all",
    categoryId: searchParams.get("category_id") || searchParams.get("categoryId") || "all",
    contactId: searchParams.get("contact_id") || "all",
    sortDate: searchParams.get("sortDate") || TRANSACTION_SORT_MODES.NEWEST,
    dateFrom: searchParams.get("date_from") || "",
    dateTo: searchParams.get("date_to") || "",
  };
}

const MIXED_VALUE = "__mixed__";
const NONE_VALUE = "__none__";
const OTHER_VALUE = "__other__";

function getCommonValue(rows, getValue) {
  if (rows.length === 0) return "";
  const first = getValue(rows[0]) ?? "";
  return rows.every((row) => (getValue(row) ?? "") === first)
    ? String(first)
    : MIXED_VALUE;
}

function BulkEditModal({
  open,
  onClose,
  transactions,
  wallets,
  flatCats,
  contacts,
  trips,
  onApply,
  isSaving,
}) {
  const { currency } = useSettingsStore();
  const t = useT();
  const sym = currency === "VND" ? "₫" : "$";
  const [touchedFields, setTouchedFields] = useState(new Set([]));
  const [form, setForm] = useState(() => ({
    amount: getCommonValue(transactions, (tx) => tx.amount),
    type: getCommonValue(transactions, (tx) => tx.type),
    date: getCommonValue(transactions, (tx) => tx.date),
    walletId: getCommonValue(transactions, (tx) => tx.wallet_id),
    toWalletId: getCommonValue(transactions, (tx) => tx.to_wallet_id),
    categoryId: getCommonValue(transactions, (tx) => tx.category_id),
    contactId: getCommonValue(transactions, (tx) => tx.contact_id),
    tripId: getCommonValue(transactions, (tx) => tx.trip_id),
    description: getCommonValue(transactions, (tx) => tx.description),
    isDebt: getCommonValue(transactions, (tx) => String(!!tx.is_debt)),
  }));

  const markTouched = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setTouchedFields((prev) => new Set(prev).add(field));
  };

  const getDisplayValue = (field) =>
    form[field] === MIXED_VALUE && !touchedFields.has(field) ? "" : form[field];

  const mixedHint = (field) =>
    form[field] === MIXED_VALUE &&
    !touchedFields.has(field) && (
      <p className="mt-1 text-xs font-medium text-amber-500">
        {t("transactions.mixedHint")}
      </p>
    );

  const buildPatch = () => {
    const patch = {};
    if (touchedFields.has("amount") && form.amount !== "") {
      patch.amount = parseMoneyInput(form.amount);
    }
    if (touchedFields.has("type")) {
      patch.type = form.type;
      if (form.type !== "transfer") patch.to_wallet_id = null;
    }
    if (touchedFields.has("date") && form.date) patch.date = form.date;
    if (touchedFields.has("walletId") && form.walletId) {
      patch.wallet_id = form.walletId;
    }
    if (touchedFields.has("toWalletId")) {
      patch.to_wallet_id =
        form.toWalletId && form.toWalletId !== NONE_VALUE
          ? form.toWalletId
          : null;
    }
    if (touchedFields.has("categoryId")) {
      patch.category_id =
        form.categoryId && form.categoryId !== NONE_VALUE
          ? form.categoryId
          : null;
    }
    if (touchedFields.has("contactId")) {
      patch.contact_id =
        form.contactId && form.contactId !== NONE_VALUE ? form.contactId : null;
    }
    if (touchedFields.has("tripId")) {
      patch.trip_id =
        form.tripId && form.tripId !== NONE_VALUE ? form.tripId : null;
    }
    if (touchedFields.has("description")) {
      patch.description = form.description || null;
    }
    if (touchedFields.has("isDebt")) {
      patch.is_debt = form.isDebt === "true";
    }
    return patch;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const patch = buildPatch();
    if (Object.keys(patch).length === 0) return;
    await onApply(patch);
  };

  const selectedType = getDisplayValue("type");

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("transactions.bulkEditTitle").replace(
        "{count}",
        transactions.length,
      )}
      size="lg"
    >
      <form onSubmit={handleSubmit} className="pb-4 space-y-4">
        <div className="rounded-3xl border border-amber-400/20 bg-amber-400/10 p-4">
          <p className="text-sm font-semibold text-foreground">
            {t("transactions.bulkEditRule")}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("transactions.bulkEditRuleDesc")}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field label={`${t("transactions.amount")} (${sym})`}>
            <AmountInput
              placeholder={
                form.amount === MIXED_VALUE ? t("transactions.mixed") : "0"
              }
              value={getDisplayValue("amount")}
              onChange={(event) => markTouched("amount", event.target.value)}
            />
            {mixedHint("amount")}
          </Field>
          <Field label={t("transactions.type")}>
            <Select
              placeholder={t("transactions.mixed")}
              selectedKeys={form.type ? [form.type] : []}
              disabledKeys={[MIXED_VALUE]}
              onSelectionChange={(keys) =>
                markTouched("type", Array.from(keys)[0])
              }
              variant="flat"
            >
              <SelectItem key={MIXED_VALUE}>
                {t("transactions.mixed")}
              </SelectItem>
              <SelectItem key="expense">{t("transactions.expense")}</SelectItem>
              <SelectItem key="income">{t("transactions.income")}</SelectItem>
              <SelectItem key="transfer">{t("transactions.transfer")}</SelectItem>
            </Select>
            {mixedHint("type")}
          </Field>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field label={t("transactions.date")}>
            <CustomDatePicker
              value={getDisplayValue("date")}
              onChange={(value) => markTouched("date", value)}
            />
            {mixedHint("date")}
          </Field>
          <Field label={t("transactions.wallet")}>
            <Autocomplete
              placeholder={
                form.walletId === MIXED_VALUE
                  ? t("transactions.mixed")
                  : t("transactions.searchWallet")
              }
              defaultFilter={viFilter}
              selectedKey={
                form.walletId === MIXED_VALUE ? null : form.walletId || null
              }
              onSelectionChange={(key) => markTouched("walletId", key || "")}
              variant="flat"
            >
              {wallets.map((wallet) => (
                <AutocompleteItem key={wallet.id} textValue={wallet.name}>
                  {wallet.name}
                </AutocompleteItem>
              ))}
            </Autocomplete>
            {mixedHint("walletId")}
          </Field>
        </div>

        {(selectedType === "transfer" || form.toWalletId === MIXED_VALUE) && (
          <Field label={t("transactions.toWallet")}>
            <Autocomplete
              placeholder={
                form.toWalletId === MIXED_VALUE
                  ? t("transactions.mixed")
                  : t("transactions.searchDestination")
              }
              defaultFilter={viFilter}
              selectedKey={
                form.toWalletId === MIXED_VALUE ? null : form.toWalletId || null
              }
              onSelectionChange={(key) => markTouched("toWalletId", key || "")}
              variant="flat"
            >
              <AutocompleteItem
                key={NONE_VALUE}
                textValue={t("transactions.noDestination")}
              >
                {t("transactions.noDestination")}
              </AutocompleteItem>
              {wallets.map((wallet) => (
                <AutocompleteItem key={wallet.id} textValue={wallet.name}>
                  {wallet.name}
                </AutocompleteItem>
              ))}
            </Autocomplete>
            {mixedHint("toWalletId")}
          </Field>
        )}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field label={t("transactions.category")}>
            <Autocomplete
              placeholder={
                form.categoryId === MIXED_VALUE
                  ? t("transactions.mixed")
                  : t("transactions.searchCategory")
              }
              defaultFilter={viFilter}
              selectedKey={
                form.categoryId === MIXED_VALUE ? null : form.categoryId || null
              }
              onSelectionChange={(key) =>
                markTouched("categoryId", key || NONE_VALUE)
              }
              variant="flat"
            >
              <AutocompleteItem
                key={NONE_VALUE}
                textValue={t("transactions.noCategory")}
              >
                {t("transactions.noCategory")}
              </AutocompleteItem>
              {flatCats.map((cat) => (
                <AutocompleteItem key={cat.id} textValue={cat.name}>
                  {cat.label}
                </AutocompleteItem>
              ))}
            </Autocomplete>
            {mixedHint("categoryId")}
          </Field>
          <Field label={t("transactions.contact")}>
            <Autocomplete
              placeholder={
                form.contactId === MIXED_VALUE
                  ? t("transactions.mixed")
                  : t("transactions.searchContact")
              }
              defaultFilter={viFilter}
              selectedKey={
                form.contactId === MIXED_VALUE ? null : form.contactId || null
              }
              onSelectionChange={(key) =>
                markTouched("contactId", key || NONE_VALUE)
              }
              variant="flat"
            >
              <AutocompleteItem
                key={NONE_VALUE}
                textValue={t("transactions.noContact")}
              >
                {t("transactions.noContact")}
              </AutocompleteItem>
              {contacts.map((contact) => (
                <AutocompleteItem key={contact.id} textValue={contact.name}>
                  {contact.name}
                </AutocompleteItem>
              ))}
            </Autocomplete>
            {mixedHint("contactId")}
          </Field>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field label={t("transactions.trip")}>
            <Autocomplete
              placeholder={
                form.tripId === MIXED_VALUE
                  ? t("transactions.mixed")
                  : t("transactions.searchTrip")
              }
              defaultFilter={viFilter}
              selectedKey={form.tripId === MIXED_VALUE ? null : form.tripId || null}
              onSelectionChange={(key) => markTouched("tripId", key || NONE_VALUE)}
              variant="flat"
            >
              <AutocompleteItem
                key={NONE_VALUE}
                textValue={t("transactions.noTrip")}
              >
                {t("transactions.noTrip")}
              </AutocompleteItem>
              {trips.map((trip) => (
                <AutocompleteItem key={trip.id} textValue={trip.name}>
                  {trip.name}
                </AutocompleteItem>
              ))}
            </Autocomplete>
            {mixedHint("tripId")}
          </Field>
          <Field label={t("transactions.debtFlag")}>
            <Select
              placeholder={t("transactions.mixed")}
              selectedKeys={form.isDebt ? [form.isDebt] : []}
              disabledKeys={[MIXED_VALUE]}
              onSelectionChange={(keys) =>
                markTouched("isDebt", Array.from(keys)[0])
              }
              variant="flat"
            >
              <SelectItem key={MIXED_VALUE}>
                {t("transactions.mixed")}
              </SelectItem>
              <SelectItem key="false">{t("transactions.notDebt")}</SelectItem>
              <SelectItem key="true">{t("transactions.recordAsDebt")}</SelectItem>
            </Select>
            {mixedHint("isDebt")}
          </Field>
        </div>

        <Field label={t("transactions.description")}>
          <Textarea
            rows={2}
            placeholder={
              form.description === MIXED_VALUE
                ? t("transactions.mixed")
                : t("transactions.optional")
            }
            value={getDisplayValue("description")}
            onChange={(event) =>
              markTouched("description", event.target.value)
            }
          />
          {mixedHint("description")}
        </Field>

        <div className="flex justify-end gap-2 border-t border-border pt-4">
          <Button variant="light" onPress={onClose}>
            {t("common.cancel")}
          </Button>
          <Button
            color="primary"
            type="submit"
            isDisabled={touchedFields.size === 0}
            isLoading={isSaving}
          >
            {t("transactions.applyToRows").replace(
              "{count}",
              transactions.length,
            )}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function Transactions() {
  const location = useLocation();
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [selectedRowKeys, setSelectedRowKeys] = useState(new Set([]));
  const [bulkEditOpen, setBulkEditOpen] = useState(false);
  const [filters, setFilters] = useState(() => buildFiltersFromLocation(location));
  // Re-sync filters when the URL query changes (e.g. a Dashboard link while
  // this page is open). Adjusting state during render avoids an extra effect pass.
  const [syncedSearch, setSyncedSearch] = useState(location.search);
  if (syncedSearch !== location.search) {
    setSyncedSearch(location.search);
    setFilters(buildFiltersFromLocation(location));
    setPage(1);
  }
  const [modal, setModal] = useState(null); // null | 'new' | transaction
  const [confirmDel, setConfirmDel] = useState(null);
  const [confirmBulkDel, setConfirmBulkDel] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const toast = useToast();
  const t = useT();
  const fmtDate = useDateFormat();
  const routeDraftTransaction = location.state?.openTransaction || null;
  const activeModal = modal || routeDraftTransaction;


  const updateFilter = (k, v) => {
    setFilters((prev) => ({ ...prev, [k]: v }));
    setPage(1);
  };

  const {
    remove,
    bulkUpdate,
    bulkDuplicate,
    bulkDelete,
    restoreDeleted,
  } = useTransactionMutations();
  const { data: wallets = [] } = useWallets();
  const { data: categoryTree = [] } = useCategories();
  const { data: contacts = [] } = useContacts();
  const { data: trips = [] } = useTrips();

  const selectedCategoryIds = useMemo(
    () => collectCategoryAndDescendantIds(categoryTree, filters.categoryId),
    [categoryTree, filters.categoryId],
  );

  const params = {
    page,
    limit: 50,
    ...(filters.type !== "all" && { type: filters.type }),
    ...(filters.search && { search: filters.search }),
    ...(filters.walletId !== "all" && { wallet_id: filters.walletId }),
    ...(filters.dateFrom && { date_from: filters.dateFrom }),
    ...(filters.dateTo && { date_to: filters.dateTo }),
    ...(selectedCategoryIds.length > 0 && { category_ids: selectedCategoryIds }),
    ...(filters.contactId !== "all" && { contact_id: filters.contactId }),
    sortDate: filters.sortDate,
  };

  const { data, isLoading } = useTransactions(params);

  const txs = useMemo(() => data?.data || [], [data?.data]);
  const tableRows = useMemo(
    () =>
      txs.map((tx) => ({
        ...tx,
        isSelected: selectedRowKeys.has(tx.id),
      })),
    [selectedRowKeys, txs],
  );
  const totalPages = data?.totalPages || 1;

  const selectedRows = useMemo(
    () => txs.filter((tx) => selectedRowKeys.has(tx.id)),
    [selectedRowKeys, txs],
  );
  const selectedCount = selectedRows.length;
  const visibleIds = useMemo(() => txs.map((tx) => tx.id), [txs]);
  const allVisibleSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selectedRowKeys.has(id));
  const someVisibleSelected =
    visibleIds.some((id) => selectedRowKeys.has(id)) && !allVisibleSelected;

  const flatCats = useMemo(() => {
    const flat = [];
    const traverse = (cats, level = 0) => {
      cats.forEach((c) => {
        flat.push({ ...c, label: (level > 0 ? "　" : "") + c.name });
        if (c.children) traverse(c.children, level + 1);
      });
    };
    traverse(categoryTree);
    return flat;
  }, [categoryTree]);

  const handleDelete = async () => {
    try {
      await remove.mutateAsync(confirmDel);
      toast("Deleted", "success");
    } catch {
      toast("Error deleting", "error");
    }
    setConfirmDel(null);
  };

  const clearBulkSelection = () => {
    setSelectedRowKeys(new Set([]));
  };

  const toggleRowSelection = React.useCallback((id, selected) => {
    setSelectedRowKeys((previous) => {
      const next = new Set(previous);
      const shouldSelect = selected ?? !previous.has(id);
      if (shouldSelect) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  const toggleVisibleSelection = React.useCallback((selected) => {
    setSelectedRowKeys((previous) => {
      const next = new Set(previous);
      visibleIds.forEach((id) => {
        if (selected) next.add(id);
        else next.delete(id);
      });
      return next;
    });
  }, [visibleIds]);

  const handleBulkUpdate = async (patch) => {
    if (selectedRows.length === 0 || Object.keys(patch).length === 0) return;
    const ids = selectedRows.map((tx) => tx.id);

    try {
      await bulkUpdate.mutateAsync({
        ids,
        patch,
      });
      const count = selectedRows.length;
      setBulkEditOpen(false);
      clearBulkSelection();
      toast(t("transactions.bulkUpdated").replace("{count}", count), "success");
    } catch {
      toast(t("transactions.bulkUpdateError"), "error");
    }
  };

  const handleBulkDuplicate = async () => {
    if (selectedRows.length === 0) return;
    const rowsToDuplicate = JSON.parse(JSON.stringify(selectedRows));

    try {
      await bulkDuplicate.mutateAsync({
        transactions: rowsToDuplicate,
        date: toISODate(new Date()),
      });
      const count = selectedRows.length;
      clearBulkSelection();
      toast(t("transactions.bulkDuplicated").replace("{count}", count), "success");
    } catch {
      toast(t("transactions.bulkDuplicateError"), "error");
    }
  };

  const handleBulkDelete = async () => {
    if (selectedRows.length === 0) return;
    const deletedRows = JSON.parse(JSON.stringify(selectedRows));
    const ids = selectedRows.map((tx) => tx.id);

    try {
      await bulkDelete.mutateAsync(ids);
      const count = selectedRows.length;
      setConfirmBulkDel(false);
      clearBulkSelection();
      toast(t("transactions.bulkDeleted").replace("{count}", count), "success", {
        duration: 9000,
        actionLabel: t("transactions.undo"),
        onAction: async () => {
          try {
            await restoreDeleted.mutateAsync(deletedRows);
            toast(t("transactions.bulkDeleteUndone"), "success");
          } catch {
            toast(t("transactions.bulkDeleteUndoError"), "error");
          }
        },
      });
    } catch {
      toast(t("transactions.bulkDeleteError"), "error");
      setConfirmBulkDel(false);
    }
  };

  const handleExport = () => {
    window.open("/api/export/transactions/csv", "_blank");
  };

  const renderCell = React.useCallback((tx, columnKey) => {
    const cellValue = tx[columnKey];

    switch (columnKey) {
      case "select":
        return (
          <SelectionBox
            label={t("tx.selectRow", { name: tx.description || tx.id })}
            isSelected={!!tx.isSelected}
            onChange={() => toggleRowSelection(tx.id)}
          />
        );
      case "date":
        return (
          <div className="flex flex-col">
            <p className="text-sm font-medium text-foreground">
              {fmtDate(parseISO(tx.date), "d MMM yyyy")}
            </p>
            <p className="text-xs text-muted-foreground capitalize">
              {fmtDate(parseISO(tx.date), "EEEE")}
            </p>
          </div>
        );
      case "wallet":
        return (
          <div className="flex flex-col">
            <p className="text-sm text-foreground">
              {tx.wallet?.name || "—"}
            </p>
            {tx.type === "transfer" && tx.to_wallet && (
              <p className="text-xs text-muted-foreground">
                → {tx.to_wallet.name}
              </p>
            )}
          </div>
        );
      case "amount":
        return <AmountDisplay amount={Number(tx.amount)} type={tx.type} />;
      case "category":
        return (
          <span className="inline-flex items-center gap-2 text-sm">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: tx.category?.color || "var(--muted-foreground)" }} />
            <span className="truncate">{tx.category?.name || t("common.uncategorized")}</span>
          </span>
        );
      case "contact":
        return (
          <div className="flex items-center gap-2">
            <span className="text-sm">{tx.contact?.name || "—"}</span>
            {tx.is_debt && (
              <Chip size="sm" color="primary" className="h-5">
                {t("tx.debt")}
              </Chip>
            )}
            {tx.linked_transaction_id && (
              <Chip size="sm" color="success" className="h-5">
                {t("tx.repayment")}
              </Chip>
            )}
          </div>
        );
      case "description":
        return (
          <p
            className="text-sm text-muted-foreground max-w-[220px] truncate"
            title={tx.description}
          >
            {tx.description || "—"}
          </p>
        );
      case "actions":
        return (
          <div className="relative flex items-center gap-1">
            <Tooltip content={t("common.edit")}>
              <Button
                isIconOnly
                size="sm"
                variant="light"
                onClick={() => setModal({ intent: "edit", data: tx })}
              >
                <PencilIcon className="h-4 w-4 text-muted-foreground" />
              </Button>
            </Tooltip>
            <Tooltip content={t("transactions.duplicate")}>
              <Button
                isIconOnly
                size="sm"
                variant="light"
                onClick={() => setModal({ intent: "duplicate", data: tx })}
              >
                <DocumentDuplicateIcon className="h-4 w-4 text-muted-foreground" />
              </Button>
            </Tooltip>
            <Tooltip color="danger" content={t("common.delete")}>
              <Button
                isIconOnly
                size="sm"
                variant="light"
                color="danger"
                onClick={() => setConfirmDel(tx.id)}
              >
                <TrashIcon className="h-4 w-4 text-muted-foreground hover:text-destructive" />
              </Button>
            </Tooltip>
          </div>
        );
      default:
        return cellValue;
    }
  }, [toggleRowSelection, t, fmtDate]);

  const columns = useMemo(
    () =>
      [
        { id: "select", size: 56 },
        { id: "date", header: t("common.date"), size: 140 },
        { id: "wallet", header: t("common.wallet"), size: 120 },
        { id: "amount", header: t("tx.typeAmount"), size: 150 },
        { id: "category", header: t("common.category"), size: 150 },
        { id: "contact", header: t("transactions.contact"), size: 150 },
        { id: "description", header: t("tx.note") },
        { id: "actions", header: t("transactions.actions"), size: 96 },
      ].map((col) => ({
        ...col,
        header:
          col.id === "select"
            ? () => (
                <SelectionBox
                  label={t("tx.selectAll")}
                  isSelected={allVisibleSelected}
                  isIndeterminate={someVisibleSelected}
                  onChange={toggleVisibleSelection}
                />
              )
            : col.header,
        cell: ({ row }) => renderCell(row.original, col.id),
      })),
    [allVisibleSelected, someVisibleSelected, toggleVisibleSelection, renderCell, t],
  );

  const handleModalClose = React.useCallback(() => {
    setModal(null);
    if (routeDraftTransaction) {
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.pathname, navigate, routeDraftTransaction]);

  const activeFilterCount = ["type", "walletId", "categoryId", "contactId"].filter(
    (key) => filters[key] && filters[key] !== "all",
  ).length;
  const dayGroups = useMemo(() => {
    const groups = [];
    txs.forEach((tx) => {
      const key = tx.date?.slice(0, 10);
      const last = groups[groups.length - 1];
      if (last && last.key === key) last.items.push(tx);
      else groups.push({ key, items: [tx] });
    });
    return groups;
  }, [txs]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("transactions.title")}
        subtitle={t("tx.subtitle")}
        actions={
          <>
            <Button
              color="surface"
              startContent={<ArrowDownTrayIcon className="h-4 w-4" />}
              onClick={handleExport}
            >
              {t("tx.export")}
            </Button>
            <Button
              color="primary"
              className="hidden md:inline-flex"
              startContent={<PlusIcon className="h-4 w-4" />}
              onClick={() => setModal("new")}
            >
              {t("transactions.addTransaction")}
            </Button>
          </>
        }
      />

      <Panel
        title={t("tx.allTransactions")}
        subtitle={data?.total != null ? t("tx.results", { n: data.total.toLocaleString() }) : undefined}
        actions={
          <Button
            size="sm"
            color="surface"
            className="md:hidden"
            startContent={<FunnelIcon className="h-4 w-4" />}
            aria-expanded={filtersOpen}
            onPress={() => setFiltersOpen((v) => !v)}
          >
            {t("tx.filters")}{activeFilterCount > 0 ? ` · ${activeFilterCount}` : ""}
          </Button>
        }
      >
        <div className="space-y-3 px-1 pb-3">
          <Input
            isClearable
            placeholder={t("tx.searchPlaceholder")}
            aria-label={t("tx.searchLabel")}
            startContent={<MagnifyingGlassIcon className="h-4 w-4 text-muted-foreground" />}
            value={filters.search}
            onValueChange={(v) => updateFilter("search", v)}
            classNames={{ inputWrapper: "border-transparent" }}
          />
          <div className={`${filtersOpen ? "grid" : "hidden"} grid-cols-1 gap-3 sm:grid-cols-2 md:grid md:grid-cols-3 xl:grid-cols-5`}>
            <Select
              aria-label={t("tx.typeLabel")}
              placeholder={t("transactions.type")}
              triggerClassName="border-transparent"
              selectedKeys={[filters.type]}
              onSelectionChange={(keys) => updateFilter("type", Array.from(keys)[0])}
            >
              <SelectItem key="all">{t("transactions.allTypes")}</SelectItem>
              <SelectItem key="income">{t("transactions.income")}</SelectItem>
              <SelectItem key="expense">{t("transactions.expense")}</SelectItem>
              <SelectItem key="transfer">{t("transactions.transfer")}</SelectItem>
            </Select>
            <Autocomplete
              placeholder={t("dashboard.allWallets")}
              aria-label={t("tx.filterWallet")}
              defaultFilter={viFilter}
              selectedKey={filters.walletId === "all" ? null : filters.walletId}
              onSelectionChange={(key) => updateFilter("walletId", key || "all")}
            >
              {wallets.map((w) => (
                <AutocompleteItem key={w.id} textValue={w.name}>
                  {w.name}
                </AutocompleteItem>
              ))}
            </Autocomplete>
            <Autocomplete
              placeholder={t("travel.allCategories")}
              aria-label={t("tx.filterCategory")}
              defaultFilter={viFilter}
              selectedKey={filters.categoryId === "all" ? null : filters.categoryId}
              onSelectionChange={(key) => updateFilter("categoryId", key || "all")}
            >
              {flatCats.map((cat) => (
                <AutocompleteItem key={cat.id} textValue={cat.name}>
                  {cat.label}
                </AutocompleteItem>
              ))}
            </Autocomplete>
            <Autocomplete
              placeholder={t("tx.allContacts")}
              aria-label={t("tx.filterContact")}
              defaultFilter={viFilter}
              selectedKey={filters.contactId === "all" ? null : filters.contactId}
              onSelectionChange={(key) => updateFilter("contactId", key || "all")}
            >
              {contacts.map((c) => (
                <AutocompleteItem key={c.id} textValue={c.name}>
                  {c.name}
                </AutocompleteItem>
              ))}
            </Autocomplete>
            <Select
              aria-label={t("tx.sortBy")}
              placeholder={t("tx.sortBy")}
              triggerClassName="border-transparent"
              selectedKeys={[filters.sortDate]}
              onSelectionChange={(keys) => updateFilter("sortDate", Array.from(keys)[0])}
            >
              <SelectItem key={TRANSACTION_SORT_MODES.NEWEST}>{t("tx.newestFirst")}</SelectItem>
              <SelectItem key={TRANSACTION_SORT_MODES.OLDEST}>{t("tx.oldestFirst")}</SelectItem>
              <SelectItem key={TRANSACTION_SORT_MODES.UPDATED_NEWEST}>{t("travel.updatedNewest")}</SelectItem>
              <SelectItem key={TRANSACTION_SORT_MODES.UPDATED_OLDEST}>{t("travel.updatedOldest")}</SelectItem>
            </Select>
          </div>

          {(filters.dateFrom || filters.dateTo) && (
            <div className="flex items-center justify-between gap-3 rounded-full bg-card py-1.5 pl-4 pr-1.5 text-sm">
              <span>
                {t("tx.showing")}{" "}
                <span className="font-medium">
                  {filters.dateFrom && filters.dateTo
                    ? fmtDate(parseISO(filters.dateFrom), "LLLL yyyy")
                    : t("tx.selectedPeriod")}
                </span>
              </span>
              <Button
                size="sm"
                variant="light"
                onPress={() => {
                  setFilters((prev) => ({ ...prev, dateFrom: "", dateTo: "" }));
                  setPage(1);
                }}
              >
                {t("tx.clearPeriod")}
              </Button>
            </div>
          )}
        </div>

        {selectedCount > 0 && (
          <div className="mb-3 flex flex-col gap-3 rounded-[22px] bg-inverse p-3 pl-5 text-inverse-foreground sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-sm font-medium">
                {t("transactions.selectedCount").replace("{count}", selectedCount)}
              </p>
              <p className="text-xs text-inverse-foreground/60">{t("transactions.bulkActionHint")}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" color="primary" startContent={<PencilIcon className="h-4 w-4" />} onPress={() => setBulkEditOpen(true)}>
                {t("common.edit")}
              </Button>
              <Button
                size="sm"
                className="bg-white/10 text-inverse-foreground hover:bg-white/15"
                isLoading={bulkDuplicate.isPending}
                startContent={<DocumentDuplicateIcon className="h-4 w-4" />}
                onPress={handleBulkDuplicate}
              >
                {t("transactions.duplicate")}
              </Button>
              <Button
                size="sm"
                color="danger"
                isLoading={bulkDelete.isPending}
                startContent={<TrashIcon className="h-4 w-4" />}
                onPress={() => setConfirmBulkDel(true)}
              >
                {t("common.delete")}
              </Button>
              <Button size="sm" variant="light" className="text-inverse-foreground hover:bg-white/10" onPress={clearBulkSelection}>
                {t("ui.clear")}
              </Button>
            </div>
          </div>
        )}

        {/* Desktop: full table */}
        <div className="hidden overflow-hidden rounded-[22px] bg-card md:block">
          <DataTable
            ariaLabel={t("tx.tableLabel")}
            columns={columns}
            data={tableRows}
            isLoading={isLoading}
            getRowId={(row) => row.id}
            isRowSelected={(row) => row.isSelected}
            minWidth={980}
            empty={
              <EmptyState
                icon={ArrowsRightLeftIcon}
                title={t("tx.noneFound")}
                description={t("tx.noneFoundDesc")}
              />
            }
          />
        </div>

        {/* Phones: list grouped by day; tap a row to edit */}
        <div className="space-y-3 md:hidden">
          {isLoading && txs.length === 0 ? (
            <div className="space-y-2 rounded-[22px] bg-card p-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-12 animate-pulse rounded-xl bg-muted" />
              ))}
            </div>
          ) : txs.length === 0 ? (
            <div className="rounded-[22px] bg-card">
              <EmptyState
                icon={ArrowsRightLeftIcon}
                title={t("tx.noneFound")}
                description={t("tx.noneFoundDesc")}
              />
            </div>
          ) : (
            dayGroups.map((group) => (
              <section key={group.key} className="rounded-[22px] bg-card p-2">
                <h3 className="px-2 pb-1 pt-1.5 text-xs font-medium text-muted-foreground">
                  {group.key ? fmtDate(parseISO(group.key), "EEEE, d MMM") : t("tx.noDate")}
                </h3>
                <ul>
                  {group.items.map((tx) => (
                    <li key={tx.id}>
                      <button
                        type="button"
                        onClick={() => setModal({ intent: "edit", data: tx })}
                        className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left active:bg-muted"
                      >
                        <span
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
                          style={{
                            backgroundColor: (tx.category?.color || "#737373") + "1f",
                            color: tx.category?.color || "#737373",
                          }}
                        >
                          {tx.type === "transfer" ? (
                            <ArrowsRightLeftIcon className="h-4 w-4" />
                          ) : (
                            <DynamicIcon name={tx.category?.icon} className="h-4 w-4" />
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">
                            {tx.description || tx.category?.name || (tx.type === "transfer" ? t("transactions.transfer") : t("common.transaction"))}
                          </span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {tx.type === "transfer"
                              ? `${tx.wallet?.name || "—"} → ${tx.to_wallet?.name || "—"}`
                              : `${tx.category?.name || t("common.uncategorized")} · ${tx.wallet?.name || "—"}`}
                            {tx.contact?.name ? ` · ${tx.contact.name}` : ""}
                          </span>
                        </span>
                        <AmountDisplay amount={Number(tx.amount)} type={tx.type} className="shrink-0 text-sm" />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </div>

        {totalPages > 1 && (
          <div className="flex justify-center px-1 pt-3 md:justify-end">
            <Pagination total={totalPages} page={page} onChange={setPage} />
          </div>
        )}
      </Panel>

      {/* Modals */}
      {activeModal === "new" && (
        <TransactionModal open onClose={handleModalClose} />
      )}
      {activeModal && activeModal !== "new" && (
        <TransactionModal
          open
          onClose={handleModalClose}
          transaction={activeModal}
          onDelete={(id) => {
            handleModalClose();
            setConfirmDel(id);
          }}
        />
      )}
      {bulkEditOpen && selectedRows.length > 0 && (
        <BulkEditModal
          open
          onClose={() => setBulkEditOpen(false)}
          transactions={selectedRows}
          wallets={wallets}
          flatCats={flatCats}
          contacts={contacts}
          trips={trips}
          onApply={handleBulkUpdate}
          isSaving={bulkUpdate.isPending}
        />
      )}
      <ConfirmModal
        open={!!confirmDel}
        title={t("transactions.deleteTitle")}
        description={t("transactions.deleteDesc")}
        onConfirm={handleDelete}
        onCancel={() => setConfirmDel(null)}
      />
      <ConfirmModal
        open={confirmBulkDel}
        title={t("tx.deleteSelected")}
        description={t("transactions.bulkDeleteDesc").replace(
          "{count}",
          selectedCount,
        )}
        confirmLabel={t("common.delete")}
        onConfirm={handleBulkDelete}
        onCancel={() => setConfirmBulkDel(false)}
      />
    </div>
  );
}
