"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useUnsavedChangesGroup } from "@/navigation/useUnsavedChangesGroup";
import { ImagePlus, X } from "lucide-react";
import { Plus } from "@/components/icons/HtmlIcons";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/use-async";
import { packagesForCategory } from "@/lib/constants";
import { useSession } from "@/components/session/use-session";
import { padDescription, type ExpressGig } from "@/lib/express";
import { useLocale } from "@/lib/i18n/LocaleContext";
import { ErrorNote, Loader } from "@/components/app/ui";
import { fileHref, MAX_UPLOAD_BYTES, validateUploadFile, type StoredFileRef } from "@/lib/files";
import { ChangeRequestBanner } from "@/components/app/ChangeRequestBanner";
import { useSpaNav } from "@/components/app/SpaNav";
import {
  CHANGE_SUBMITTED,
  providerProfileIsLocked,
  submitProviderChange,
  uploadProposalFiles,
} from "@/lib/providerChange";

const MAX_IMAGES = 8;

/**
 * Image picker used when creating or editing a service: click or drag-and-drop,
 * thumbnail previews with per-file removal, and inline validation feedback.
 */
function ImageUploadField({
  files,
  existing = [],
  disabled = false,
  onChange,
  onError,
}: {
  files: File[];
  existing?: StoredFileRef[];
  disabled?: boolean;
  onChange: (files: File[]) => void;
  onError: (error: Error | null) => void;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const previews = useMemo(
    () => files.map((file) => ({ file, url: URL.createObjectURL(file) })),
    [files],
  );
  useEffect(() => {
    return () => previews.forEach((preview) => URL.revokeObjectURL(preview.url));
  }, [previews]);

  const acceptFiles = (incoming: File[]) => {
    if (!incoming.length) return;
    const room = MAX_IMAGES - files.length;
    if (room <= 0) {
      onError(new Error(`You can add up to ${MAX_IMAGES} images per service.`));
      return;
    }
    const images = incoming.filter((file) => (file.type || "").startsWith("image/"));
    const sized = images.filter((file) => file.size <= MAX_UPLOAD_BYTES);
    const next = sized.slice(0, room);
    if (images.length !== incoming.length) {
      onError(new Error("Only image files (JPG, PNG, WebP, GIF) can be uploaded here."));
    } else if (sized.length !== images.length) {
      onError(new Error("Some images were skipped because they are larger than 25MB."));
    } else if (next.length !== sized.length) {
      onError(new Error(`Only ${MAX_IMAGES} images can be added per service.`));
    } else {
      onError(null);
    }
    if (next.length) onChange([...files, ...next]);
  };

  const removeAt = (index: number) => onChange(files.filter((_, i) => i !== index));

  const savedImages = existing.filter((file) => fileHref(file) !== null);

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-zinc-500">
          Portfolio images
        </span>
        <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10.5px] font-semibold text-zinc-600">
          {files.length}/{MAX_IMAGES}
        </span>
      </div>

      <input
        ref={inputRef}
        type="file"
        multiple
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          acceptFiles(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />

      <button
        type="button"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (!disabled) acceptFiles(Array.from(e.dataTransfer.files ?? []));
        }}
        className={`mt-1.5 flex w-full flex-col items-center justify-center gap-0.5 rounded-[10px] border border-dashed px-4 py-5 text-center transition disabled:cursor-not-allowed disabled:opacity-60 ${
          dragging
            ? "border-[#16A34A] bg-[#F0FDF4]"
            : "border-zinc-300 bg-zinc-50/60 hover:border-zinc-400 hover:bg-zinc-50"
        }`}
      >
        <span
          className={`flex h-9 w-9 items-center justify-center rounded-full transition ${
            dragging
              ? "bg-[#16A34A] text-white"
              : "bg-white text-[#16A34A] shadow-sm ring-1 ring-zinc-200"
          }`}
        >
          <ImagePlus size={16} aria-hidden="true" />
        </span>
        <span className="mt-1 text-[12px] font-semibold text-zinc-800">
          {dragging ? (
            "Drop images to upload"
          ) : (
            <>
              Drag &amp; drop images, or{" "}
              <span className="text-[#16A34A] underline decoration-dotted underline-offset-2">browse</span>
            </>
          )}
        </span>
        <span className="text-[10.5px] text-zinc-500">
          JPG, PNG, GIF or WebP · up to {MAX_IMAGES} images · max 25MB each
        </span>
      </button>

      {savedImages.length ? (
        <div className="mt-2.5">
          <div className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-zinc-400">
            Already saved
          </div>
          <ul className="mt-1.5 flex flex-wrap gap-2">
            {savedImages.map((file, index) => {
              const src = fileHref(file);
              return (
                <li
                  key={file.id ?? index}
                  className="relative h-14 w-14 overflow-hidden rounded-lg border border-zinc-200 bg-zinc-100"
                >
                  {src ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={src}
                      alt={file.originalName || "Saved portfolio image"}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="flex h-full items-center justify-center text-zinc-400">
                      <ImagePlus size={14} aria-hidden="true" />
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      {previews.length ? (
        <ul className="mt-2.5 grid grid-cols-3 gap-2 sm:grid-cols-4">
          {previews.map((preview, index) => (
            <li
              key={preview.url}
              className="group relative aspect-square overflow-hidden rounded-lg border border-zinc-200 bg-zinc-100"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={preview.url}
                alt={preview.file.name}
                className="h-full w-full object-cover"
              />
              <button
                type="button"
                disabled={disabled}
                onClick={() => removeAt(index)}
                aria-label={`Remove ${preview.file.name}`}
                className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-white opacity-0 transition hover:bg-red-600 focus-visible:opacity-100 group-hover:opacity-100"
              >
                <X size={11} aria-hidden="true" />
              </button>
              <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/70 to-transparent px-1.5 pb-1 pt-3 text-[9.5px] font-medium text-white">
                {preview.file.name}
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      {files.length ? (
        <button
          type="button"
          disabled={disabled}
          onClick={() => onChange([])}
          className="mt-2 text-[10.5px] font-semibold text-zinc-500 underline decoration-dotted underline-offset-2 hover:text-zinc-800"
        >
          Clear selection
        </button>
      ) : null}
    </div>
  );
}

function buildDefaultPackages(category: string) {
  return packagesForCategory(category).map((pkg) => ({
    name: pkg.name as "Fixed price",
    description: pkg.description || `${pkg.name} fixed-price package.`,
    fixedPrice: pkg.price,
    deliveryDays: pkg.deliveryDays,
    revisions: 1,
    features: pkg.features.length ? pkg.features : ["Scope as listed"],
  }));
}

type MeResponse = {
  profile: { categories?: string[] } | null;
};

export default function ServicesManager() {
  const spa = useSpaNav();
  const me = useAsync<MeResponse>(() => api("/api/users/me"), []);
  const category = me.data?.profile?.categories?.[0]?.trim() ?? "";

  if (me.loading && !me.data) return <Loader label="Loading your service category…" />;
  if (me.error) return <ErrorNote error={me.error} />;
  if (!category) {
    return (
      <div className="rounded-[12px] border border-amber-200 bg-amber-50 p-4 text-[13px] text-amber-900">
        <p className="font-semibold">Choose your service category first.</p>
        <p className="mt-1 leading-relaxed">
          Your services use the category selected on your provider profile. Choose one there
          before creating a service.
        </p>
        <button
          type="button"
          onClick={() => spa.setView("profile")}
          className="mt-3 h-8 rounded-[4px] bg-zinc-900 px-3 text-[12px] font-semibold text-white"
        >
          Go to profile
        </button>
      </div>
    );
  }

  return <ServicesManagerContent key={category} category={category} />;
}

function ServicesManagerContent({ category }: { category: string }) {
  const { formatMoney } = useLocale();
  const session = useSession();
  const providerId = session?.user.id;
  const { data, loading, error, reload } = useAsync<{ gigs: ExpressGig[] }>(
    () => {
      if (!providerId) return Promise.resolve({ gigs: [] });
      return api(`/api/providers/${providerId}/gigs`);
    },
    [providerId],
  );
  const [drafts, setDrafts] = useState(() =>
    packagesForCategory(category).map((p) => ({ ...p, title: "", scope: "" })),
  );
  const [portfolioFiles, setPortfolioFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<Error | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [editing, setEditing] = useState<ExpressGig | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editActive, setEditActive] = useState(true);
  const [editFiles, setEditFiles] = useState<File[]>([]);
  const gigsDirty =
    drafts.some((row) => row.title.trim().length > 0 || row.scope.trim().length > 0) ||
    portfolioFiles.length > 0 ||
    editing !== null ||
    editFiles.length > 0;
  useUnsavedChangesGroup("provider-gigs", gigsDirty, () => {
    setDrafts(packagesForCategory(category).map((pkg) => ({ ...pkg, title: "", scope: "" })));
    setPortfolioFiles([]);
    setEditing(null);
    setEditFiles([]);
  });
  const gigs = data?.gigs ?? [];
  const accent = "#16A34A";

  const createGig = async (i: number) => {
    const row = drafts[i];
    const title = row.title.trim();
    if (title.length < 10) {
      setSaveError(new Error("Gig title must be at least 10 characters."));
      return;
    }
    setSaving(true);
    setSaveError(null);
    setSaveSuccess(null);
    try {
      portfolioFiles.forEach(validateUploadFile);
      const description = padDescription(row.scope || row.description || title);
      const packages = buildDefaultPackages(category);
      if (providerProfileIsLocked(session?.user)) {
        const addPortfolioFileIds = await uploadProposalFiles(portfolioFiles);
        await submitProviderChange({
          gigs: [{ op: "create", gig: { title, category, description, packages }, addPortfolioFileIds }],
        });
        setSaveSuccess(CHANGE_SUBMITTED);
      } else {
        const form = new FormData();
        form.append("title", title);
        form.append("category", category);
        form.append("description", description);
        form.append("packages", JSON.stringify(packages));
        portfolioFiles.forEach((file) => form.append("portfolioImages", file));
        await api("/api/gigs", { method: "POST", body: form });
        setSaveSuccess("Gig created.");
      }
      setDrafts((rows) => rows.map((r, idx) => (idx === i ? { ...r, title: "", scope: "" } : r)));
      setPortfolioFiles([]);
      reload();
    } catch (err) {
      setSaveError(err instanceof Error ? err : new Error("Could not create gig."));
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (gig: ExpressGig) => {
    setEditing(gig);
    setEditTitle(gig.title);
    setEditDescription(gig.description);
    setEditActive(gig.isActive !== false);
    setEditFiles([]);
    setSaveError(null);
    setSaveSuccess(null);
  };

  const updateGig = async () => {
    if (!editing || saving) return;
    const title = editTitle.trim();
    if (title.length < 10) {
      setSaveError(new Error("Gig title must be at least 10 characters."));
      return;
    }
    setSaving(true);
    setSaveError(null);
    setSaveSuccess(null);
    try {
      editFiles.forEach(validateUploadFile);
      const description = padDescription(editDescription || title);
      if (providerProfileIsLocked(session?.user)) {
        const addPortfolioFileIds = await uploadProposalFiles(editFiles);
        await submitProviderChange({
          gigs: [
            {
              op: "update",
              gigId: editing.id,
              gig: { title, description, isActive: editActive },
              ...(addPortfolioFileIds.length ? { addPortfolioFileIds } : {}),
            },
          ],
        });
        setSaveSuccess(CHANGE_SUBMITTED);
      } else {
        const form = new FormData();
        form.append("title", title);
        form.append("description", description);
        form.append("isActive", editActive ? "true" : "false");
        editFiles.forEach((file) => form.append("portfolioImages", file));
        await api(`/api/gigs/${editing.id}`, { method: "PUT", body: form });
        setSaveSuccess("Gig updated.");
      }
      setEditing(null);
      setEditFiles([]);
      reload();
    } catch (err) {
      setSaveError(err instanceof Error ? err : new Error("Could not update gig."));
    } finally {
      setSaving(false);
    }
  };

  const removeGig = async (gig: ExpressGig) => {
    if (saving) return;
    setSaving(true);
    setSaveError(null);
    setSaveSuccess(null);
    try {
      if (providerProfileIsLocked(session?.user)) {
        await submitProviderChange({ gigs: [{ op: "delete", gigId: gig.id }] });
        setSaveSuccess(CHANGE_SUBMITTED);
      } else {
        await api(`/api/gigs/${gig.id}`, { method: "DELETE" });
        setSaveSuccess("Gig deleted.");
      }
      reload();
    } catch (err) {
      setSaveError(err instanceof Error ? err : new Error("Could not delete gig."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <ChangeRequestBanner active={providerProfileIsLocked(session?.user)} />
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => document.getElementById("gig-create")?.scrollIntoView({ behavior: "smooth", block: "start" })}
          className="flex min-h-[36px] opacity-90 hover:opacity-100 items-center gap-1 rounded-[4px] px-3 py-1.5 text-[12px] font-semibold text-white"
          style={{ background: accent }}
        >
          <Plus className="h-3 w-3" /> New Gig
        </button>
      </div>

      {error ? <ErrorNote error={error} className="mt-4" /> : null}
      {saveError ? <ErrorNote error={saveError} className="mt-4" /> : null}
      {saveSuccess ? <p className="mt-4 text-[12px] text-green-700">{saveSuccess}</p> : null}

      <div className="mt-6 space-y-3">
        {loading && gigs.length === 0 ? <Loader label="Loading gigs…" /> : null}
        {gigs.map((gig) => {
          const prices = (gig.packages ?? []).map((p) => p.fixedPrice);
          const min = prices.length ? Math.min(...prices) : 0;
          const max = prices.length ? Math.max(...prices) : 0;
          const priceLabel = min === max ? formatMoney(min) : `${formatMoney(min)} – ${formatMoney(max)}`;
          return (
            <div key={gig.id} className="flex justify-between gap-3 rounded-[12px] border border-zinc-200 bg-white p-4">
              <div>
                <div className="text-[14px] font-medium">{gig.title}</div>
                <div className="text-[12px] text-zinc-600">
                  {gig.category} • {priceLabel} • {gig.orders ?? 0} orders
                </div>
              </div>
              <div className="flex items-start gap-2">
                <span className="h-fit rounded-full border border-green-200 bg-green-50 px-2 py-1 text-[11px] text-green-700">
                  {gig.isActive === false ? "Hidden" : "Active"}
                </span>
                <button
                  type="button"
                  onClick={() => startEdit(gig)}
                  className="h-7 rounded border border-zinc-200 px-2 text-[11px]"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => void removeGig(gig)}
                  className="h-7 rounded border border-red-200 px-2 text-[11px] text-red-700"
                >
                  Delete
                </button>
              </div>
            </div>
          );
        })}
          {gigs.length === 0 && !loading && !error ? (
          <p className="text-[13px] text-[#62646A]">No services yet. Use a fixed package below to publish one.</p>
        ) : null}
      </div>

      {editing ? (
        <div className="mt-6 space-y-3 rounded-[12px] border border-zinc-200 bg-white p-4">
          <div className="text-[13px] font-medium">Edit gig</div>
          <input
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
            className="h-8 w-full rounded border border-zinc-200 px-2 text-[12px]"
          />
          <div className="flex h-8 items-center rounded border border-zinc-200 bg-zinc-50 px-2 text-[12px]">
            <span className="text-zinc-500">Category:</span>
            <span className="ml-1 font-medium text-zinc-900">{editing.category}</span>
          </div>
          <textarea
            value={editDescription}
            onChange={(e) => setEditDescription(e.target.value)}
            className="h-20 w-full rounded border border-zinc-200 px-2 py-1 text-[12px]"
          />
          <label className="flex items-center gap-2 text-[12px]">
            <input type="checkbox" checked={editActive} onChange={(e) => setEditActive(e.target.checked)} />
            Active (visible to customers)
          </label>
          <ImageUploadField
            files={editFiles}
            existing={editing.portfolioImages ?? []}
            disabled={saving}
            onChange={(next) => {
              setEditFiles(next);
              setSaveError(null);
            }}
            onError={setSaveError}
          />
          <div className="flex gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => void updateGig()}
              className="h-8 flex-1 rounded bg-zinc-900 text-[12px] text-white disabled:opacity-60"
            >
              {saving ? "Saving…" : "Save changes"}
            </button>
            <button type="button" onClick={() => setEditing(null)} className="h-8 flex-1 rounded border border-zinc-200 text-[12px]">
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      <div className="mt-6 rounded-[12px] border border-zinc-200 bg-white p-4">
        <div id="gig-create" className="text-[13px] font-semibold text-[#222325]">
          Create service — Fixed price
        </div>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <div className="rounded-[10px] border border-zinc-200 bg-zinc-50 px-3 py-2">
            <div className="text-[10px] font-semibold uppercase tracking-[0.06em] text-zinc-500">
              Category from your profile
            </div>
            <div className="mt-0.5 text-[12px] font-semibold text-zinc-900">{category}</div>
            <p className="mt-1 text-[11px] leading-relaxed text-zinc-500">
              Your service category is set on your provider profile and cannot be changed here.
            </p>
          </div>
          <ImageUploadField
            files={portfolioFiles}
            disabled={saving}
            onChange={(next) => {
              setPortfolioFiles(next);
              setSaveError(null);
            }}
            onError={setSaveError}
          />
        </div>
        <div className="mt-3 grid gap-3">
          {drafts.map((h, i) => (
            <div key={h.name} className="rounded-[10px] border border-zinc-200 p-3">
              <div className="text-[12px] font-medium">{h.name}</div>
              <div className="text-[14px] font-bold">{formatMoney(h.price)}*</div>
              <input
                placeholder="Title"
                value={h.title}
                onChange={(e) => setDrafts((rows) => rows.map((r, idx) => (idx === i ? { ...r, title: e.target.value } : r)))}
                className="mt-2 h-7 w-full rounded border border-zinc-200 px-2 text-[11px]"
              />
              <textarea
                placeholder="Scope"
                value={h.scope}
                onChange={(e) => setDrafts((rows) => rows.map((r, idx) => (idx === i ? { ...r, scope: e.target.value } : r)))}
                className="mt-2 h-14 w-full resize-none rounded border border-zinc-200 px-2 py-1 text-[11px]"
              />
              <button
                  type="button"
                  disabled={saving}
                  onClick={() => void createGig(i)}
                  className="mt-2 h-8 w-full rounded-[4px] bg-[#222325] text-[11px] font-bold text-white disabled:opacity-60"
                >
                  {saving ? "Uploading…" : `Publish ${h.name}`}
                </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
