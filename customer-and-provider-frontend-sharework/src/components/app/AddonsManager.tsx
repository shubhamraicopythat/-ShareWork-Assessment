"use client";

import { useState } from "react";
import { useUnsavedChangesGroup } from "@/navigation/useUnsavedChangesGroup";
import { Plus } from "@/components/icons/HtmlIcons";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/use-async";
import { ErrorNote, Loader } from "@/components/app/ui";
import {
  type ExpressAddon,
  type ExpressCatalogAddon,
  type ExpressProviderAddonsResponse,
} from "@/lib/express";
import { useSession } from "@/components/session/use-session";
import { useLocale } from "@/lib/i18n/LocaleContext";
import { ChangeRequestBanner } from "@/components/app/ChangeRequestBanner";
import { CHANGE_SUBMITTED, providerProfileIsLocked, submitProviderChange } from "@/lib/providerChange";

const accent = "#16A34A";
const EMPTY_FORM = { name: "", price: "", description: "" };

function Toggle({
  checked,
  disabled,
  label,
  onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  label: string;
  onChange: () => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className={`text-[11px] ${checked ? "text-green-700" : "text-zinc-500"}`}>
        {checked ? "Offered" : "Hidden"}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={onChange}
        className={`relative h-5 w-9 rounded-full transition disabled:opacity-50 ${
          checked ? "bg-green-600" : "bg-zinc-300"
        }`}
      >
        <span
          className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition ${
            checked ? "left-[18px]" : "left-0.5"
          }`}
        />
      </button>
    </div>
  );
}

export function AddonsManager() {
  const session = useSession();
  const { formatMoney } = useLocale();
  const locked = providerProfileIsLocked(session?.user);
  const view = useAsync<ExpressProviderAddonsResponse>(() => api("/api/provider/addons"), []);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const formDirty =
    form.name.trim().length > 0 || form.price.trim().length > 0 || form.description.trim().length > 0;
  useUnsavedChangesGroup("provider-addons", formDirty, () => setForm(EMPTY_FORM));

  const data = view.data;
  const category = data?.category ?? null;
  const categories = data?.categories ?? [];
  const catalog = data?.catalog ?? [];
  const customAddons = (data?.addons ?? []).filter((item) => !item.catalogId);
  const groupedCatalog = categories
    .map((name) => ({ name, rows: catalog.filter((item) => item.category === name) }))
    .filter((group) => group.rows.length > 0);
  const offeredCount = catalog.filter((item) => item.isActive).length;
  const showCategoryHeadings = groupedCatalog.length > 1;

  const priceLabel = (price: number, priceUnit?: string) =>
    `${formatMoney(price)}${!priceUnit || priceUnit === "one-time" ? " one-time" : priceUnit === "month" ? "" : `/${priceUnit}`}`;

  const toggleCatalog = async (row: ExpressCatalogAddon) => {
    if (busy) return;
    const nextActive = !row.isActive;
    setBusy(row.id);
    setError(null);
    setNotice(null);
    try {
      await api(`/api/provider/addons/catalog/${row.id}`, {
        method: "PUT",
        body: JSON.stringify({ isActive: nextActive }),
      });
      setNotice(
        nextActive
          ? `"${row.name}" is now offered to customers in ${row.category}.`
          : `"${row.name}" is now hidden. Agreements already sent keep their copied price.`,
      );
      view.reload();
    } catch (err) {
      setError(err instanceof Error ? err : new Error("Could not update the add-on."));
    } finally {
      setBusy(null);
    }
  };

  const toggleCustom = async (addon: ExpressAddon) => {
    if (busy) return;
    const nextActive = addon.isActive === false;
    setBusy(addon.id);
    setError(null);
    setNotice(null);
    try {
      await api(`/api/provider/addons/${addon.id}`, {
        method: "PUT",
        body: JSON.stringify({ isActive: nextActive }),
      });
      setNotice(
        nextActive ? `"${addon.name}" is now offered to customers.` : `"${addon.name}" is now hidden.`,
      );
      view.reload();
    } catch (err) {
      setError(err instanceof Error ? err : new Error("Could not update the add-on."));
    } finally {
      setBusy(null);
    }
  };

  const requestCustom = async () => {
    if (busy) return;
    setError(null);
    setNotice(null);
    const name = form.name.trim();
    const price = Number(form.price);
    if (!category) {
      setError(new Error("Choose your service category in your profile before requesting a custom add-on."));
      return;
    }
    if (name.length < 2) {
      setError(new Error("Add-on name must be at least 2 characters."));
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      setError(new Error("Enter a valid add-on price."));
      return;
    }
    setBusy("custom");
    try {
      const addon = { category, name, description: form.description.trim(), price };
      if (locked) {
        await submitProviderChange({ addons: [{ op: "create", addon }] });
        setNotice(CHANGE_SUBMITTED);
      } else {
        await api("/api/provider/addons", { method: "POST", body: JSON.stringify(addon) });
        setNotice(`Custom add-on sent for ${category}. Turn it on whenever you want to offer it.`);
        view.reload();
      }
      setForm(EMPTY_FORM);
    } catch (err) {
      setError(err instanceof Error ? err : new Error("Could not send the custom add-on request."));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="max-w-[760px] p-6">
      <ChangeRequestBanner active={locked} />
      <div className="rounded-[12px] border border-zinc-200 bg-white p-5">
        <p className="text-[14px] font-semibold text-[#222325]">Agreement Add-ons</p>
        <p className="mt-1 text-[12px] text-[#62646A]">
          Add-ons are fixed per category and managed by ShareWork. Turn on the ones you want your
          customers to see — while an agreement is pending they can request any active add-on, and you
          approve or reject each request before the price is updated.
        </p>
        <p className="mt-2 text-[12px] text-[#62646A]">
          Offering toggles apply immediately. Custom add-on requests go to ShareWork admin for review.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {category ? (
            <span className="rounded-full border border-green-200 bg-green-50 px-2.5 py-1 text-[11px] font-medium text-green-800">
              {category} add-ons
            </span>
          ) : null}
          <span className="text-[11px] text-zinc-500">
            {offeredCount} of {catalog.length} offered to customers
          </span>
        </div>

        {error ? <ErrorNote error={error} className="mt-4" /> : null}
        {notice ? <p className="mt-4 text-[12px] text-green-700">{notice}</p> : null}
      </div>

      {view.loading && !data ? <Loader label="Loading add-ons…" /> : null}
      {view.error && !data ? <ErrorNote error={view.error} className="mt-5" /> : null}

      {!view.loading && !category ? (
        <div className="mt-5 rounded-[12px] border border-amber-200 bg-amber-50 p-4 text-[12px] text-amber-900">
          Your profile has no service category yet. Add-ons are recommended per category, so pick one in
          your profile and the matching add-ons will appear here.
        </div>
      ) : null}

      {groupedCatalog.map((group) => (
        <div key={group.name} className="mt-5">
          {showCategoryHeadings ? (
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
              {group.name}
            </p>
          ) : null}
          <div className="space-y-2">
            {group.rows.map((row) => (
              <div
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-zinc-200 bg-white p-4"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium text-[#222325]">{row.name}</p>
                  <p className="text-[12px] text-zinc-600">
                    {priceLabel(row.price, row.priceUnit)}
                    {row.description ? ` • ${row.description}` : ""}
                  </p>
                </div>
                <Toggle
                  checked={Boolean(row.isActive)}
                  disabled={busy === row.id}
                  label={`${row.isActive ? "Stop offering" : "Offer"} ${row.name}`}
                  onChange={() => void toggleCatalog(row)}
                />
              </div>
            ))}
          </div>
        </div>
      ))}

      {customAddons.length > 0 ? (
        <div className="mt-6">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
            Your custom add-ons
          </p>
          <div className="space-y-2">
            {customAddons.map((addon) => (
              <div
                key={addon.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-zinc-200 bg-white p-4"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium text-[#222325]">{addon.name}</p>
                  <p className="text-[12px] text-zinc-600">
                    {priceLabel(addon.price, addon.priceUnit)}
                    {addon.description ? ` • ${addon.description}` : ""}
                    {addon.category ? ` • ${addon.category}` : ""}
                  </p>
                </div>
                <Toggle
                  checked={addon.isActive !== false}
                  disabled={busy === addon.id}
                  label={`${addon.isActive === false ? "Offer" : "Hide"} ${addon.name}`}
                  onChange={() => void toggleCustom(addon)}
                />
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div className="mt-6 rounded-[12px] border border-zinc-200 bg-white p-5">
        <p className="text-[13px] font-semibold text-[#222325]">Request a custom add-on</p>
        <p className="mt-1 text-[12px] text-[#62646A]">
          Not in the list? Describe it{category ? ` for ${category}` : ""} and ShareWork admin reviews the
          request. Approved custom add-ons appear above and can be turned on or off any time.
        </p>
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          <label className="text-[11px] font-medium text-zinc-600">
            Name
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Extra landing page"
              className="mt-1 h-9 w-full rounded-[8px] border border-zinc-200 px-2 text-[12px]"
            />
          </label>
          <label className="text-[11px] font-medium text-zinc-600">
            Price (INR)
            <input
              value={form.price}
              onChange={(e) => setForm({ ...form, price: e.target.value })}
              inputMode="numeric"
              placeholder="499"
              className="mt-1 h-9 w-full rounded-[8px] border border-zinc-200 px-2 text-[12px]"
            />
          </label>
          <label className="text-[11px] font-medium text-zinc-600">
            Description
            <input
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Optional detail for the customer"
              className="mt-1 h-9 w-full rounded-[8px] border border-zinc-200 px-2 text-[12px]"
            />
          </label>
        </div>
        <button
          type="button"
          disabled={busy !== null || !category}
          onClick={() => void requestCustom()}
          className="mt-3 flex h-9 items-center gap-1.5 rounded-[8px] px-3 text-[12px] font-semibold text-white disabled:opacity-60"
          style={{ background: accent }}
        >
          <Plus className="h-3 w-3" />
          {busy === "custom" ? "Sending…" : locked ? "Send request to admin" : "Add custom add-on"}
        </button>
      </div>
    </div>
  );
}
