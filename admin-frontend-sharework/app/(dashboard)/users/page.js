"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import UserFilter from "@/components/users/UserFilter";
import UserTable from "@/components/users/UserTable";
import UserDetailsModal from "@/components/users/UserDetailsModal";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { api } from "@/lib/api";
import { formatDay, initialsAvatar, roleLabel } from "@/lib/format";

function reviewLabel(status, role) {
  if (role !== "provider") return "—";
  if (status === "pending") return "Pending";
  if (status === "approved") return "Approved";
  if (status === "rejected") return "Rejected";
  return "Legacy";
}

function mapUser(user) {
  const approval = user.role === "provider" ? (user.providerApprovalStatus ?? null) : null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: roleLabel(user.role),
    rawRole: user.role,
    joined: formatDay(user.createdAt),
    projects: "—",
    status: user.isBanned ? "Suspended" : "Active",
    avatar: user.avatar || initialsAvatar(user.name),
    isBanned: Boolean(user.isBanned),
    bannedReason: user.bannedReason || "",
    phone: user.phone || "",
    providerApprovalStatus: approval,
    providerRejectionReason: user.providerRejectionReason || "",
    reviewLabel: reviewLabel(approval, user.role),
    profileReview: user.profileReview ?? null,
    profileMissingCount: user.profileReview?.missingRequired?.length ?? null,
    profileCompletedCount: user.profileReview?.completedRequired ?? null,
    profileRequiredCount: user.profileReview?.totalRequired ?? null,
  };
}

