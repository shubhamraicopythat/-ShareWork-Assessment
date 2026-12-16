"use client";

import { useEffect, useState } from "react";
import AddonCatalogForm from "@/components/addons/AddonCatalogForm";
import AddonCatalogList from "@/components/addons/AddonCatalogList";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { api } from "@/lib/api";

const EMPTY_FORM = {
  category: "",
  name: "",
  description: "",
  price: "",
  priceUnit: "one-time",
};

export default function AddonCatalogPage() {
  const [categories, setCategories] = useState([]);
  const [addons, setAddons] = useState([]);
  const [filter, setFilter] = useState("");
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(null);

  const loadAddons = async () => {
    const res = await api("/api/admin/addons");
    setAddons(res.addons ?? []);
  };

  useEffect(() => {
    let active = true;
    Promise.all([api("/api/admin/addons"), api("/api/admin/categories")])
      .then(([addonResult, categoryResult]) => {
        if (!active) return;
        setAddons(addonResult.addons ?? []);
        setCategories(categoryResult.categories ?? []);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Could not load the add-on catalog.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const startEdit = (addon) => {
    setEditingId(addon.id);
    setForm({
      category: addon.category,
      name: addon.name,
      description: addon.description ?? "",
      price: String(addon.price),
      priceUnit: addon.priceUnit ?? "one-time",
    });
    setError("");
    setSuccess("");
  };

  const resetForm = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
  };

  const save = async () => {
    if (busy) return;
    const name = form.name.trim();
    const price = Number(form.price);
    if (!form.category) {
      setError("Pick the category this add-on belongs to.");
      return;
    }
    if (name.length < 2) {
      setError("Add-on name must be at least 2 characters.");
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      setError("Enter a valid add-on price.");
      return;
    }

    setBusy(true);
    setError("");
    setSuccess("");
    const body = {
      category: form.category,
      name,
      description: form.description.trim(),
      price,
      priceUnit: form.priceUnit,
    };
    try {
      if (editingId) {
        await api(`/api/admin/addons/${editingId}`, { method: "PUT", body: JSON.stringify(body) });
        setSuccess("Add-on updated. Providers offering it see the new name and price.");
      } else {
        await api("/api/admin/addons", { method: "POST", body: JSON.stringify(body) });
        setSuccess("Add-on added to the catalog.");
      }
      resetForm();
      await loadAddons();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the add-on.");
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (addon) => {
    if (busy) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await api(`/api/admin/addons/${addon.id}`, {
        method: "PUT",
        body: JSON.stringify({ isActive: !addon.isActive }),
      });
      setSuccess(
        addon.isActive
          ? `"${addon.name}" is retired and hidden from providers.`
          : `"${addon.name}" is available to providers again.`,
      );
      await loadAddons();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the add-on.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!confirm || busy) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await api(`/api/admin/addons/${confirm.id}`, { method: "DELETE" });
      setSuccess(`"${confirm.name}" was removed. Providers can no longer request it.`);
      setConfirm(null);
      if (editingId === confirm.id) resetForm();
      await loadAddons();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete the add-on.");
    } finally {
      setBusy(false);
    }
  };

  const visible = filter ? addons.filter((item) => item.category === filter) : addons;
  const activeCount = visible.filter((item) => item.isActive).length;

  return (
    <div className="max-w-[1000px] space-y-4">
      <div className="bg-white border border-zinc-200 rounded-[16px] p-4 text-[13px] text-zinc-600">
        Add-ons are fixed per category and shared by every provider in that category. Providers see the
        rows for their own category and can only turn them on or off; they cannot rename or reprice them.
        Editing a row here updates the providers already offering it.
      </div>

      <div className="bg-white border border-zinc-200 rounded-[16px] p-4 flex flex-wrap items-center gap-3">
        <label className="text-[11px] font-medium text-zinc-600">
          Filter by category
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="mt-1 h-9 w-[220px] px-2 bg-zinc-50 border border-zinc-200 rounded-xl text-[13px] focus:outline-none"
          >
            <option value="">All categories</option>
            {categories.map((item) => (
              <option key={item.id} value={item.name}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <span className="text-[12px] text-zinc-500">
          {visible.length} add-on{visible.length === 1 ? "" : "s"} · {activeCount} active
        </span>
      </div>

      <AddonCatalogForm
        categories={categories}
        value={form}
        setValue={setForm}
        onSave={save}
        onCancel={resetForm}
        busy={busy}
        editing={Boolean(editingId)}
      />

      {error ? <p className="text-[13px] text-red-600">{error}</p> : null}
      {success ? <p className="text-[13px] text-emerald-700">{success}</p> : null}
      {loading ? <p className="text-[13px] text-zinc-500">Loading add-ons…</p> : null}

      {!loading && visible.length === 0 ? (
        <p className="text-[13px] text-zinc-500">No add-ons in this category yet.</p>
      ) : null}

      <AddonCatalogList
        addons={visible}
        onToggle={toggle}
        onEdit={startEdit}
        onDelete={setConfirm}
        busy={busy}
      />

      <ConfirmDialog
        open={Boolean(confirm)}
        title="Delete add-on?"
        body={`Delete ${confirm?.name ?? "this add-on"}. Providers stop offering it and it disappears from the catalog, but agreements already sent keep their copied price.`}
        confirmLabel="Delete"
        danger
        busy={busy}
        onCancel={() => setConfirm(null)}
        onConfirm={remove}
      />
    </div>
  );
}
