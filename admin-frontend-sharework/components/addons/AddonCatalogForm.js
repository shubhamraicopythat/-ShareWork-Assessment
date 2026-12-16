"use client";

export const PRICE_UNITS = [
  "one-time",
  "month",
  "request",
  "post",
  "carousel",
  "reel",
  "pack",
  "test",
  "deployment",
  "incident",
  "employee",
  "candidate",
  "session",
];

export default function AddonCatalogForm({
  categories,
  value,
  setValue,
  onSave,
  onCancel,
  busy,
  editing,
}) {
  return (
    <div className="bg-white border border-zinc-200 rounded-[16px] p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="text-[13px] font-semibold">
          {editing ? "Edit catalog add-on" : "New catalog add-on"}
        </div>
        {editing ? (
          <button
            type="button"
            onClick={onCancel}
            className="text-[12px] text-zinc-500 hover:text-zinc-900"
          >
            Cancel edit
          </button>
        ) : null}
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        <label className="text-[11px] font-medium text-zinc-600">
          Category
          <select
            value={value.category}
            onChange={(e) => setValue({ ...value, category: e.target.value })}
            className="mt-1 h-9 w-full px-2 bg-zinc-50 border border-zinc-200 rounded-xl text-[13px] focus:outline-none"
          >
            <option value="">Pick a category</option>
            {categories.map((item) => (
              <option key={item.id} value={item.name}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-[11px] font-medium text-zinc-600">
          Name
          <input
            value={value.name}
            onChange={(e) => setValue({ ...value, name: e.target.value })}
            placeholder="Extra landing page"
            className="mt-1 h-9 w-full px-3 bg-zinc-50 border border-zinc-200 rounded-xl text-[13px] focus:outline-none"
          />
        </label>
        <label className="text-[11px] font-medium text-zinc-600">
          Description
          <input
            value={value.description}
            onChange={(e) => setValue({ ...value, description: e.target.value })}
            placeholder="One additional landing page"
            className="mt-1 h-9 w-full px-3 bg-zinc-50 border border-zinc-200 rounded-xl text-[13px] focus:outline-none"
          />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="text-[11px] font-medium text-zinc-600">
            Price ₹
            <input
              value={value.price}
              onChange={(e) => setValue({ ...value, price: e.target.value })}
              inputMode="numeric"
              placeholder="2499"
              className="mt-1 h-9 w-full px-3 bg-zinc-50 border border-zinc-200 rounded-xl text-[13px] focus:outline-none"
            />
          </label>
          <label className="text-[11px] font-medium text-zinc-600">
            Billed
            <select
              value={value.priceUnit}
              onChange={(e) => setValue({ ...value, priceUnit: e.target.value })}
              className="mt-1 h-9 w-full px-2 bg-zinc-50 border border-zinc-200 rounded-xl text-[13px] focus:outline-none"
            >
              {PRICE_UNITS.map((unit) => (
                <option key={unit} value={unit}>
                  {unit}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>
      <button
        type="button"
        disabled={busy}
        onClick={onSave}
        className="h-9 px-4 rounded-xl bg-zinc-900 text-white text-[13px] disabled:opacity-50"
      >
        {busy ? "Saving…" : editing ? "Save changes" : "Add add-on"}
      </button>
    </div>
  );
}