export default function UsersPage() {
  const searchParams = useSearchParams();
  const initialApproval = ["pending", "approved", "rejected", "legacy"].includes(searchParams.get("approval"))
    ? searchParams.get("approval")
    : "all";
  const [role, setRole] = useState("All");
  const [approval, setApproval] = useState(initialApproval);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(null);
  const [detail, setDetail] = useState(null);
  const [users, setUsers] = useState([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const queryRole = role === "Clients" ? "customer" : role === "Freelancers" ? "provider" : "";

  const load = async (nextPage = 1) => {
    const params = new URLSearchParams({ page: String(nextPage) });
    if (queryRole) params.set("role", queryRole);
    if (approval !== "all") params.set("approval", approval);
    if (query.trim()) params.set("q", query.trim());
    const res = await api(`/api/admin/users?${params.toString()}`);
    setUsers((res.users ?? []).map(mapUser));
    setTotal(res.total ?? 0);
    setPage(res.page ?? nextPage);
  };

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ page: "1" });
    const nextRole = role === "Clients" ? "customer" : role === "Freelancers" ? "provider" : "";
    if (nextRole) params.set("role", nextRole);
    if (approval !== "all") params.set("approval", approval);
    api(`/api/admin/users?${params.toString()}`)
      .then((res) => {
        if (!active) return;
        setUsers((res.users ?? []).map(mapUser));
        setTotal(res.total ?? 0);
        setPage(res.page ?? 1);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Could not load users.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [role, approval]);

  const search = async () => {
    setLoading(true);
    try {
      await load(1);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load users.");
    } finally {
      setLoading(false);
    }
  };

  const openDetail = async (user) => {
    setSelected(user);
    setDetail(null);
    try {
      const res = await api(`/api/admin/users/${user.id}`);
      setDetail(res);
      if (res.user) setSelected(mapUser(res.user));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load user detail.");
    }
  };

  const openedUser = useRef("");
  useEffect(() => {
    const userId = searchParams.get("user");
    if (!userId || openedUser.current === userId) return;
    openedUser.current = userId;
    openDetail({ id: userId });
  }, [searchParams]);

  const decide = async (path, body, successText) => {
    if (!selected || busyId) return false;
    setBusyId(selected.id);
    try {
      const res = await api(path, {
        method: "POST",
        body: body ? JSON.stringify(body) : undefined,
      });
      setSuccess(successText);
      setError("");
      if (res.user) setSelected(mapUser(res.user));
      const detailRes = await api(`/api/admin/users/${selected.id}`);
      setDetail(detailRes);
      await load(page);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update provider.");
      setSuccess("");
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const messageProvider = (user, message) =>
    decide(
      `/api/admin/providers/${user.id}/message`,
      { message },
      `Message sent to ${user.name}.`,
    );

  const openDelete = async (user) => {
    setError("");
    setSuccess("");
    setBusyId(user.id);
    try {
      const preview = await api(`/api/admin/users/${user.id}/deletion-preview`);
      setDeleting({ user, preview });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load this user's data.");
    } finally {
      setBusyId(null);
    }
  };

  const deleteUser = async () => {
    if (!deleting || deleteBusy) return;
    const { user, preview } = deleting;
    setDeleteBusy(true);
    try {
      await api(`/api/admin/users/${user.id}`, {
        method: "DELETE",
        body: JSON.stringify({
          force: (preview?.blockers ?? []).length > 0,
          reason: "Deleted from admin console",
        }),
      });
      setSuccess(`${user.name} and all related data were deleted.`);
      setError("");
      setDeleting(null);
      if (selected?.id === user.id) setSelected(null);
      await load(page);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete this user.");
      setSuccess("");
      setDeleting(null);
    } finally {
      setDeleteBusy(false);
    }
  };

  const deleteBody = (() => {
    if (!deleting) return "";
    const counts = deleting.preview?.counts ?? {};
    const parts = [
      counts.projects ? `${counts.projects} project(s)` : "",
      counts.gigs ? `${counts.gigs} gig(s)` : "",
      counts.conversations ? `${counts.conversations} conversation(s)` : "",
      counts.messages ? `${counts.messages} message(s)` : "",
      counts.files ? `${counts.files} uploaded file(s)` : "",
    ].filter(Boolean);
    const base = `This permanently deletes ${deleting.user.name} (${deleting.user.email})${
      parts.length ? ` along with ${parts.join(", ")}` : ""
    }, plus their profile, escrow, ledger and review records. This cannot be undone.`;
    const blockers = deleting.preview?.blockers ?? [];
    if (blockers.length === 0) return base;
    return `${base} Still live: ${blockers.map((blocker) => blocker.message).join(" ")} Deleting anyway removes that money trail too.`;
  })();

  const banUser = async () => {
    if (!confirm || busyId) return;
    setBusyId(confirm.user.id);
    try {
      await api(`/api/admin/users/${confirm.user.id}/ban`, {
        method: "PUT",
        body: JSON.stringify({
          isBanned: confirm.isBanned,
          reason: confirm.isBanned ? "Banned from admin console" : undefined,
        }),
      });
      setSuccess(confirm.isBanned ? "User suspended." : "User restored.");
      setError("");
      await load(page);
      setConfirm(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update user.");
      setSuccess("");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="max-w-[1400px] space-y-4">
      <UserFilter
        role={role}
        setRole={setRole}
        query={query}
        setQuery={setQuery}
        onSearch={search}
        approval={approval}
        setApproval={setApproval}
      />
      {error ? <p className="text-[13px] text-red-600">{error}</p> : null}
      {success ? <p className="text-[13px] text-emerald-700">{success}</p> : null}
      {loading ? <p className="text-[13px] text-zinc-500">Loading users…</p> : null}
      {!loading && users.length === 0 ? <p className="text-[13px] text-zinc-500">No users found.</p> : null}
      <UserTable
        users={users}
        onView={openDetail}
        onBan={(user, isBanned) => setConfirm({ user, isBanned })}
        onDelete={openDelete}
        busyId={busyId}
      />
      <div className="flex justify-between text-[12px] text-zinc-500">
        <span>{total} users</span>
        <div className="flex gap-2">
          <button disabled={page <= 1 || loading} onClick={() => load(page - 1)} className="h-8 px-3 rounded-lg border disabled:opacity-40">
            Prev
          </button>
          <button disabled={users.length === 0 || users.length >= total || loading} onClick={() => load(page + 1)} className="h-8 px-3 rounded-lg border disabled:opacity-40">
            Next
          </button>
        </div>
      </div>
      <UserDetailsModal
        key={selected?.id || "none"}
        user={selected}
        detail={detail}
        busy={Boolean(busyId)}
        onClose={() => setSelected(null)}
        onApprove={(user) => decide(`/api/admin/providers/${user.id}/approve`, null, "Provider approved.")}
        onReject={(user, reason) =>
          decide(`/api/admin/providers/${user.id}/reject`, { reason }, "Provider rejected.")
        }
        onMessage={messageProvider}
      />
      <ConfirmDialog
        open={Boolean(confirm)}
        title={confirm?.isBanned ? "Suspend user?" : "Restore user?"}
        body={
          confirm?.isBanned
            ? `This bans ${confirm?.user?.name} from signing in. Role and credentials are not changed.`
            : `This restores ${confirm?.user?.name}.`
        }
        confirmLabel={confirm?.isBanned ? "Suspend" : "Restore"}
        danger={Boolean(confirm?.isBanned)}
        busy={Boolean(busyId)}
        onCancel={() => setConfirm(null)}
        onConfirm={banUser}
      />
      <ConfirmDialog
        open={Boolean(deleting)}
        title={deleting?.preview?.blockers?.length ? "Delete user with live work?" : "Delete user permanently?"}
        body={deleteBody}
        confirmLabel={deleting?.preview?.blockers?.length ? "Delete anyway" : "Delete forever"}
        danger
        busy={deleteBusy}
        onCancel={() => setDeleting(null)}
        onConfirm={deleteUser}
      />
    </div>
  );
}
