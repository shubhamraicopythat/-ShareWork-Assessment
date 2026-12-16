import { formatInr } from "@/lib/format";

export default function AddonCatalogList({ addons, onToggle, onEdit, onDelete, busy }) {
  return (
    <div className="space-y-2">
      {addons.map((addon) => (
        <div
          key={addon.id}
          className="bg-white border border-zinc-200 rounded-[16px] p-4 flex flex-wrap items-center gap-3"
        >
          <div className="flex-1 min-w-[220px]">
            <div className="flex items-center gap-2">
              <span className="text-[14px] font-medium">{addon.name}</span>
              <span className="rounded-full border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[10px] text-zinc-600">
                {addon.category}
              </span>
              {addon.isActive ? null : (
                <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] text-amber-800">
                  Retired
                </span>
              )}
            </div>
            <div className="text-[12px] text-zinc-500">
              {formatInr(addon.price)}
              {!addon.priceUnit || addon.priceUnit === "one-time" ? " one-time" : addon.priceUnit === "month" ? "" : `/${addon.priceUnit}`}
              {addon.description ? ` • ${addon.description}` : ""}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => onToggle?.(addon)}
              className="h-8 px-3 rounded-lg border border-zinc-200 text-[11px] disabled:opacity-50"
            >
              {addon.isActive ? "Retire" : "Activate"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => onEdit?.(addon)}
              className="h-8 px-3 rounded-lg border border-zinc-200 text-[11px] disabled:opacity-50"
            >
              Edit
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => onDelete?.(addon)}
              className="h-8 px-3 rounded-lg border border-zinc-200 text-[11px] text-red-600 disabled:opacity-50"
            >
              Delete
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
