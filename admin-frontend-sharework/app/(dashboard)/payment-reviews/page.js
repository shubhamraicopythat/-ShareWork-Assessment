"use client";

import { useEffect, useState } from "react";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { api } from "@/lib/api";
import { formatInr } from "@/lib/format";

const REASON_LABELS = {
  reconciliation_required: "Reconciliation required",
  awaiting_payment: "Awaiting payment",
  termination_requested: "Termination requested",
  refund_pending: "Refund pending",
  refund_failed: "Refund failed",
  webhook_incomplete: "Webhook incomplete",
  funding_incomplete: "Funding incomplete",
};

function rupees(paise) {
  if (paise == null || Number.isNaN(Number(paise))) return "—";
  return formatInr(Number(paise) / 100);
}

function reasonLabel(reason) {
  return REASON_LABELS[reason] || reason;
}

export default function PaymentReviewsPage() {
  const [reviews, setReviews] = useState([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busyKey, setBusyKey] = useState("");
  const [confirm, setConfirm] = useState(null);
  const [dashboardRefundId, setDashboardRefundId] = useState({});

  useEffect(() => {
    let active = true;
    api(`/api/admin/payment-reviews?page=${page}`)
      .then((res) => {
        if (!active) return;
        setReviews(Array.isArray(res.reviews) ? res.reviews : []);
        setTotal(Number(res.total) || 0);
        setPageSize(Number(res.pageSize) || 10);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Could not load payment reviews.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page]);

  const refresh = async (nextPage = page) => {
    const res = await api(`/api/admin/payment-reviews?page=${nextPage}`);
    setReviews(Array.isArray(res.reviews) ? res.reviews : []);
    setTotal(Number(res.total) || 0);
    setPageSize(Number(res.pageSize) || 10);
    setError("");
  };

  const runAction = async () => {
    if (!confirm || busyKey) return;
    setBusyKey(confirm.key);
    setError("");
    setSuccess("");
    try {
      const result = await api(confirm.path, {
        method: "POST",
        body: JSON.stringify(confirm.payload ?? {}),
      });
      const serverMessage = result?.message
        || (result?.merchantRefundId
          ? `The server kept refund ${result.merchantRefundId}. A second refund id was not created.`
          : "The server finished the review.");
      setSuccess(result?.outcome ? `${serverMessage} Outcome: ${result.outcome}.` : serverMessage);
      setConfirm(null);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "The review action failed.");
      setSuccess("");
    } finally {
      setBusyKey("");
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const busy = Boolean(busyKey);

  return (
    <div className="max-w-[1400px] space-y-4">
      <div>
        <h1 className="text-[20px] font-semibold">Payment reviews</h1>
        <p className="mt-1 max-w-3xl text-[13px] leading-5 text-zinc-500">
          These actions ask the server to read the recorded gateway and apply the existing escrow rules. This page cannot mark an order paid, a refund successful, or an escrow funded.
        </p>
      </div>
      {error ? <p className="text-[13px] text-red-600">{error}</p> : null}
      {success ? <p className="text-[13px] text-emerald-700">{success}</p> : null}
      {loading ? <p className="text-[13px] text-zinc-500">Loading payment reviews…</p> : null}
      {!loading && reviews.length === 0 ? (
        <p className="text-[13px] text-zinc-500">No unresolved payment reviews.</p>
      ) : null}
      <div className="space-y-3">
        {reviews.map((review) => (
          <article key={review.orderId} className="rounded-[20px] border border-zinc-200 bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-[14px] font-semibold">{review.orderId}</div>
                <div className="mt-1 text-[12px] text-zinc-500">
                  {review.gateway || "razorpay"} · {review.razorpayMode || "mode"} · {review.currency || "INR"} · {review.state}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[14px] font-semibold">{rupees(review.amountPaise)}</div>
                <div className="text-[11px] text-zinc-500">
                  Project {rupees(review.fixedPricePaise)} · fee {rupees(review.platformFeePaise)}
                </div>
              </div>
            </div>
            <dl className="mt-3 grid gap-2 text-[12px] text-zinc-600 sm:grid-cols-2">
              <div>Project {review.projectId}</div>
              <div>Customer {review.customerId}</div>
              <div>Razorpay {review.razorpayPaymentId || review.razorpayOrderId || "—"}</div>
              <div>Updated {review.updatedAt ? new Date(review.updatedAt).toLocaleString("en-IN", { hour12: false }) : "—"}</div>
            </dl>
            <div className="mt-3 flex flex-wrap gap-2">
              {(review.reasons || []).map((reason) => (
                <span key={reason} className="rounded-full bg-amber-50 px-2 py-1 text-[11px] text-amber-800">
                  {reasonLabel(reason)}
                </span>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirm({
                  key: `${review.orderId}:order`,
                  title: "Reconcile this order?",
                  body: "The server will read this order from its gateway and apply the existing escrow rules. This page cannot mark the order paid.",
                  confirmLabel: "Reconcile order",
                  path: `/api/admin/payment-reviews/${review.orderId}/reconcile`,
                  payload: {},
                })}
                className="h-9 rounded-xl bg-zinc-900 px-3 text-[13px] font-medium text-white disabled:opacity-50"
              >
                Reconcile order
              </button>
            </div>
            <div className="mt-4 space-y-3">
              {(review.refunds || []).map((refund) => (
                <div key={refund.id} className="rounded-2xl border border-zinc-100 bg-zinc-50 p-3">
                  <div className="text-[13px] font-medium">
                    {refund.kind} refund · {refund.gatewayStatus}
                  </div>
                  <div className="mt-1 text-[12px] text-zinc-500">
                    {rupees(refund.amountPaise)} · id {refund.merchantRefundId}
                    {refund.razorpayRefundId ? ` · Razorpay ${refund.razorpayRefundId}` : ""}
                    {refund.providerStatus ? ` · provider ${refund.providerStatus}` : ""}
                    {refund.ledgerApplied ? " · ledger applied" : ""}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirm({
                        key: `${review.orderId}:refund:${refund.merchantRefundId}`,
                        title: "Reconcile this refund?",
                        body: "The server will read this refund from its gateway. A pending or failed gateway status is not treated as a completed refund.",
                        confirmLabel: "Reconcile refund",
                        path: `/api/admin/payment-reviews/${review.orderId}/refunds/reconcile`,
                        payload: { refundId: refund.merchantRefundId },
                      })}
                      className="h-9 rounded-xl border border-zinc-200 bg-white px-3 text-[13px] disabled:opacity-50"
                    >
                      Reconcile refund
                    </button>
                    {refund.replacementEligible ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirm({
                          key: `${review.orderId}:replace:${refund.kind}`,
                          title: "Authorize a replacement refund id?",
                          body: "Razorpay retries the existing refund id. This page does not create a second refund id.",
                          confirmLabel: "Authorize replacement",
                          danger: true,
                          path: `/api/admin/payment-reviews/${review.orderId}/refunds/replace`,
                          payload: { kind: refund.kind },
                        })}
                        className="h-9 rounded-xl border border-red-200 bg-white px-3 text-[13px] text-red-700 disabled:opacity-50"
                      >
                        Authorize replacement
                      </button>
                    ) : null}
                  </div>
                </div>
              ))}
              <div className="flex flex-wrap items-center gap-2">
                <input
                  value={dashboardRefundId[review.orderId] || ""}
                  onChange={(event) => setDashboardRefundId((current) => ({
                    ...current,
                    [review.orderId]: event.target.value,
                  }))}
                  placeholder="Dashboard refund id"
                  className="h-9 w-56 rounded-xl border border-zinc-200 px-3 text-[13px]"
                />
                <button
                  type="button"
                  disabled={busy || !String(dashboardRefundId[review.orderId] || "").trim()}
                  onClick={() => setConfirm({
                    key: `${review.orderId}:dashboard-refund`,
                    title: "Reconcile a dashboard refund id?",
                    body: "The server will look up this refund id on the order. It will not create a refund, and it will not treat a pending or failed status as completed.",
                    confirmLabel: "Reconcile refund",
                    path: `/api/admin/payment-reviews/${review.orderId}/refunds/reconcile`,
                    payload: { refundId: String(dashboardRefundId[review.orderId] || "").trim() },
                  })}
                  className="h-9 rounded-xl border border-zinc-200 px-3 text-[13px] disabled:opacity-50"
                >
                  Reconcile dashboard refund
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
      <div className="flex items-center justify-between text-[13px] text-zinc-500">
        <span>Page {page} of {totalPages} · {total} reviews</span>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={busy || loading || page <= 1}
            onClick={() => {
              setLoading(true);
              setPage((current) => Math.max(1, current - 1));
            }}
            className="h-9 rounded-xl border border-zinc-200 bg-white px-3 disabled:opacity-50"
          >
            Previous
          </button>
          <button
            type="button"
            disabled={busy || loading || page >= totalPages}
            onClick={() => {
              setLoading(true);
              setPage((current) => current + 1);
            }}
            className="h-9 rounded-xl border border-zinc-200 bg-white px-3 disabled:opacity-50"
          >
            Next
          </button>
        </div>
      </div>
      <ConfirmDialog
        open={Boolean(confirm)}
        title={confirm?.title}
        body={typeof confirm?.body === "string" ? confirm.body : ""}
        confirmLabel={confirm?.confirmLabel}
        danger={Boolean(confirm?.danger)}
        busy={busy}
        onCancel={() => {
          if (!busy) setConfirm(null);
        }}
        onConfirm={runAction}
      />
    </div>
  );
}
