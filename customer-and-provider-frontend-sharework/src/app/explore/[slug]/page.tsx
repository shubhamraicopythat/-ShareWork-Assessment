import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  MarketingPage,
  PageHero,
  Section,
} from "@/components/marketing/MarketingPage";
import CategoryTile from "@/components/landing/CategoryTile";
import { categoryIconSrc } from "@/lib/category-icons";
import {
  HOME_CATEGORIES,
  homeCategoryBySlug,
  searchHref,
} from "@/lib/home-categories";

export const dynamicParams = false;

export function generateStaticParams() {
  return HOME_CATEGORIES.map((category) => ({ slug: category.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const category = homeCategoryBySlug(slug);
  if (!category) return {};
  return {
    title: `${category.title} | ShareWork`,
    description: category.description,
    alternates: { canonical: `/explore/${category.slug}` },
  };
}

export default async function ExploreCategoryPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const category = homeCategoryBySlug(slug);
  if (!category) notFound();

  const others = HOME_CATEGORIES.filter((item) => item.slug !== category.slug);

  return (
    <MarketingPage>
      <PageHero
        eyebrow="Explore"
        title={category.title}
        description={category.description}
      />

      <Section>
        <div className="mx-auto grid max-w-[760px] grid-cols-3 gap-x-3 gap-y-5 sm:gap-6">
          {category.subcategories.map((sub) => (
            <CategoryTile
              key={sub.title}
              href={searchHref(sub.title)}
              title={sub.title}
              icon={sub.icon}
              iconSrc={categoryIconSrc(sub.title) ?? undefined}
            />
          ))}
        </div>

        <div className="mt-10 flex flex-wrap items-center gap-2 border-t border-[#E4E5E7] pt-6 text-[13px] text-[#62646A]">
          <span className="font-semibold text-[#222325]">Explore more:</span>
          {others.map((item) => (
            <Link
              key={item.slug}
              href={`/explore/${item.slug}`}
              className="rounded-full border border-[#E4E5E7] bg-white px-4 py-1.5 font-semibold text-[#222325] transition hover:border-[#111111]"
            >
              {item.title}
            </Link>
          ))}
        </div>
      </Section>
    </MarketingPage>
  );
}
