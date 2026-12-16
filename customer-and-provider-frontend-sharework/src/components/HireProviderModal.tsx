"use client";

import { useState } from "react";
import { ArrowRight, Clock, FolderKanban, X } from "lucide-react";
import { createHourlyHiringRequest } from "@/lib/hourly";
import { hasHourlyRate, type ExpressHourlyHiringRequest, type ExpressHourlyPricing } from "@/lib/express";
import { useLocale } from "@/lib/i18n/LocaleContext";

export type HireProviderTarget = {
  id: string;
  name: string;
  startingPrice?: number | null;
  hourlyPricing?: ExpressHourlyPricing | null;
  projectPricingEnabled?: boolean;
};

function displayName(name: string) {
  const parts = String(name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "this provider";
  return parts[0];
}

/**
 * Engagement model chooser. Hourly requests are stored as estimates; the existing
 * project flow is only handed back to the caller, never duplicated here.
 */
export default function HireProviderModal({
  provider,
  onClose,
  onProjectHire,
  onHourlyCreated,
}: {
  provider: HireProviderTarget;
  onClose: () => void;
  onProjectHire: () => void | Promise<void>;
  onHourlyCreated?: (request: ExpressHourlyHiringRequest) => void;
}) {
  const { formatMoney } = useLocale();
  const hourlyEnabled = hasHourlyRate(provider.hourlyPricing);
  const projectEnabled = provider.projectPricingEnabled !== false;
  const hourlyRate = Number(provider.hourlyPricing?.rate) || 0;
  const [mode, setMode] = useState<"choose" | "hourly">(hourlyEnabled && projectEnabled ? "choose" : "hourly");
  const [description, setDescription] = useState("");
  const [hoursInput, setHoursInput] = useState("");
  const [duration, setDuration] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<ExpressHourlyHiringRequest | null>(null);

  const estimatedHours = Number(hoursInput);
  const estimatedTotal =
    Number.isFinite(estimatedHours) && estimatedHours > 0 ? hourlyRate * estimatedHours : 0;

  const submitHourly = async () => {
    if (submitting) return;
    setError(null);

    if (description.trim().length < 20) {
      setError("Describe the work in at least 20 characters.");
      return;
    }
    if (!Number.isFinite(estimatedHours) || estimatedHours < 2) {
      setError("The minimum booking is 2 hours.");
      return;
    }
    if (duration.trim().length < 2) {
      setError("Add the expected duration, for example 2 weeks.");
      return;
    }

    setSubmitting(true);
    try {
      const request = await createHourlyHiringRequest({
        providerId: provider.id,
        workDescription: description.trim(),
        estimatedHours,
        expectedDuration: duration.trim(),
      });
      setCreated(request);
      onHourlyCreated?.(request);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the hiring request.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Hire ${provider.name}`}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-[#0e0e0f]/60 p-4 backdrop-blur-[8px]"
      onClick={onClose}
    >
      <div
        className="relative max-h-[90vh] w-full max-w-[560px] overflow-y-auto rounded-[12px] border border-[#E4E5E7] bg-white p-6 shadow-[0_20px_80px_rgba(0,0,0,0.28)]"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full border border-[#E4E5E7] bg-[#F5F5F5] text-[#62646A] transition hover:bg-[#EFEFEF] hover:text-[#222325]"
        >
          <X size={15} />
        </button>

        <h2 className="pr-10 text-[18px] font-extrabold text-[#222325]">
          {created ? "Request sent" : `Hire ${displayName(provider.name)}`}
        </h2>

        {created ? (
          <div className="mt-4 space-y-3">
            <p className="text-[13px] leading-relaxed text-[#62646A]">
              Your hourly request was sent. The provider will accept or reject it, and recorded
              hours need your approval before any payment is discussed.
            </p>
            <div className="rounded-[8px] border border-[#E4E5E7] bg-[#FAFAFA] p-3 text-[12px] text-[#404145]">
              <div className="flex justify-between">
                <span>Hourly rate</span>
                <span className="font-semibold">
                  {formatMoney(created.hourlyRate)}
                  /hour
                </span>
              </div>
              <div className="mt-1 flex justify-between">
                <span>Estimated hours</span>
                <span className="font-semibold">{created.estimatedHours}</span>
              </div>
              <div className="mt-1 flex justify-between">
                <span>Estimated cost</span>
                <span className="font-semibold">{formatMoney(created.estimatedTotal)}</span>
              </div>
            </div>
            <p className="text-[11px] text-[#95979D]">
              The estimate is not a charge. Track and approve hours under Hourly engagements.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="h-10 w-full rounded-[8px] bg-[#111111] text-[13px] font-semibold text-white transition hover:bg-[#333333]"
            >
              Done
            </button>
          </div>
        ) : mode === "choose" ? (
          <div className="mt-4 space-y-3">
            <p className="text-[13px] text-[#62646A]">
              This provider supports both engagement models. Choose how you want to work.
            </p>
            {hourlyEnabled ? (
              <button
                type="button"
                onClick={() => setMode("hourly")}
                className="flex w-full items-start gap-3 rounded-[10px] border border-[#E4E5E7] bg-white p-4 text-left transition hover:border-[#111111] hover:shadow-[0_8px_24px_rgba(0,0,0,0.08)]"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#2563EB]">
                  <Clock size={17} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-bold text-[#222325]">Hourly engagement</span>
                  <span className="mt-0.5 block text-[12px] text-[#62646A]">
                    {formatMoney(hourlyRate)}/hour. Describe the work, estimate hours and duration.
                  </span>
                </span>
                <ArrowRight size={15} className="mt-2 shrink-0 text-[#95979D]" />
              </button>
            ) : null}
            {projectEnabled ? (
              <button
                type="button"
                onClick={() => void onProjectHire()}
                className="flex w-full items-start gap-3 rounded-[10px] border border-[#E4E5E7] bg-white p-4 text-left transition hover:border-[#111111] hover:shadow-[0_8px_24px_rgba(0,0,0,0.08)]"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F1F1F4] text-[#222325]">
                  <FolderKanban size={17} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-bold text-[#222325]">Project-based engagement</span>
                  <span className="mt-0.5 block text-[12px] text-[#62646A]">
                    Chat, then agree a fixed price and timeline. Project pricing starts at{" "}
                    {formatMoney(provider.startingPrice ?? 0)}.
                  </span>
                </span>
                <ArrowRight size={15} className="mt-2 shrink-0 text-[#95979D]" />
              </button>
            ) : null}
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            <div className="rounded-[8px] border border-[#E4E5E7] bg-[#FAFAFA] p-3">
              <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#7A7D85]">
                Hourly rate
              </span>
              <div className="mt-0.5 text-[20px] font-extrabold text-[#111827]">
                {formatMoney(hourlyRate)}
                <span className="text-[13px] font-semibold text-[#62646A]">/hour</span>
              </div>
            </div>

            <label className="block">
              <span className="mb-1 block text-[12px] font-medium text-[#3F3F46]">
                Describe the required work
              </span>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                maxLength={3000}
                placeholder="What needs to be built, fixed or maintained?"
                className="w-full rounded-[8px] border border-[#D4D4D8] px-3 py-2 text-[13px] outline-none focus:border-[#222325]"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1 block text-[12px] font-medium text-[#3F3F46]">
                  Estimated hours
                </span>
                <input
                  value={hoursInput}
                  onChange={(e) => setHoursInput(e.target.value)}
                  inputMode="decimal"
                  placeholder="e.g. 10"
                  className="h-10 w-full rounded-[8px] border border-[#D4D4D8] px-3 text-[13px] outline-none focus:border-[#222325]"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[12px] font-medium text-[#3F3F46]">
                  Expected duration
                </span>
                <input
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
                  maxLength={60}
                  placeholder="e.g. 2 weeks"
                  className="h-10 w-full rounded-[8px] border border-[#D4D4D8] px-3 text-[13px] outline-none focus:border-[#222325]"
                />
              </label>
            </div>

            <div className="flex items-center justify-between rounded-[8px] border border-[#E4E5E7] bg-[#FAFAFA] px-3 py-2.5">
              <span className="text-[12px] text-[#62646A]">Estimated cost</span>
              <span className="text-[15px] font-extrabold text-[#111827]">
                {formatMoney(estimatedTotal)}
              </span>
            </div>
            <p className="text-[11px] text-[#95979D]">
              Estimate only: hourly rate × estimated hours. Nothing is charged now. You approve
              recorded hours later.
            </p>

            {error ? (
              <p className="text-[12px] text-red-600" role="alert">
                {error}
              </p>
            ) : null}

            <div className="flex gap-2">
              {hourlyEnabled && projectEnabled ? (
                <button
                  type="button"
                  onClick={() => setMode("choose")}
                  className="h-10 flex-1 rounded-[8px] border border-[#E4E5E7] text-[13px] font-medium text-[#404145]"
                >
                  Back
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => void submitHourly()}
                disabled={submitting}
                className="h-10 flex-1 rounded-[8px] bg-[#111111] text-[13px] font-semibold text-white transition hover:bg-[#333333] disabled:opacity-60"
              >
                {submitting ? "Sending…" : "Send hiring request"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
