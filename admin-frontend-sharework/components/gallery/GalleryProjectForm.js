"use client";

import { useEffect, useRef, useState } from "react";
import { ImagePlus, Loader2, Search, Upload, X } from "lucide-react";
import {
  createGalleryProject,
  emptyGalleryProject,
  galleryFileUrl,
  galleryFormFromProject,
  searchGalleryProviders,
  updateGalleryProject,
  uploadGalleryThumbnail,
} from "@/lib/gallery";

const OBJECT_ID = /^[a-f0-9]{24}$/i;
const MAX_THUMBNAIL_BYTES = 8 * 1024 * 1024;

function FieldError({ children }) {
  if (!children) return null;
  return <p className="mt-1 text-[11px] font-medium text-red-600">{children}</p>;
}

function Label({ children, htmlFor }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-[12px] font-medium text-zinc-700">
      {children}
    </label>
  );
}

export default function GalleryProjectForm({ open, project, categories, onClose, onSaved }) {
  const isEdit = Boolean(project?.id);
  const [form, setForm] = useState(emptyGalleryProject);
  const [selectedProvider, setSelectedProvider] = useState(null);
  const [providerQuery, setProviderQuery] = useState("");
  const [providerResults, setProviderResults] = useState([]);
  const [providerBusy, setProviderBusy] = useState(false);
  const [thumbnail, setThumbnail] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const next = galleryFormFromProject(project);
    setForm(next);
    setSelectedProvider(project?.provider ? { ...project.provider } : null);
    setProviderQuery(next.providerId ?? "");
    setProviderResults([]);
    setThumbnail(
      project?.thumbnail
        ? { id: project.thumbnail.id, url: project.thumbnail.url }
        : null,
    );
    setError("");
    setFieldErrors({});
    setUploading(false);
    setBusy(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, [open, project]);

  if (!open) return null;

  const update = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
    setFieldErrors((current) => ({ ...current, [key]: undefined }));
  };

  const toggleCategory = (name) => {
    setForm((current) => ({
      ...current,
      categories: current.categories.includes(name)
        ? current.categories.filter((item) => item !== name)
        : [...current.categories, name],
    }));
    setFieldErrors((current) => ({ ...current, categories: undefined }));
  };

  const lookupProvider = async (value = providerQuery) => {
    const query = String(value ?? "").trim();
    if (!query) {
      setError("Enter a Provider ID or provider name to look up.");
      return;
    }
    setProviderBusy(true);
    setError("");
    try {
      const res = await searchGalleryProviders(query, 8);
      const results = res.providers ?? [];
      setProviderResults(results);
      if (results.length === 0) {
        setError("No provider matches that ID or name.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not look up providers.");
    } finally {
      setProviderBusy(false);
    }
  };

  const chooseProvider = (provider) => {
    setSelectedProvider(provider);
    setForm((current) => ({ ...current, providerId: provider.id }));
    setProviderQuery(provider.id);
    setProviderResults([]);
    setFieldErrors((current) => ({ ...current, providerId: undefined }));
  };

  const handleProviderBlur = () => {
    const value = providerQuery.trim();
    if (OBJECT_ID.test(value) && selectedProvider?.id !== value) {
      void lookupProvider(value);
    }
  };

  const handleThumbnail = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setError("Choose an image file for the thumbnail.");
      return;
    }
    if (file.size > MAX_THUMBNAIL_BYTES) {
      setError("Thumbnail must be 8 MB or smaller.");
      return;
    }

    setUploading(true);
    setError("");
    try {
      const res = await uploadGalleryThumbnail(file);
      setThumbnail({ id: res.file.id, url: res.file.url });
      setForm((current) => ({ ...current, thumbnailFileId: res.file.id }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload the thumbnail.");
    } finally {
      setUploading(false);
    }
  };

  const validate = () => {
    const fields = {};
    if (!form.title.trim()) fields.title = "Project title is required.";

    try {
      const parsed = new URL(form.liveUrl.trim());
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new Error();
    } catch {
      fields.liveUrl = "Enter a valid http:// or https:// website URL.";
    }

    if (form.categories.length === 0) fields.categories = "Choose at least one category.";
    if (!OBJECT_ID.test(form.providerId.trim())) {
      fields.providerId = "Choose an existing provider from the lookup.";
    }

    setFieldErrors(fields);
    return Object.keys(fields).length === 0;
  };

  const submit = async () => {
    if (busy || uploading) return;
    setError("");
    if (!validate()) return;

    setBusy(true);
    try {
      let providerId = form.providerId.trim();

      // Always resolve the provider against the database before saving, so the
      // project is tied to a real provider and the gallery can show their live
      // name and avatar rather than anything typed here.
      if (!selectedProvider || selectedProvider.id !== providerId) {
        const lookup = await searchGalleryProviders(providerId, 1);
        const match = (lookup.providers ?? []).find((item) => item.id === providerId);
        if (!match) {
          setFieldErrors((current) => ({
            ...current,
            providerId: "Provider ID does not match an existing provider.",
          }));
          setBusy(false);
          return;
        }
        if (!match.available) {
          setFieldErrors((current) => ({
            ...current,
            providerId: "This provider is not available in the public gallery.",
          }));
          setBusy(false);
          return;
        }
        providerId = match.id;
        setSelectedProvider(match);
      }

      const payload = {
        title: form.title.trim(),
        description: form.description.trim(),
        liveUrl: form.liveUrl.trim(),
        categories: form.categories,
        providerId,
        thumbnailFileId: form.thumbnailFileId ?? null,
        status: form.status,
        featured: form.featured,
        displayOrder: Number(form.displayOrder) || 0,
      };

      const res = isEdit
        ? await updateGalleryProject(project.id, payload)
        : await createGalleryProject(payload);

      onSaved?.(res.project);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the gallery project.");
      if (err?.fields) {
        setFieldErrors((current) => ({ ...current, ...err.fields }));
      }
    } finally {
      setBusy(false);
    }
  };

  const thumbnailUrl = thumbnail ? galleryFileUrl(thumbnail.url) : null;
  const providerMatches = providerResults;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={busy ? undefined : onClose} />
      <div className="relative flex max-h-[92vh] w-full max-w-[760px] flex-col overflow-hidden rounded-[20px] bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-zinc-200 px-5 py-4">
          <div>
            <h3 className="text-[16px] font-semibold">
              {isEdit ? "Edit gallery project" : "Create gallery project"}
            </h3>
            <p className="mt-0.5 text-[12px] text-zinc-500">
              Publish a live website to the customer Live Projects gallery.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-zinc-200 text-zinc-500 transition hover:bg-zinc-50 hover:text-zinc-900 disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {error ? (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[12px] font-medium text-red-700"
            >
              {error}
            </div>
          ) : null}

          <div className="grid gap-4">
            <div>
              <Label htmlFor="gallery-title">Project title</Label>
              <input
                id="gallery-title"
                value={form.title}
                onChange={(event) => update("title", event.target.value)}
                maxLength={120}
                placeholder="Northwind Commerce"
                className={`h-10 w-full rounded-xl border bg-white px-3 text-[13px] outline-none transition focus:border-zinc-400 ${
                  fieldErrors.title ? "border-red-400" : "border-zinc-200"
                }`}
              />
              <FieldError>{fieldErrors.title}</FieldError>
            </div>

            <div>
              <Label htmlFor="gallery-url">Live website URL</Label>
              <input
                id="gallery-url"
                value={form.liveUrl}
                onChange={(event) => update("liveUrl", event.target.value)}
                maxLength={2048}
                placeholder="https://example.com"
                inputMode="url"
                className={`h-10 w-full rounded-xl border bg-white px-3 text-[13px] outline-none transition focus:border-zinc-400 ${
                  fieldErrors.liveUrl ? "border-red-400" : "border-zinc-200"
                }`}
              />
              <p className="mt-1 text-[11px] text-zinc-500">
                Only http:// and https:// links are accepted. The URL is used for the live preview and new-tab link.
              </p>
              <FieldError>{fieldErrors.liveUrl}</FieldError>
            </div>

            <div>
              <Label>Categories</Label>
              <div className="max-h-[150px] overflow-y-auto rounded-xl border border-zinc-200 p-2">
                {categories.length === 0 ? (
                  <p className="px-1 py-2 text-[12px] text-zinc-500">Loading categories…</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {categories.map((category) => {
                      const active = form.categories.includes(category.name);
                      return (
                        <button
                          key={category.id}
                          type="button"
                          onClick={() => toggleCategory(category.name)}
                          aria-pressed={active}
                          className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                            active
                              ? "border-zinc-900 bg-zinc-900 text-white"
                              : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"
                          }`}
                        >
                          {category.name}
                          {category.isActive === false ? " (inactive)" : ""}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
              <FieldError>{fieldErrors.categories}</FieldError>
            </div>

            <div>
              <Label htmlFor="gallery-provider">Provider ID</Label>
              <div className="flex gap-2">
                <input
                  id="gallery-provider"
                  value={providerQuery}
                  onChange={(event) => {
                    setProviderQuery(event.target.value);
                    setSelectedProvider(null);
                    setFieldErrors((current) => ({ ...current, providerId: undefined }));
                  }}
                  onBlur={handleProviderBlur}
                  placeholder="Paste a provider ID or search by name"
                  className={`h-10 flex-1 rounded-xl border bg-white px-3 font-mono text-[12px] outline-none transition focus:border-zinc-400 ${
                    fieldErrors.providerId ? "border-red-400" : "border-zinc-200"
                  }`}
                />
                <button
                  type="button"
                  onClick={() => lookupProvider()}
                  disabled={providerBusy}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-zinc-200 px-3 text-[12px] font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-50"
                >
                  {providerBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Search className="h-3.5 w-3.5" />
                  )}
                  Find
                </button>
              </div>
              <p className="mt-1 text-[11px] text-zinc-500">
                The name and profile image come from the provider account in the database.
              </p>
              <FieldError>{fieldErrors.providerId}</FieldError>

              {selectedProvider ? (
                <div className="mt-2 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-zinc-900 text-[11px] font-bold text-white">
                    {selectedProvider.name?.slice(0, 1).toUpperCase() || "?"}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-[12px] font-semibold text-emerald-900">
                      {selectedProvider.name}
                    </div>
                    <div className="truncate font-mono text-[10px] text-emerald-700">
                      {selectedProvider.id}
                    </div>
                  </div>
                  {selectedProvider.available === false ? (
                    <span className="ml-auto rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-800">
                      Not public
                    </span>
                  ) : null}
                </div>
              ) : null}

              {providerMatches.length > 0 ? (
                <div className="mt-2 overflow-hidden rounded-xl border border-zinc-200">
                  {providerMatches.map((provider) => (
                    <button
                      key={provider.id}
                      type="button"
                      onClick={() => chooseProvider(provider)}
                      className="flex w-full items-center gap-2 border-b border-zinc-100 px-3 py-2 text-left transition last:border-b-0 hover:bg-zinc-50"
                    >
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-zinc-900 text-[10px] font-bold text-white">
                        {provider.name?.slice(0, 1).toUpperCase() || "?"}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[12px] font-medium text-zinc-900">
                          {provider.name}
                        </span>
                        <span className="block truncate font-mono text-[10px] text-zinc-500">
                          {provider.id}
                        </span>
                      </span>
                      {provider.available === false ? (
                        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] text-amber-700">
                          Not public
                        </span>
                      ) : null}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            <div>
              <Label>Thumbnail / preview image</Label>
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-zinc-200 p-3">
                <div className="flex h-20 w-32 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-zinc-200 bg-zinc-100">
                  {thumbnailUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={thumbnailUrl}
                      alt="Project thumbnail preview"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <ImagePlus className="h-5 w-5 text-zinc-400" />
                  )}
                </div>
                <div className="flex flex-col gap-1.5">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleThumbnail}
                    className="hidden"
                    id="gallery-thumbnail-input"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading || busy}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-[12px] font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-50"
                  >
                    {uploading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    {uploading ? "Uploading…" : thumbnailUrl ? "Replace image" : "Upload image"}
                  </button>
                  {thumbnailUrl ? (
                    <button
                      type="button"
                      onClick={() => {
                        setThumbnail(null);
                        setForm((current) => ({ ...current, thumbnailFileId: null }));
                      }}
                      disabled={busy}
                      className="inline-flex h-7 items-center gap-1 text-[11px] font-medium text-red-600 disabled:opacity-50"
                    >
                      <X className="h-3 w-3" /> Remove thumbnail
                    </button>
                  ) : null}
                  <p className="text-[10px] text-zinc-500">PNG, JPG, WebP, or GIF. Max 8 MB.</p>
                </div>
              </div>
            </div>

            <div>
              <Label htmlFor="gallery-description">Short description</Label>
              <textarea
                id="gallery-description"
                value={form.description}
                onChange={(event) => update("description", event.target.value)}
                rows={3}
                maxLength={500}
                placeholder="A short summary shown under the project title."
                className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-[13px] outline-none transition focus:border-zinc-400"
              />
              <div className="mt-1 flex justify-between text-[10px] text-zinc-500">
                <span>Optional</span>
                <span>{form.description.length}/500</span>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <Label htmlFor="gallery-status">Publication status</Label>
                <select
                  id="gallery-status"
                  value={form.status}
                  onChange={(event) => update("status", event.target.value)}
                  className="h-10 w-full rounded-xl border border-zinc-200 bg-white px-3 text-[13px] outline-none focus:border-zinc-400"
                >
                  <option value="unpublished">Unpublished</option>
                  <option value="published">Published</option>
                </select>
              </div>
              <div>
                <Label htmlFor="gallery-order">Display order</Label>
                <input
                  id="gallery-order"
                  type="number"
                  min={0}
                  max={10000}
                  value={form.displayOrder}
                  onChange={(event) => update("displayOrder", event.target.value)}
                  className="h-10 w-full rounded-xl border border-zinc-200 bg-white px-3 text-[13px] outline-none focus:border-zinc-400"
                />
              </div>
              <div className="flex items-end pb-2.5">
                <label className="flex cursor-pointer items-center gap-2 text-[12px] font-medium text-zinc-700">
                  <input
                    type="checkbox"
                    checked={form.featured}
                    onChange={(event) => update("featured", event.target.checked)}
                    className="h-4 w-4 rounded border-zinc-300"
                  />
                  Featured project
                </label>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-zinc-200 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="h-9 rounded-xl border border-zinc-200 px-4 text-[13px] disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={busy || uploading}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-zinc-900 px-4 text-[13px] font-medium text-white transition hover:bg-zinc-800 disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            {busy ? "Saving…" : isEdit ? "Save changes" : "Create project"}
          </button>
        </div>
      </div>
    </div>
  );
}
