"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/use-async";
import { useSession } from "@/components/session/use-session";
import {
  addonAllowsQuantity,
  type ExpressAddon,
  type ExpressAgreementAddon,
  type ExpressAgreementAddonsResponse,
} from "@/lib/express";
import { useLocale } from "@/lib/i18n/LocaleContext";

const STATUS_STYLES: Record<string, string> = {
  requested: "border-amber-200 bg-amber-50 text-amber-800",
  approved: "border-green-200 bg-green-50 text-green-700",
  rejected: "border-red-200 bg-red-50 text-red-700",
  withdrawn: "border-zinc-200 bg-zinc-50 text-zinc-500",
};

const asError = (err: unknown, fallback: string) =>
  err instanceof Error ? err : new Error(fallback);

export function AgreementAddonPanel({
  conversationId,
  agreementId,
  onChanged,
}: {
  conversationId: string;
  agreementId: string;
  onChanged?: () => void;
}) {
  const session = useSession();
  const { formatMoney } = useLocale();
  const isProvider = session?.user.role === "provider";
  const isCustomer = session?.user.role === "customer";
  const accent = isProvider ? "#16A34A" : "#2563EB";
  const path = `/api/conversations/${conversationId}/agreement/${agreementId}/addons`;
  const view = useAsync<ExpressAgreementAddonsResponse>(() => api(path), [path]);
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [custom, setCustom] = useState({ name: "", price: "", note: "" });
  const [showCustom, setShowCustom] = useState(false);
  const [acting, setActing] = useState<string | null>(null);
  const [error, setError] = useState<Error | null>(null);

  const data = view.data;
  const agreement = data?.agreement;
  const addons = agreement?.addons ?? [];
  const available = data?.available ?? [];
  const canRequest = Boolean(data?.canRequest) && isCustomer;
  const canDecide = Boolean(data?.canDecide) && isProvider;
  const pendingCount = addons.filter((item) => item.status === "requested").length;

  const refresh = () => {
    view.reload();
    onChanged?.();
  };

  const run = async (key: string, action: () => Promise<unknown>, fallback: string) => {
    if (acting) return;
    setActing(key);
    setError(null);
    try {
      await action();
      refresh();
    } catch (err) {
      setError(asError(err, fallback));
    } finally {
      setActing(null);
    }
  };

  const requestCatalog = (addon: ExpressAddon) => {
    // One-off add-ons are always requested once, even if a stale value sits in state.
    const quantity = addonAllowsQuantity(addon) ? Number(quantities[addon.id] ?? 1) || 1 : 1;
    return run(
      `request-${addon.id}`,
      () =>
        api(path, {
          method: "POST",
          body: JSON.stringify({
            addonId: addon.id,
            quantity,
            note: notes[addon.id]?.trim() || undefined,
          }),
        }),
      "Could not request the add-on.",
    );
  };

  const requestCustom = () => {
    const name = custom.name.trim();
    const price = Number(custom.price);
    if (name.length < 2) {
      setError(new Error("Custom add-on needs a name of at least 2 characters."));
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      setError(new Error("Enter a valid custom add-on price."));
      return;
    }
    return run(
      "request-custom",
      () =>
        api(path, {
          method: "POST",
          body: JSON.stringify({ name, price, note: custom.note.trim() || undefined }),
        }),
      "Could not send the custom add-on request.",
    ).then(() => {
      setCustom({ name: "", price: "", note: "" });
      setShowCustom(false);
    });
  };

  const decide = (request: ExpressAgreementAddon, decision: "approve" | "reject") =>
    run(
      `${decision}-${request.id}`,
      () =>
        api(`${path}/${request.id}/decision`, {
          method: "POST",
          body: JSON.stringify({ decision, note: notes[request.id]?.trim() || undefined }),
        }),
      `Could not ${decision} the add-on request.`,
    ).then(() => setNotes((current) => ({ ...current, [request.id]: "" })));

  const withdraw = (request: ExpressAgreementAddon) =>
    run(
      `withdraw-${request.id}`,
      () => api(`${path}/${request.id}`, { method: "DELETE" }),
      "Could not withdraw the add-on request.",
    );

  if (view.loading && !data) {
    return <p className="mt-3 text-[11px] text-zinc-500">Loading add-ons…</p>;
  }

  if (view.error && !data) {
    return (
      <p className="mt-3 text-[11px] text-red-600">
        Add-ons unavailable: {view.error.message}
      </p>
    );
  }

  return (
    <div className="mt-3 rounded-[8px] border border-zinc-200 bg-zinc-50 p-3">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-zinc-700">Add-ons</span>
        <span className="text-[11px] text-zinc-500">
          Base {formatMoney(agreement?.basePrice ?? 0)} + add-ons{" "}
          {formatMoney(agreement?.addonTotal ?? 0)} ={" "}
          <span className="font-semibold text-zinc-900">{formatMoney(agreement?.totalPrice ?? 0)}</span>
        </span>
      </div>

      {error ? <p className="mt-2 text-[11px] text-red-600">{error.message}</p> : null}

      {addons.length === 0 ? (
        <p className="mt-2 text-[11px] text-zinc-500">
          {canRequest
            ? "No add-ons on this agreement yet. Pick one below or propose a custom add-on."
            : "No add-ons requested on this agreement."}
        </p>
      ) : (
        <div className="mt-2 space-y-2">
          {addons.map((item) => (
            <div key={item.id} className="rounded-[8px] border border-zinc-200 bg-white p-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-zinc-900">
                    {item.name}
                    {(item.quantity ?? 1) > 1 ? ` × ${item.quantity}` : ""}
                  </p>
                  <p className="text-[10px] text-zinc-500">
                    {item.kind === "custom" ? "Custom request" : "Catalog add-on"} •{" "}
                    {formatMoney(item.price)} each = {formatMoney(item.lineTotal ?? item.price)}
                  </p>
                  {item.note ? <p className="mt-1 text-[10px] text-zinc-600">“{item.note}”</p> : null}
                  {item.decisionNote ? (
                    <p className="mt-1 text-[10px] text-zinc-600">Decision note: {item.decisionNote}</p>
                  ) : null}
                </div>
                <span
                  className={`h-fit rounded-full border px-2 py-0.5 text-[10px] ${
                    STATUS_STYLES[item.status] ?? STATUS_STYLES.requested
                  }`}
                >
                  {item.status.toUpperCase()}
                </span>
              </div>

              {canDecide && item.status === "requested" ? (
                <div className="mt-2 flex gap-2">
                  <input
                    value={notes[item.id] ?? ""}
                    onChange={(e) => setNotes((current) => ({ ...current, [item.id]: e.target.value }))}
                    placeholder="Note for the customer (optional)"
                    className="h-7 min-w-0 flex-1 rounded-[6px] border border-zinc-200 px-2 text-[10px]"
                  />
                  <button
                    type="button"
                    disabled={acting !== null}
                    onClick={() => void decide(item, "approve")}
                    className="h-7 rounded-[6px] px-2 text-[10px] font-medium text-white disabled:opacity-60"
                    style={{ background: accent }}
                  >
                    {acting === `approve-${item.id}` ? "Approving…" : "Approve"}
                  </button>
                  <button
                    type="button"
                    disabled={acting !== null}
                    onClick={() => void decide(item, "reject")}
                    className="h-7 rounded-[6px] border border-zinc-200 px-2 text-[10px] disabled:opacity-60"
                  >
                    {acting === `reject-${item.id}` ? "Rejecting…" : "Reject"}
                  </button>
                </div>
              ) : null}

              {canRequest && item.status === "requested" ? (
                <button
                  type="button"
                  disabled={acting !== null}
                  onClick={() => void withdraw(item)}
                  className="mt-2 h-7 rounded-[6px] border border-zinc-200 px-2 text-[10px] text-zinc-600 disabled:opacity-60"
                >
                  {acting === `withdraw-${item.id}` ? "Withdrawing…" : "Withdraw request"}
                </button>
              ) : null}
            </div>
          ))}
        </div>
      )}

      {canRequest ? (
        <div className="mt-3 border-t border-zinc-200 pt-2">
          <p className="text-[10px] font-semibold text-zinc-600">
            Available add-ons{data?.category ? ` · ${data.category}` : ""}
          </p>
          {available.length === 0 ? (
            <p className="mt-1 text-[10px] text-zinc-500">
              This provider has no active add-ons for this category yet.
            </p>
          ) : (
            <div className="mt-1 space-y-1.5">
              {available.map((addon) => (
                <div key={addon.id} className="flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11px] text-zinc-800">{addon.name}</p>
                    <p className="text-[10px] text-zinc-500">{formatMoney(addon.price)}</p>
                  </div>
                  {addonAllowsQuantity(addon) ? (
                    <input
                      value={quantities[addon.id] ?? "1"}
                      onChange={(e) => setQuantities((current) => ({ ...current, [addon.id]: e.target.value }))}
                      inputMode="numeric"
                      aria-label={`How many ${addon.name}`}
                      title={`How many ${addon.name}`}
                      className="h-7 w-12 rounded-[6px] border border-zinc-200 px-1 text-center text-[10px]"
                    />
                  ) : (
                    <span className="text-[10px] text-zinc-400">one-time</span>
                  )}
                  <button
                    type="button"
                    disabled={acting !== null}
                    onClick={() => void requestCatalog(addon)}
                    className="h-7 rounded-[6px] px-2 text-[10px] font-medium text-white disabled:opacity-60"
                    style={{ background: accent }}
                  >
                    {acting === `request-${addon.id}` ? "Requesting…" : "Request"}
                  </button>
                </div>
              ))}
            </div>
          )}

          {showCustom ? (
            <div className="mt-2 space-y-2 rounded-[8px] border border-zinc-200 bg-white p-2">
              <input
                value={custom.name}
                onChange={(e) => setCustom({ ...custom, name: e.target.value })}
                placeholder="Custom add-on name"
                className="h-7 w-full rounded-[6px] border border-zinc-200 px-2 text-[10px]"
              />
              <input
                value={custom.price}
                onChange={(e) => setCustom({ ...custom, price: e.target.value })}
                inputMode="numeric"
                placeholder="Your proposed price (INR)"
                className="h-7 w-full rounded-[6px] border border-zinc-200 px-2 text-[10px]"
              />
              <textarea
                value={custom.note}
                onChange={(e) => setCustom({ ...custom, note: e.target.value })}
                placeholder="Why is this needed?"
                className="h-14 w-full rounded-[6px] border border-zinc-200 px-2 py-1 text-[10px]"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={acting !== null}
                  onClick={() => void requestCustom()}
                  className="h-7 flex-1 rounded-[6px] text-[10px] font-medium text-white disabled:opacity-60"
                  style={{ background: accent }}
                >
                  {acting === "request-custom" ? "Sending…" : "Send custom request"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowCustom(false)}
                  className="h-7 flex-1 rounded-[6px] border border-zinc-200 text-[10px]"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowCustom(true)}
              className="mt-2 h-7 rounded-[6px] border border-zinc-300 px-2 text-[10px]"
            >
              + Propose a custom add-on
            </button>
          )}
        </div>
      ) : null}

      {pendingCount > 0 ? (
        <p className="mt-2 text-[10px] text-amber-800">
          {pendingCount} add-on request{pendingCount > 1 ? "s" : ""} awaiting the provider. The agreement
          can be confirmed after every request is approved or rejected.
        </p>
      ) : null}
      {agreement?.status === "approved" ? (
        <p className="mt-2 text-[10px] text-zinc-500">
          The agreement is confirmed — add-ons are locked at the approved price.
        </p>
      ) : null}
    </div>
  );
}
