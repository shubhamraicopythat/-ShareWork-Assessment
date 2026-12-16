import Link from "next/link";
import type { LucideIcon } from "lucide-react";

/**
 * Same tile look as the existing home category grid (icon box, bold title,
 * red hover). Used by the three home cards and by the subcategory page.
 */
export default function CategoryTile({
  href,
  title,
  icon: Icon,
  iconSrc,
  caption,
}: {
  href: string;
  title: string;
  icon: LucideIcon;
  iconSrc?: string;
  caption?: string;
}) {
  return (
    <Link
      href={href}
      className="group flex cursor-pointer flex-col items-center rounded-2xl border border-[#E4E5E7] bg-white p-4 transition-all duration-300 hover:-translate-y-1 hover:border-[#C41820]/80 hover:bg-[#FDE9EA] hover:shadow-[0_12px_32px_rgba(0,0,0,0.08)] sm:p-5"
    >
      <span className="flex h-[54px] w-[54px] items-center justify-center overflow-hidden rounded-xl bg-[#F5F5F6] text-[#222325] transition-colors duration-300 group-hover:bg-[#F7B9BC] sm:h-[60px] sm:w-[60px] sm:rounded-2xl">
        {iconSrc ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={iconSrc} alt={`${title} services`} className="h-[44px] w-[44px] object-contain" />
        ) : (
          <Icon className="h-6 w-6" strokeWidth={2} />
        )}
      </span>

      <h4 className="mt-4 text-center text-[13px] font-bold leading-snug tracking-[-0.02em] text-[#222325] sm:text-[15px]">
        {title}
      </h4>

      {caption ? (
        <p className="mt-1 text-center text-[11px] font-medium text-[#62646A] sm:text-[12.5px]">
          {caption}
        </p>
      ) : null}
    </Link>
  );
}
