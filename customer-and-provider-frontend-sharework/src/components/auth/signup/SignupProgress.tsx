"use client";

/** Segmented step indicator shared by the customer and provider flows. */
export default function SignupProgress({
  labels,
  current,
}: {
  labels: string[];
  current: number;
}) {
  return (
    <div className="mb-8">
      <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#929292]">
        Step {current + 1} of {labels.length}
      </p>
      <ol className="flex items-start gap-1.5" aria-label="Signup progress">
        {labels.map((label, index) => {
          const done = index < current;
          const active = index === current;
          return (
            <li
              key={label}
              className="min-w-0 flex-1"
              aria-current={active ? "step" : undefined}
            >
              <span
                className={`block h-1.5 rounded-full transition-colors ${
                  done ? "bg-[#222325]" : active ? "bg-[#E11D25]" : "bg-[#E7E7E9]"
                }`}
              />
              <span
                className={`mt-2 hidden truncate text-[11px] leading-tight sm:block ${
                  active
                    ? "font-semibold text-[#222325]"
                    : done
                      ? "text-[#62646A]"
                      : "text-[#929292]"
                }`}
              >
                {label}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="mt-2 text-[12px] font-semibold text-[#222325] sm:hidden">
        {labels[current]}
      </p>
    </div>
  );
}
