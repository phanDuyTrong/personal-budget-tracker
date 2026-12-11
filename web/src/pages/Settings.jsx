import { ConfirmModal, PageHeader, Panel, Tile } from "@/components/ui";
import React, { useEffect, useState } from "react";
import {
  CheckIcon,
  GlobeAltIcon,
  CurrencyDollarIcon,
  SwatchIcon,
  ComputerDesktopIcon,
  SunIcon,
  MoonIcon,
  LanguageIcon,
  PaperAirplaneIcon,
  SparklesIcon,
} from "@heroicons/react/24/outline";
import { Button } from "@/components/ui/compat";
import { Input as HeroInput } from "@/components/ui/compat";
import { Select as HeroSelect, SelectItem } from "@/components/ui/compat";
import { Tabs, Tab } from "@/components/ui/compat";
import { Chip } from "@/components/ui/compat";
import { Card } from "@/components/ui/compat";
import { Tooltip } from "@/components/ui/compat";
import { useSettingsStore, ACCENT_COLORS, GRAY_SCALES } from "@/stores/settingsStore";
import { useT } from "@/hooks/useTranslation";
import { useWallets } from "@/features/wallets/hooks";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/components/ui/useToast";

// One setting per row: what it is on the left, the control on the right
// (stacked on phones).
function SettingRow({ icon, title, description, children, stacked = false }) {
  const RowIcon = icon;
  return (
    <div className={`flex flex-col gap-4 py-5 first:pt-1 last:pb-1 ${stacked ? "" : "md:flex-row md:items-center md:justify-between"}`}>
      <div className="flex min-w-0 items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted">
          <RowIcon className="h-[18px] w-[18px]" />
        </span>
        <div className="min-w-0">
          <h3 className="text-sm font-medium text-foreground">{title}</h3>
          {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
        </div>
      </div>
      <div className={stacked ? "md:pl-12" : "md:shrink-0"}>{children}</div>
    </div>
  );
}

const NO_DEFAULT_WALLET = "__none__";

function walletSelectionKey(walletId) {
  return walletId || NO_DEFAULT_WALLET;
}

function selectedWalletValue(keys) {
  const key = Array.from(keys)[0] || NO_DEFAULT_WALLET;
  return key === NO_DEFAULT_WALLET ? "" : key;
}

// Renders `code` spans inside a translated sentence.
function withCode(text) {
  return String(text).split(/`([^`]+)`/).map((part, i) =>
    i % 2 === 1 ? <span key={i} className="font-mono">{part}</span> : part,
  );
}

function TelegramBotSettings() {
  const toast = useToast();
  const t = useT();
  const locale = useSettingsStore((s) => s.language) === "vi" ? "vi-VN" : "en-US";
  const { data: wallets = [] } = useWallets();
  const [status, setStatus] = useState(null);
  const [selectedWalletId, setSelectedWalletId] = useState("");
  const [weeklyAlertsEnabled, setWeeklyAlertsEnabled] = useState(true);
  const [weeklyAlertBudgetEnabled, setWeeklyAlertBudgetEnabled] = useState(true);
  const [weeklyAlertGoalEnabled, setWeeklyAlertGoalEnabled] = useState(true);
  const [weeklyAlertInactivityEnabled, setWeeklyAlertInactivityEnabled] = useState(false);
  const [weeklyAlertInactivityDays, setWeeklyAlertInactivityDays] = useState("7");
  const [linkCode, setLinkCode] = useState(null);
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(false);
  // { title, description, confirmLabel, run } for destructive Telegram actions
  const [pendingConfirm, setPendingConfirm] = useState(null);

  const loadStatus = async () => {
    const { data, error } = await supabase.functions.invoke("telegram-config", {
      body: { action: "status" },
    });
    if (error) throw error;
    setStatus(data?.link || null);
    if (data?.link?.default_wallet_id)
      setSelectedWalletId(data.link.default_wallet_id);
    else setSelectedWalletId("");
    setWeeklyAlertsEnabled(data?.link?.weekly_alerts_enabled !== false);
    setWeeklyAlertBudgetEnabled(data?.link?.weekly_alerts_budget_enabled !== false);
    setWeeklyAlertGoalEnabled(data?.link?.weekly_alerts_goal_enabled !== false);
    setWeeklyAlertInactivityEnabled(data?.link?.weekly_alerts_inactivity_enabled === true);
    setWeeklyAlertInactivityDays(String(data?.link?.weekly_alerts_inactivity_days || 7));
  };

  const loadTemplates = async () => {
    const { data, error } = await supabase
      .from("telegram_transaction_templates")
      .select(
        "id,name,trigger_text,is_active,created_at,items:telegram_transaction_template_items(id,type,amount,description,sort_order,smart_config,wallet:wallets!wallet_id(id,name),to_wallet:wallets!to_wallet_id(id,name),category:categories(id,name))",
      )
      .order("created_at", { ascending: false });
    if (error) throw error;
    setTemplates(
      (data || []).map((template) => ({
        ...template,
        items: [...(template.items || [])].sort(
          (a, b) => Number(a.sort_order || 0) - Number(b.sort_order || 0),
        ),
      })),
    );
  };

  useEffect(() => {
    loadStatus().catch(() => {
      setStatus(null);
    });
    loadTemplates().catch(() => {
      setTemplates([]);
    });
  }, []);

  const handleGenerate = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke(
        "telegram-config",
        {
          body: {
            action: "create_link_code",
            defaultWalletId: selectedWalletId || null,
          },
        },
      );
      if (error) throw error;
      setLinkCode(data);
      toast(t("tg.codeCreated"), "success");
    } catch (error) {
      toast(error.message || t("tg.codeError"), "error");
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateWallet = async () => {
    setLoading(true);
    try {
      const { error } = await supabase.functions.invoke("telegram-config", {
        body: {
          action: "update_default_wallet",
          defaultWalletId: selectedWalletId || null,
        },
      });
      if (error) throw error;
      await loadStatus();
      toast(t("tg.walletUpdated"), "success");
    } catch (error) {
      toast(error.message || t("tg.walletError"), "error");
    } finally {
      setLoading(false);
    }
  };

  const handleUnlink = async () => {
    setLoading(true);
    try {
      const { error } = await supabase.functions.invoke("telegram-config", {
        body: { action: "unlink" },
      });
      if (error) throw error;
      setStatus(null);
      setLinkCode(null);
      setWeeklyAlertsEnabled(true);
      toast(t("tg.unlinked"), "success");
    } catch (error) {
      toast(error.message || t("tg.unlinkError"), "error");
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateWeeklyAlerts = async (enabled) => {
    setLoading(true);
    try {
      const { error } = await supabase.functions.invoke("telegram-config", {
        body: {
          action: "update_weekly_alerts",
          weeklyAlertsEnabled: enabled,
        },
      });
      if (error) throw error;
      setWeeklyAlertsEnabled(enabled);
      await loadStatus();
      toast(
        enabled
          ? t("tg.weeklyOn")
          : t("tg.weeklyOff"),
        "success",
      );
    } catch (error) {
      toast(error.message || t("tg.weeklyError"), "error");
    } finally {
      setLoading(false);
    }
  };

  const handleSendWeeklyPreview = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("telegram-config", {
        body: { action: "send_weekly_preview" },
      });
      if (error) throw error;
      if (data?.sent) {
        toast(t("tg.previewSent"), "success");
      } else {
        toast(
          data?.message || t("tg.previewHealthy"),
          "success",
        );
      }
    } catch (error) {
      toast(error.message || t("tg.previewError"), "error");
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateWeeklyAlertPreferences = async () => {
    setLoading(true);
    try {
      const { error } = await supabase.functions.invoke("telegram-config", {
        body: {
          action: "update_weekly_alert_preferences",
          weeklyAlertBudgetEnabled,
          weeklyAlertGoalEnabled,
          weeklyAlertInactivityEnabled,
          weeklyAlertInactivityDays: Number(weeklyAlertInactivityDays || 7),
        },
      });
      if (error) throw error;
      await loadStatus();
      toast(t("tg.prefsUpdated"), "success");
    } catch (error) {
      toast(error.message || t("tg.prefsError"), "error");
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteTemplate = async (templateId) => {
    setLoading(true);
    try {
      const { error } = await supabase
        .from("telegram_transaction_templates")
        .delete()
        .eq("id", templateId);
      if (error) throw error;
      await loadTemplates();
      toast(t("tg.templateDeleted"), "success");
    } catch (error) {
      toast(error.message || t("tg.templateDeleteError"), "error");
    } finally {
      setLoading(false);
    }
  };

  const linkCommand = linkCode ? "/link " + linkCode.code : "";
  const templateCommand =
    "/template create Nhận lương tháng => nhận lương 20tr vào Techcombank; cho mẹ 5tr từ tài khoản";
  const templateEditCommand =
    "/template edit Nhận lương tháng => nhận lương 25tr vào Techcombank; cho mẹ 6tr từ tài khoản";
  const templateFuelPresetCommand =
    "/template create Đổ xăng => đổ xăng";

  const formatTemplateAmount = (amount) =>
    Number(amount || 0).toLocaleString("vi-VN") + "₫";

  const templateItemLabel = (item) => {
    const wallet = item.wallet?.name ? " · " + item.wallet.name : "";
    const category = item.category?.name ? " · " + item.category.name : "";
    const smart =
      item.smart_config?.kind === "monthly_sequence_description"
        ? " · " + t("tg.autoCount")
        : "";
    return `${t(`transactions.${item.type}`)} ${formatTemplateAmount(item.amount)}${wallet}${category}${smart}`;
  };

  return (
    <div className="space-y-6">
      <div className="space-y-5 border-t border-border pt-6 first:border-t-0 first:pt-0">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-foreground">
              {status
                ? t("tg.linkedTo", { name: status.first_name || status.username || "Telegram" })
                : t("tg.notLinked")}
            </p>
            <p className="text-xs font-medium text-muted-foreground mt-1">
              {t("tg.intro")}
            </p>
          </div>
          <Chip
            color={status ? "success" : "warning"}
            variant="flat"
            className="font-bold w-fit"
          >
            {status ? t("tg.connected") : t("tg.setupNeeded")}
          </Chip>
        </div>

        <HeroSelect
          label={t("tg.fallbackWallet")}
          description={t("tg.fallbackDesc")}
          selectedKeys={[walletSelectionKey(selectedWalletId)]}
          onSelectionChange={(keys) =>
            setSelectedWalletId(selectedWalletValue(keys))
          }
          variant="flat"
          isDisabled={wallets.length === 0}
        >
          <SelectItem key={NO_DEFAULT_WALLET} textValue={t("tg.noFallback")}>
            {t("tg.noFallback")}
          </SelectItem>
          {wallets.map((wallet) => (
            <SelectItem key={wallet.id} textValue={wallet.name}>
              {wallet.name}
            </SelectItem>
          ))}
        </HeroSelect>

        {linkCode && (
          <div className="rounded-2xl bg-muted p-4">
            <p className="text-xs font-semibold text-muted-foreground">
              {t("tg.sendThis")}
            </p>
            <p className="mt-2 font-mono text-xl font-semibold text-primary">
              {linkCommand}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {t("tg.expiresAt", { time: new Date(linkCode.expiresAt).toLocaleString(locale) })}
            </p>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <Button
            color="primary"
            onClick={handleGenerate}
            isLoading={loading}
            startContent={<PaperAirplaneIcon className="h-4 w-4" />}
          >
            {t("tg.generate")}
          </Button>
          {status && (
            <>
              <Button
                variant="bordered"
                onClick={handleUpdateWallet}
                isLoading={loading}
              >
                {t("tg.updateWallet")}
              </Button>
              <Button
                color="danger"
                variant="light"
                onClick={() =>
                  setPendingConfirm({
                    title: t("tg.unlinkTitle"),
                    description: t("tg.unlinkDesc"),
                    confirmLabel: t("tg.unlink"),
                    run: handleUnlink,
                  })
                }
                isLoading={loading}
              >
                {t("tg.unlink")}
              </Button>
            </>
          )}
        </div>
      </div>

      <div className="space-y-5 border-t border-border pt-6 first:border-t-0 first:pt-0">
        <div>
          <p className="text-sm font-semibold text-foreground">
            {t("tg.weeklyTitle")}
          </p>
          <p className="text-xs font-medium text-muted-foreground mt-1">
            {t("tg.weeklyDesc")}
          </p>
        </div>

        <div className="rounded-2xl bg-muted p-4 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="font-bold text-foreground">
              {weeklyAlertsEnabled ? t("tg.reminderOn") : t("tg.reminderOff")}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              {t("tg.reminderHint")}
            </p>
            {status?.weekly_alerts_last_sent_at && (
              <p className="text-xs text-muted-foreground mt-2">
                {t("tg.lastSent", { time: new Date(status.weekly_alerts_last_sent_at).toLocaleString(locale) })}
              </p>
            )}
          </div>
          <Chip
            color={weeklyAlertsEnabled ? "success" : "default"}
            variant="flat"
            className="font-bold w-fit"
          >
            {weeklyAlertsEnabled ? t("tg.enabled") : t("tg.disabled")}
          </Chip>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <label className="rounded-2xl bg-muted p-4 flex items-start gap-3">
            <input
              type="checkbox"
              checked={weeklyAlertBudgetEnabled}
              onChange={(event) => setWeeklyAlertBudgetEnabled(event.target.checked)}
              className="mt-1 h-4 w-4 accent-[var(--primary)]"
              disabled={!status || !weeklyAlertsEnabled}
            />
            <div>
              <p className="font-bold text-foreground">{t("tg.budgetRisk")}</p>
              <p className="text-xs text-muted-foreground mt-1">
                {t("tg.budgetRiskDesc")}
              </p>
            </div>
          </label>

          <label className="rounded-2xl bg-muted p-4 flex items-start gap-3">
            <input
              type="checkbox"
              checked={weeklyAlertGoalEnabled}
              onChange={(event) => setWeeklyAlertGoalEnabled(event.target.checked)}
              className="mt-1 h-4 w-4 accent-[var(--primary)]"
              disabled={!status || !weeklyAlertsEnabled}
            />
            <div>
              <p className="font-bold text-foreground">{t("tg.goalRisk")}</p>
              <p className="text-xs text-muted-foreground mt-1">
                {t("tg.goalRiskDesc")}
              </p>
            </div>
          </label>

          <label className="rounded-2xl bg-muted p-4 flex items-start gap-3 md:col-span-2">
            <input
              type="checkbox"
              checked={weeklyAlertInactivityEnabled}
              onChange={(event) => setWeeklyAlertInactivityEnabled(event.target.checked)}
              className="mt-1 h-4 w-4 accent-[var(--primary)]"
              disabled={!status || !weeklyAlertsEnabled}
            />
            <div className="flex-1 space-y-3">
              <div>
                <p className="font-bold text-foreground">{t("tg.noActivity")}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  {t("tg.noActivityDesc")}
                </p>
              </div>
              <HeroSelect
                label={t("tg.threshold")}
                selectedKeys={[weeklyAlertInactivityDays]}
                onSelectionChange={(keys) => setWeeklyAlertInactivityDays(String(Array.from(keys)[0] || "7"))}
                variant="flat"
                isDisabled={!status || !weeklyAlertsEnabled || !weeklyAlertInactivityEnabled}
                className="max-w-xs"
              >
                {["3", "5", "7", "14"].map((n) => (
                  <SelectItem key={n} textValue={t("tg.nDays", { n })}>{t("tg.nDays", { n })}</SelectItem>
                ))}
              </HeroSelect>
            </div>
          </label>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            variant={weeklyAlertsEnabled ? "bordered" : "primary"}
            color={weeklyAlertsEnabled ? "default" : "primary"}
            onClick={() => handleUpdateWeeklyAlerts(!weeklyAlertsEnabled)}
            isLoading={loading}
            isDisabled={!status}
          >
            {weeklyAlertsEnabled ? t("tg.turnOff") : t("tg.turnOn")}
          </Button>
          <Button
            variant="bordered"
            onClick={handleUpdateWeeklyAlertPreferences}
            isLoading={loading}
            isDisabled={!status || !weeklyAlertsEnabled}
          >
            {t("tg.savePrefs")}
          </Button>
          <Button
            variant="flat"
            color="primary"
            onClick={handleSendWeeklyPreview}
            isLoading={loading}
            isDisabled={!status}
          >
            {t("tg.sendPreview")}
          </Button>
        </div>
      </div>

      <div className="space-y-5 border-t border-border pt-6 first:border-t-0 first:pt-0">
        <div>
          <p className="text-sm font-semibold text-foreground">
            {t("tg.templatesTitle")}
          </p>
          <p className="text-xs font-medium text-muted-foreground mt-1">
            {withCode(t("tg.templatesDesc"))}
          </p>
        </div>

        <div className="rounded-2xl bg-muted p-4">
          <p className="text-xs font-semibold text-muted-foreground">
            {t("tg.createFrom")}
          </p>
          <p className="mt-2 font-mono text-xs md:text-sm font-bold text-primary break-words">
            {templateCommand}
          </p>
          <p className="mt-2 font-mono text-xs md:text-sm font-bold text-muted-foreground break-words">
            {templateEditCommand}
          </p>
          <p className="mt-2 font-mono text-xs md:text-sm font-bold text-muted-foreground break-words">
            {templateFuelPresetCommand}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            {withCode(t("tg.templatesHelp"))}
          </p>
        </div>

        {templates.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border p-5 text-sm text-muted-foreground">
            {t("tg.noTemplates")}
          </div>
        ) : (
          <div className="space-y-3">
            {templates.map((template) => (
              <div
                key={template.id}
                className="rounded-2xl bg-muted p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-foreground">
                      {template.name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t("tg.trigger")}{" "}
                      <span className="font-mono">{template.trigger_text}</span>
                    </p>
                  </div>
                  <Button
                    size="sm"
                    color="danger"
                    variant="light"
                    onClick={() =>
                      setPendingConfirm({
                        title: t("categories.deleteNamed", { name: template.name }),
                        description: t("tg.deleteTemplateDesc", { trigger: template.trigger_text }),
                        run: () => handleDeleteTemplate(template.id),
                      })
                    }
                    isLoading={loading}
                  >
                    {t("common.delete")}
                  </Button>
                </div>
                <div className="mt-3 space-y-2">
                  {(template.items || []).map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl bg-muted px-3 py-2"
                    >
                      <p className="text-xs font-bold text-neutral-800 dark:text-neutral-200">
                        {templateItemLabel(item)}
                      </p>
                      {item.description && (
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {item.description}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      <ConfirmModal
        open={!!pendingConfirm}
        title={pendingConfirm?.title}
        description={pendingConfirm?.description}
        confirmLabel={pendingConfirm?.confirmLabel}
        onConfirm={async () => {
          await pendingConfirm?.run();
          setPendingConfirm(null);
        }}
        onCancel={() => setPendingConfirm(null)}
      />
    </div>
  );
}

export function Settings() {
  const t = useT();
  const {
    language,
    setLanguage,
    currency,
    setCurrency,
    exchangeRate,
    setExchangeRate,
    accentColor,
    setAccentColor,
    theme,
    setTheme,
    grayScale,
    setGrayScale,
  } = useSettingsStore();

  const [rateInput, setRateInput] = useState(String(exchangeRate));
  const [saved, setSaved] = useState(false);

  const handleRateApply = () => {
    const val = parseInt(rateInput, 10);
    if (!isNaN(val) && val > 0) {
      setExchangeRate(val);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    }
  };

  const ratePreview = (100 * parseInt(rateInput || "0", 10)).toLocaleString("vi-VN");

  return (
    <div className="space-y-6">
      <PageHeader title={t("settings.title")} subtitle={t("settings.subtitle")} />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2 xl:items-start">
        <div className="space-y-4">
          <Panel title={t("settings.appearance")} subtitle={t("settings.appearanceSub")}>
            <Tile className="divide-y divide-border">
              <SettingRow icon={ComputerDesktopIcon} title={t("settings.theme")} description={t("settings.themeDesc")}>
                <Tabs selectedKey={theme} onSelectionChange={setTheme} aria-label={t("settings.theme")} className="w-full md:w-auto">
                  <Tab key="light" title={<span className="flex items-center gap-1.5"><SunIcon className="h-4 w-4" />{t("settings.light")}</span>} />
                  <Tab key="dark" title={<span className="flex items-center gap-1.5"><MoonIcon className="h-4 w-4" />{t("settings.dark")}</span>} />
                  <Tab key="system" title={<span className="flex items-center gap-1.5"><ComputerDesktopIcon className="h-4 w-4" />{t("settings.system")}</span>} />
                </Tabs>
              </SettingRow>
              <SettingRow icon={SwatchIcon} title={t("settings.accentColor")} description={t("settings.accentColorDesc")} stacked>
                <div className="flex flex-wrap items-center gap-2.5">
                  {ACCENT_COLORS.map((c) => {
                    const active = accentColor === c.value;
                    return (
                      <button
                        key={c.value}
                        type="button"
                        onClick={() => setAccentColor(c.value)}
                        title={c.name}
                        aria-label={c.name}
                        aria-pressed={active}
                        className="relative flex h-9 w-9 items-center justify-center rounded-full transition-transform hover:scale-105"
                        style={{ background: c.value, boxShadow: active ? `0 0 0 2px var(--card), 0 0 0 4px ${c.value}` : "none" }}
                      >
                        {active && <CheckIcon className="h-4 w-4 text-white" />}
                      </button>
                    );
                  })}
                  <label className="ml-1 flex h-9 cursor-pointer items-center gap-2 rounded-full bg-muted pl-1.5 pr-3 text-xs">
                    <input
                      type="color"
                      value={accentColor}
                      onChange={(e) => setAccentColor(e.target.value)}
                      aria-label={t("settings.customAccent")}
                      className="h-6 w-6 cursor-pointer rounded-full border-0 bg-transparent p-0"
                    />
                    <span className="font-mono uppercase">{accentColor}</span>
                  </label>
                </div>
              </SettingRow>
              <SettingRow icon={SwatchIcon} title={t("settings.neutralTone")} description={t("settings.neutralToneDesc")} stacked>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup" aria-label={t("settings.neutralTone")}>
                  {GRAY_SCALES.map((g) => {
                    const active = (grayScale || "gray") === g.value;
                    return (
                      <button
                        key={g.value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setGrayScale(g.value)}
                        className={`flex flex-col gap-2 rounded-2xl p-2 text-left transition-colors ${active ? "bg-muted ring-2 ring-primary" : "hover:bg-muted"}`}
                      >
                        <span className="flex h-7 overflow-hidden rounded-[8px]">
                          {[3, 6, 9, 12].map((step) => (
                            <span key={step} className="flex-1" style={{ background: `var(--${g.value}-${step})` }} />
                          ))}
                        </span>
                        <span className="flex items-center justify-between px-0.5 text-xs font-medium">
                          {g.name}
                          {active && <CheckIcon className="h-3.5 w-3.5 text-primary" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </SettingRow>
            </Tile>
          </Panel>

          <Panel title={t("settings.langCurrency")} subtitle={t("settings.langCurrencySub")}>
            <Tile className="divide-y divide-border">
              <SettingRow icon={LanguageIcon} title={t("settings.language")} description={t("settings.languageDesc")}>
                <Tabs selectedKey={language} onSelectionChange={setLanguage} aria-label={t("settings.language")}>
                  <Tab key="en" title={t("settings.english")} />
                  <Tab key="vi" title={t("settings.vietnamese")} />
                </Tabs>
              </SettingRow>
              <SettingRow icon={CurrencyDollarIcon} title={t("settings.currency")} description={t("settings.currencyDesc")}>
                <Tabs selectedKey={currency} onSelectionChange={setCurrency} aria-label={t("settings.currency")}>
                  <Tab key="VND" title="₫ VND" />
                  <Tab key="USD" title="$ USD" />
                </Tabs>
              </SettingRow>
              <SettingRow icon={GlobeAltIcon} title={t("settings.exchangeRate")} description={t("settings.exchangeRateHintLong")} stacked>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <div className="flex items-center gap-2">
                    <HeroInput
                      type="number"
                      inputMode="numeric"
                      aria-label={t("settings.vndPerUsd")}
                      value={rateInput}
                      onChange={(e) => setRateInput(e.target.value)}
                      className="w-48"
                      startContent={<span className="whitespace-nowrap text-xs text-muted-foreground">1 $ =</span>}
                      endContent={<span className="text-xs text-muted-foreground">₫</span>}
                    />
                    <Button color="primary" onClick={handleRateApply}>
                      {saved ? t("settings.savedShort") : t("common.save")}
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground sm:ml-auto">
                    100 $ = <span className="font-medium tabular-nums text-foreground">{ratePreview} ₫</span>
                  </p>
                </div>
              </SettingRow>
            </Tile>
          </Panel>
        </div>

        <Panel title={t("tg.title")} subtitle={t("tg.subtitle")}>
          <Tile>
            <TelegramBotSettings />
          </Tile>
        </Panel>
      </div>
    </div>
  );
}
