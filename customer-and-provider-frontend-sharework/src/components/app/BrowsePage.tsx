"use client";

import { useEffect, useState } from "react";
import { MessageSquare } from "@/components/icons/HtmlIcons";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/use-async";
import { useSession } from "@/components/session/use-session";
import { CATEGORY_BASE_PRICES, DISCOVER_CHIPS } from "@/lib/constants";
import { fetchActiveCategories } from "@/lib/categories";
import { categoryIconSrc } from "@/lib/category-icons";
import {
  initials,
  presetAvatar,
  publicProviderName,
  queryString,
  SKILL_ICONS,
  type DiscoveryProvider,
} from "@/lib/express";
import CategorySelect from "@/components/search/CategorySelect";
import HireProviderModal from "@/components/HireProviderModal";
import { hasHourlyRate } from "@/lib/express";
import { RatingStars } from "@/components/app/RatingStars";
import { ErrorNote, Loader } from "@/components/app/ui";
import { useSpaNav } from "@/components/app/SpaNav";
import { publishChatResult, startConversation } from "@/lib/chat";
import { rememberChatTarget } from "@/lib/chat-target";
import { ArrowRight, ChevronLeft, Globe, Lock, Package } from "lucide-react";
import { useLocale } from "@/lib/i18n/LocaleContext";

/** Lower-cased lookup built from the shared price table so categories never drift out of sync. */
const SERVICE_PRICES: Record<string, number> = Object.fromEntries(
  Object.entries(CATEGORY_BASE_PRICES).map(([name, price]) => [name.toLowerCase(), price]),
);

