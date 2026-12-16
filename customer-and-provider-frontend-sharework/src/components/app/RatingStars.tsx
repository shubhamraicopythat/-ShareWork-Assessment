import { Star } from "lucide-react";

/**
 * Five stars, filled in proportion to the rating, with the review count beside
 * them (\"1 review\", \"2 reviews\", or \"No reviews\").
 */
export function RatingStars({
  rating,
  reviews,
  size = 12,
  className = "",
}: {
  rating?: number | null;
  reviews?: number | null;
  size?: number;
  className?: string;
}) {
  const value = Math.max(0, Math.min(5, Number(rating) || 0));
  const reviewCount =
    reviews === null || reviews === undefined || !Number.isFinite(Number(reviews))
      ? null
      : Math.max(0, Math.floor(Number(reviews)));
  const reviewLabel =
    reviewCount === null
      ? null
      : reviewCount === 0
        ? "No reviews"
        : `${reviewCount} ${reviewCount === 1 ? "review" : "reviews"}`;

  return (
    <div className={`flex items-center gap-1.5 ${className}`}>
      <div
        className="flex items-center gap-0.5"
        role="img"
        aria-label={value > 0 ? `${value.toFixed(1)} out of 5 stars` : "No ratings yet"}
      >
        {[0, 1, 2, 3, 4].map((index) => {
          const fill = Math.max(0, Math.min(1, value - index));
          return (
            <span key={index} className="relative inline-flex shrink-0" style={{ width: size, height: size }}>
              {/* Empty track: pale gold, never black. */}
              <Star
                size={size}
                strokeWidth={1.5}
                className="absolute inset-0 text-[#FDE9A9]"
                fill="currentColor"
              />
              <span
                className="absolute inset-0 overflow-hidden"
                style={{ width: `${Math.round(fill * 100)}%` }}
              >
                {/* Shiny yellow fill with a soft glow. */}
                <Star
                  size={size}
                  strokeWidth={1.5}
                  className="text-[#FFC400] drop-shadow-[0_0_2px_rgba(255,196,0,0.7)]"
                  color="#FFC400"
                  fill="currentColor"
                />
              </span>
            </span>
          );
        })}
      </div>
      {reviewLabel ? <span className="text-[11px] text-[#95979D]">{reviewLabel}</span> : null}
    </div>
  );
}
