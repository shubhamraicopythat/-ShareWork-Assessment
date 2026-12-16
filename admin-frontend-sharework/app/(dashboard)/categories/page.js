"use client";

import { useEffect, useState } from "react";
import CategoryList from "@/components/categories/CategoryList";
import CategoryForm from "@/components/categories/CategoryForm";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { api } from "@/lib/api";
import { categoryIconSrc } from "@/lib/category-icons";

const ICONS = {
  "UI/UX Design": { icon: "🎨", color: "bg-violet-500" },
  "Website Development": { icon: "💻", color: "bg-blue-500" },
  "Mobile App Development": { icon: "📱", color: "bg-emerald-500" },
  "Cloud Services": { icon: "☁️", color: "bg-sky-500" },
  "Cyber & Tech Security": { icon: "🛡️", color: "bg-slate-700" },
  "AI Chatbots": { icon: "💬", color: "bg-orange-500" },
  "Custom AI Products": { icon: "🤖", color: "bg-orange-600" },
  "Smart AI Integrations": { icon: "🔶", color: "bg-amber-600" },
  "Instant Tech Support": { icon: "🎧", color: "bg-cyan-600" },
  "Data Analytics & Research": { icon: "📊", color: "bg-sky-600" },
  "SEO & Analytics": { icon: "📈", color: "bg-teal-500" },
  "Social Media Account Management": { icon: "📣", color: "bg-red-500" },
  "Instagram & Facebook Marketing": { icon: "📸", color: "bg-red-500" },
  "LinkedIn Marketing": { icon: "💼", color: "bg-sky-600" },
  "Influencers Marketing": { icon: "⭐", color: "bg-amber-500" },
  "Google & Meta Ads Management": { icon: "🎯", color: "bg-blue-600" },
  "Video Editing": { icon: "🎬", color: "bg-fuchsia-600" },
  "Graphic Design": { icon: "🖌️", color: "bg-fuchsia-500" },
  "Emerging Technologies": { icon: "🧬", color: "bg-purple-600" },
  "QA Services": { icon: "🧪", color: "bg-teal-600" },
  "Managed Tech Operations": { icon: "🛠️", color: "bg-indigo-500" },
  "CTO & Tech Co-founder": { icon: "🚀", color: "bg-red-500" },
  "Hire Tech Talent": { icon: "🧑‍💻", color: "bg-cyan-600" },
  "Hourly Tech Talent": { icon: "⏱️", color: "bg-cyan-700" },
};

function decorate(item) {
  return {
    ...item,
    ...(ICONS[item.name] || { icon: "✨", color: "bg-zinc-900" }),
    iconSrc: categoryIconSrc(item.name),
  };
}

export default function CategoriesPage() {
  const [categories, setCategories] = useState([]);
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(null);

  const load = async () => {
    const res = await api("/api/admin/categories");
    setCategories((res.categories ?? []).map(decorate));
  };

  useEffect(() => {
    let active = true;
    api("/api/admin/categories")
      .then((res) => {
        if (!active) return;
        setCategories((res.categories ?? []).map(decorate));
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Could not load categories.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const add = async () => {
    if (!value.trim() || busy) return;
    setBusy(true);
    try {
      await api("/api/admin/categories", {
        method: "POST",
        body: JSON.stringify({ name: value.trim() }),
      });
      setValue("");
      setSuccess("Category created.");
      setError("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create category.");
      setSuccess("");
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (category) => {
    if (busy) return;
    setBusy(true);
    try {
      await api(`/api/admin/categories/${category.id}`, {
        method: "PUT",
        body: JSON.stringify({ isActive: !category.isActive }),
      });
      setSuccess(category.isActive ? "Category deactivated." : "Category activated.");
      setError("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update category.");
      setSuccess("");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!confirm || busy) return;
    setBusy(true);
    try {
      await api(`/api/admin/categories/${confirm.id}`, { method: "DELETE" });
      setSuccess("Category deleted.");
      setError("");
      setConfirm(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete category.");
      setSuccess("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-[1000px] space-y-4">
      <div className="bg-white border border-zinc-200 rounded-[16px] p-4 text-[13px] text-zinc-600">
        Categories are stored in the database. System names (`UI/UX`, `Web`, `App`, `Figma`, `IT`) can be deactivated but not deleted. Gig create rejects inactive categories.
      </div>
      <CategoryForm value={value} setValue={setValue} onAdd={add} busy={busy} />
      {error ? <p className="text-[13px] text-red-600">{error}</p> : null}
      {success ? <p className="text-[13px] text-emerald-700">{success}</p> : null}
      {loading ? <p className="text-[13px] text-zinc-500">Loading categories…</p> : null}
      <CategoryList categories={categories} onToggle={toggle} onDelete={setConfirm} busy={busy} />
      <ConfirmDialog
        open={Boolean(confirm)}
        title="Delete category?"
        body={`Delete ${confirm?.name}. This fails if gigs or provider profiles still use it.`}
        confirmLabel="Delete"
        danger
        busy={busy}
        onCancel={() => setConfirm(null)}
        onConfirm={remove}
      />
    </div>
  );
}