export default function BrowsePage() {
  const spa = useSpaNav();
  const session = useSession();
  const { formatMoney } = useLocale();
  const inr = (n: number) => formatMoney(n);

  /*
   * If a category was already selected from somewhere else,
   * open directly into that category.
   *
   * "All" is intentionally ignored.
   */
  const [selectedCategory, setSelectedCategory] = useState<string | null>(() => {
    const category = spa.discoverCategory?.trim();

    if (!category || category.toLowerCase() === "all") {
      return null;
    }

    return category;
  });

  const [search, setSearch] = useState(
    () => spa.discoverSearch || "",
  );

  const [debouncedSearch, setDebouncedSearch] = useState(
    () => spa.discoverSearch || "",
  );

  const [budgetOn] = useState(false);
  const [ratingOn] = useState(false);
  const [onlineOn] = useState(false);
  const [subChip, setSubChip] = useState("All");

  const [chatError, setChatError] = useState<Error | null>(null);
  const [startingChat, setStartingChat] = useState(false);
  const [hireTarget, setHireTarget] = useState<DiscoveryProvider | null>(null);

  const accent =
    session?.user.role === "provider" ? "#16A34A" : "#2563EB";

  /*
   * Fetch active categories.
   */
  const categoryNames = useAsync(fetchActiveCategories, []);

  /*
   * Get categories from API.
   * If API doesn't return anything, fall back to DISCOVER_CHIPS.
   *
   * "All" is filtered out completely.
   * Duplicate categories are also removed.
   */
  const names = (
    categoryNames.data?.length
      ? categoryNames.data
      : DISCOVER_CHIPS
        .filter((item) => item.category)
        .map((item) => item.category)
  )
    .filter(
      (name): name is string =>
        Boolean(name) && name.trim().toLowerCase() !== "all",
    )
    .map((name) => name.trim());

  const uniqueCategories = Array.from(
    new Map(
      names.map((name) => [name.toLowerCase(), name]),
    ).values(),
  );

  /*
   * Make sure the selected category still exists after
   * categories have loaded.
   */
  const activeCategory =
    selectedCategory &&
      uniqueCategories.some(
        (name) => name.toLowerCase() === selectedCategory.toLowerCase(),
      )
      ? uniqueCategories.find(
        (name) =>
          name.toLowerCase() === selectedCategory.toLowerCase(),
      ) ?? selectedCategory
      : selectedCategory;

  const selectedPrice = activeCategory
    ? SERVICE_PRICES[activeCategory.toLowerCase()]
    : undefined;

  /*
   * Debounce provider search.
   */
  useEffect(() => {
    const handle = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);

    return () => window.clearTimeout(handle);
  }, [search]);

  /*
   * Fetch providers ONLY after a category has been selected.
   *
   * Before that, we return an empty provider list so the initial
   * screen contains only category cards.
   */
  const discover = useAsync<{ providers: DiscoveryProvider[]; total: number }>(
    () => {
      if (!activeCategory) {
        return Promise.resolve({
          providers: [],
          total: 0,
        });
      }

      return api(
        `/api/customers/discover${queryString({
          category: activeCategory,
          subcategory: subChip !== "All" && subChip !== "Whole" ? subChip : undefined,
          search: debouncedSearch || undefined,
          budgetMin: budgetOn ? 999 : undefined,
          budgetMax: budgetOn ? 9999 : undefined,
          rating: ratingOn ? 4.8 : undefined,
          online: onlineOn ? "online" : undefined,
          page: 1,
        })}`,
      );
    },
    [
      activeCategory,
      subChip,
      debouncedSearch,
      budgetOn,
      ratingOn,
      onlineOn,
    ],
  );

  const cards = discover.data?.providers ?? [];

  const showDiscoverLoader =
    Boolean(activeCategory) &&
    discover.loading &&
    (cards.length === 0 ||
      search.trim() !== debouncedSearch);

  /*
   * Select a category.
   */
  const handleCategorySelect = (category: string) => {
    setSelectedCategory(category);
    setSubChip("All");
    setSearch("");
    setDebouncedSearch("");
    setChatError(null);
  };

  /*
   * Go back to the category-card view.
   */
  const handleBackToCategories = () => {
    setSelectedCategory(null);
    setSearch("");
    setDebouncedSearch("");
    setChatError(null);
  };

  const openProfile = (provider: DiscoveryProvider) => {
    spa.setView("freelancer", {
      expertName: provider.id,
    });
  };

  const chat = async (provider: DiscoveryProvider) => {
    if (!session) {
      rememberChatTarget({ providerId: provider.id });
      spa.goAuth("login");
      return;
    }

    setChatError(null);
    setStartingChat(true);

    try {
      const res = await startConversation(provider.id);
      const outcome = publishChatResult(res);
      if (outcome.kind === "messages") {
        spa.setView("messages", {
          inboxName: outcome.conversationId,
        });
      }
    } catch (err) {
      setChatError(
        err instanceof Error
          ? err
          : new Error("Could not start chat."),
      );
    } finally {
      setStartingChat(false);
    }
  };

  return (
    <div className="flex h-full">
      <div className="flex-1 overflow-auto p-5 md:p-6">
        <div className="mx-auto w-full max-w-[1400px]">
          {session?.user.role !== "provider" ? (
            <section className="mb-5 overflow-hidden rounded-[12px] border border-[#E4E5E7] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
              <div className="flex flex-col gap-4 p-5 md:flex-row md:items-center md:justify-between">
                <div className="flex items-start gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] bg-[#EFF6FF] text-[#2563EB]">
                    <Globe className="h-[22px] w-[22px]" />
                  </span>
                  <div>
                    <h1 className="text-[18px] font-bold tracking-[-0.01em] text-[#222325]">
                      Live Projects
                    </h1>
                    <p className="mt-0.5 max-w-xl text-[12.5px] leading-5 text-[#7A7D85]">
                      Explore real websites and digital products built by ShareWork providers,
                      then meet the team behind each one.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => spa.setView("gallery")}
                  className="inline-flex h-10 w-fit shrink-0 items-center gap-2 rounded-[8px] bg-[#222325] px-4 text-[12.5px] font-semibold text-white transition hover:bg-[#0a0a0a] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
                >
                  Browse project gallery
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </section>
          ) : null}

          {!activeCategory ? (
            <section className="">
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {uniqueCategories.map((category) => {
                  const price = SERVICE_PRICES[category.toLowerCase()];
                  const iconSrc = categoryIconSrc(category);

                  return (
                    <button
                      key={category}
                      type="button"
                      onClick={() => handleCategorySelect(category)}
                      className="group flex min-h-[190px] flex-col cursor-pointer rounded-[4px] border border-[#E4E5E7] bg-white p-5 text-left transition hover:border-[#C8C9CB] shadow-md hover:scale-102 hover:shadow-[0_8px_24px_rgba(0,0,0,0.08)]"
                    >
                      <div className="flex-1">
                        {iconSrc ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={iconSrc}
                            alt=""
                            loading="lazy"
                            className="mb-3 h-12 w-12 object-contain"
                          />
                        ) : null}

                        <h2 className="text-[17px] font-semibold text-[#222325]">
                          {category}
                        </h2>

                        <p className="mt-2 max-w-[280px] text-[12px] leading-relaxed text-zinc-500">
                          Find providers offering{" "}
                          {category.toLowerCase()} services.
                        </p>
                      </div>

                      <div className="mt-5 flex items-end justify-between">
                        <div>
                          <span className="text-[11px] text-zinc-500">
                            Starting
                          </span>

                          <div className="mt-0.5 text-[14px] font-semibold text-[#222325]">
                            {price ? inr(price) : "View pricing"}
                          </div>
                        </div>

                        <span className="group-hover:underline leading-2 px-3 py-2 text-[12px] font-semibold text-black">
                          Browse Experts
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {!categoryNames.loading &&
                uniqueCategories.length === 0 ? (
                <p className="mt-6 text-[13px] text-zinc-500">
                  No categories available.
                </p>
              ) : null}
            </section>
          ) : (
            <section className="">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleBackToCategories}
                  className="rounded border border-[#E4E5E7] bg-white px-3 text-[12px] font-medium text-[#62646A] transition hover:bg-[#F5F5F5]"
                >
                  <ChevronLeft size={16}/>
                </button>
                {/* Search */}
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search title, bio, or skills"
                  className="h-11 w-full rounded-[8px] border border-[#E4E5E7] bg-white px-4 text-[13px] outline-none transition focus:border-[#222325]"
                />
              </div>
              {/* Category dropdown + sub-category chips, same setup as /search */}
              <div className="mt-4">
                <CategorySelect
                  options={uniqueCategories}
                  active={activeCategory}
                  activeSubcategory={subChip === "All" ? "" : subChip}
                  onSelect={(category, sub) => {
                    if (category !== activeCategory) {
                      handleCategorySelect(category);
                    }
                    setSubChip(sub || "All");
                  }}
                  compact
                  align="start"
                />
              </div>

              {discover.error ? (
                <ErrorNote
                  error={discover.error}
                  className="mt-6"
                />
              ) : null}

              {chatError ? (
                <ErrorNote
                  error={chatError}
                  className="mt-6"
                />
              ) : null}

              {showDiscoverLoader ? (
                <Loader label="Loading experts…" />
              ) : null}

              {!showDiscoverLoader &&
                !discover.error &&
                cards.length === 0 ? (
                <p className="mt-6 text-[13px] text-zinc-500">
                  No experts match these filters.
                </p>
              ) : null}

              {/* Provider cards */}
              <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {cards.map((h) => (
                  <article
                    key={h.id}
                    className="cursor-pointer overflow-hidden rounded-[4px] border border-[#E4E5E7] bg-white p-4 transition hover:shadow-[0_8px_24px_rgba(0,0,0,0.08)]"
                    onClick={() => openProfile(h)}
                  >
                    <div className="flex gap-3">
                      <div className="relative">
                        <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-full bg-zinc-900 text-[13px] font-bold text-white" style={{ background: presetAvatar(h.avatar) ? "transparent" : undefined }}>
                          {presetAvatar(h.avatar) ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={presetAvatar(h.avatar) as string} alt="" className="h-full w-full object-cover" />
                          ) : h.avatar ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={h.avatar} alt="" className="h-full w-full object-cover" />
                          ) : (
                            initials(publicProviderName(h.name))
                          )}
                        </div>

                        {h.onlineStatus === "online" && (
                          <div className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-white bg-green-500" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1 text-[14px] font-semibold">
                          {publicProviderName(h.name)}

                          {h.categories?.[0] ? (
                            <span className="rounded border border-zinc-200 bg-zinc-100 px-1 py-0.5 text-[10px] font-medium">
                              {h.categories[0]}
                            </span>
                          ) : null}
                          {(h.subCategories ?? []).slice(0, 2).map((sc) => (
                            <span key={sc} className="rounded border border-blue-100 bg-blue-50 px-1 py-0.5 text-[10px] font-medium text-blue-700">
                              {sc}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    <RatingStars rating={h.rating} reviews={h.reviewsCount} className="mt-3" size={14} />

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {(h.skills ?? []).slice(0, 6).map((s) => (
                        <span
                          key={s}
                          className="inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] text-zinc-700"
                        >
                          <span className="text-[12px]">{SKILL_ICONS[s] ?? "•"}</span>
                          {s}
                        </span>
                      ))}
                    </div>

                    <div className="mt-4 flex flex-wrap items-end justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        {hasHourlyRate(h.hourlyPricing) ? (
                          <div>
                            <span className="text-[11px] text-zinc-500">Hourly</span>
                            <div className="text-[14px] font-semibold">
                              {inr(Number(h.hourlyPricing?.rate) || 0)}/hour
                            </div>
                          </div>
                        ) : null}
                        {h.projectPricingEnabled !== false ? (
                          <div>
                            <span className="text-[11px] text-zinc-500">Project pricing</span>
                            <div className="text-[14px] font-semibold">
                              Starting at{" "}
                              {inr(
                                selectedPrice ??
                                  SERVICE_PRICES[(h.categories?.[0] ?? "").toLowerCase()] ??
                                  h.startingPrice ??
                                  0,
                              )}
                            </div>
                          </div>
                        ) : null}
                      </div>

                      <div className="flex shrink-0 gap-2">
                        {hasHourlyRate(h.hourlyPricing) && session?.user.role !== "provider" ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (!session) {
                                rememberChatTarget({ providerId: h.id });
                                spa.goAuth("login");
                                return;
                              }
                              setHireTarget(h);
                            }}
                            className="flex min-h-[36px] items-center gap-1 rounded-[4px] border border-zinc-300 bg-white px-3 py-1.5 text-[12px] font-semibold text-zinc-800"
                          >
                            Hire
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            chat(h);
                          }}
                          disabled={session?.user.role === "provider" || startingChat}
                          className="flex min-h-[36px] items-center gap-1 rounded-[4px] px-3 py-1.5 text-[12px] font-semibold text-white disabled:opacity-50"
                          style={{ background: accent }}
                        >
                          <MessageSquare size={12} />
                          Chat
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
      <div className="hidden w-[320px] shrink-0 flex-col gap-4 border-l border-zinc-200 bg-white p-5 xl:flex">
        <p className="text-[13px] font-semibold">
          How fixed price works
        </p>

        <div className="space-y-3 text-[12px]">
          <div className="rounded-[10px] border border-zinc-200 p-3">
            <p className="flex items-center gap-1 font-medium">
              <Package size={12} /> Packages
            </p>

            <p className="mt-1 text-zinc-600">
              {selectedPrice
                ? `${activeCategory} ${inr(selectedPrice)}`
                : Object.entries(CATEGORY_BASE_PRICES)
                    .map(([name, price]) => `${name} ${inr(price)}`)
                    .join(" / ")}{" "}
              - pick one, no hourly.
            </p>
          </div>

          <div className="rounded-[10px] border border-zinc-200 p-3">
            <p className="flex items-center gap-1 font-medium">
              <Lock size={12} /> Escrow
            </p>

            <p className="mt-1 text-zinc-600">
              Fund after agreement approval. Money locked until you
              approve delivery.
            </p>
          </div>

          <div className="rounded-[10px] border border-amber-200 bg-amber-50 p-3">
            <p className="text-[11px] font-medium text-amber-800">
              ANTI-LEAKAGE
            </p>

            <p className="mt-1 leading-snug text-amber-900">
              Keep chat inside ShareWork. No phone/email sharing until
              escrow funded. Flat fee 10% + GST 18%.
            </p>
          </div>
        </div>
      </div>

      {hireTarget ? (
        <HireProviderModal
          provider={hireTarget}
          onClose={() => setHireTarget(null)}
          onProjectHire={async () => {
            const target = hireTarget;
            setHireTarget(null);
            if (target) await chat(target);
          }}
        />
      ) : null}
    </div>
  );
}