import { api } from "@/lib/api";

export type ChangeStatus = "pending" | "changes_requested" | "approved" | "rejected";

export type ChangePayload = {
  profile?: object;
  availability?: object;
  gigs?: unknown[];
  addons?: unknown[];
};

export type ChangeRequestView = {
  id: string;
  status: ChangeStatus;
  generation: number;
  reviewReason: string;
  proposed: ChangePayload;
  submittedAt: string;
  history: Array<{ generation: number; action: string; reason: string; at: string }>;
};

export function providerProfileIsLocked(user?: { role?: string; providerApprovalStatus?: string } | null) {
  return user?.role === "provider" && user.providerApprovalStatus === "approved";
}

export async function loadOpenChangeRequest() {
  return api<{ request: ChangeRequestView | null }>("/api/provider/change-requests/current");
}

function mergePayload(base: ChangePayload = {}, next: ChangePayload): ChangePayload {
  return {
    ...(base.profile || next.profile
      ? { profile: { ...(base.profile || {}), ...(next.profile || {}) } }
      : {}),
    ...(base.availability || next.availability
      ? { availability: { ...(base.availability || {}), ...(next.availability || {}) } }
      : {}),
    ...((base.gigs || next.gigs) ? { gigs: [...(base.gigs || []), ...(next.gigs || [])] } : {}),
    ...((base.addons || next.addons) ? { addons: [...(base.addons || []), ...(next.addons || [])] } : {}),
  };
}

export async function submitProviderChange(next: ChangePayload) {
  const { request } = await loadOpenChangeRequest();
  if (request?.status === "pending") {
    throw new Error(
      "A change request is already pending review. Wait for the admin decision before submitting more changes. Customers still see your approved profile.",
    );
  }
  if (request?.status === "changes_requested") {
    const result = await api<{ request: ChangeRequestView }>("/api/provider/change-requests/current", {
      method: "PUT",
      body: JSON.stringify({ ...mergePayload(request.proposed, next), generation: request.generation }),
    });
    notifyChangeRequestsChanged();
    return result;
  }
  const result = await api<{ request: ChangeRequestView }>("/api/provider/change-requests", {
    method: "POST",
    body: JSON.stringify(next),
  });
  notifyChangeRequestsChanged();
  return result;
}

const changeListeners = new Set<() => void>();

export function notifyChangeRequestsChanged() {
  changeListeners.forEach((listener) => listener());
}

export function subscribeChangeRequests(listener: () => void) {
  changeListeners.add(listener);
  return () => {
    changeListeners.delete(listener);
  };
}

export async function uploadProposalFiles(files: File[]) {
  if (!files.length) return [];
  const form = new FormData();
  files.forEach((file) => form.append("portfolioImages", file));
  const result = await api<{ files: Array<{ id: string }> }>("/api/provider/change-requests/uploads", {
    method: "POST",
    body: form,
  });
  return (result.files || []).map((file) => file.id);
}

export const CHANGE_SUBMITTED =
  "Submitted for admin review. Customers still see your approved profile until this request is approved.";
