"use client";

import { useEffect } from "react";
import { useAsync } from "@/lib/use-async";
import { ErrorNote } from "@/components/app/ui";
import { loadOpenChangeRequest, subscribeChangeRequests, type ChangeRequestView } from "@/lib/providerChange";
import { AutoDismissNotice } from "@/components/app/AutoDismissNotice";

const label: Record<string, string> = {
  pending: "Pending review",
  changes_requested: "Changes requested",
  approved: "Approved",
  rejected: "Rejected",
};

export function ChangeRequestBanner({ active }: { active: boolean }) {
  const current = useAsync(() => (active ? loadOpenChangeRequest() : Promise.resolve({ request: null })), [active]);
  useEffect(() => subscribeChangeRequests(() => current.reload()), [current.reload]);
  const request = current.data?.request;
  if (!active) return null;
  if (current.error) return <ErrorNote error={current.error} className="mb-4" />;
  if (!request) {
    return (
      <div className="mb-4 rounded-[4px] border border-zinc-200 bg-zinc-50 p-4 text-[13px] text-zinc-700">
        Your profile is approved. Edits are sent to an admin and do not replace the live profile until they are approved.
      </div>
    );
  }
  return <ChangeRequestCard request={request} />;
}

export function ChangeRequestCard({ request }: { request: ChangeRequestView }) {
  const tone =
    request.status === "approved"
      ? "border-green-200 bg-green-50"
      : request.status === "changes_requested" || request.status === "rejected"
        ? "border-red-200 bg-red-50"
        : "border-amber-200 bg-amber-50";
  const sections = [
    request.proposed.profile ? "profile" : "",
    request.proposed.availability ? "availability" : "",
    request.proposed.gigs?.length ? "gigs" : "",
    request.proposed.addons?.length ? "add-ons" : "",
  ].filter(Boolean);
  const content = (
    <>
      <p className="font-semibold">{label[request.status] || request.status}</p>
      <p className="mt-1 text-zinc-700">
        {request.status === "pending"
          ? "This proposal is waiting for an admin. You cannot replace it until they decide. Customers still see the approved profile."
          : request.status === "changes_requested"
            ? "An admin asked for corrections. Update the proposal and submit it again. The approved profile is unchanged."
            : request.status === "approved"
              ? "An admin approved this proposal. Those changes are now on the live profile."
              : "An admin rejected this proposal. Customers still see the previously approved profile."}
      </p>
      {sections.length ? <p className="mt-2 text-zinc-700">Submitted sections: {sections.join(", ")}.</p> : null}
      {request.reviewReason ? <p className="mt-2 text-zinc-800">Admin feedback: {request.reviewReason}</p> : null}
    </>
  );
  // An approved proposal is a one-off confirmation, so it clears itself instead of
  // greeting the provider on every workspace page for the rest of the week.
  if (request.status === "approved") {
    return (
      <AutoDismissNotice noticeKey={`change-request-approved-${request.id}`} tone="green">
        <div className="text-[13px]">{content}</div>
      </AutoDismissNotice>
    );
  }
  return (
    <div className={`mb-4 rounded-[4px] border p-4 text-[13px] ${tone}`}>
      {content}
    </div>
  );
}
