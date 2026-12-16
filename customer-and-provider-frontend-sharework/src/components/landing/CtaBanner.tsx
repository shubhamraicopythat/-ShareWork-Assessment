"use client";

import { ShieldCheck } from "lucide-react";
import { useSpaNav } from "@/components/app/SpaNav";
import { useLocale } from "@/lib/i18n/LocaleContext";

export default function CtaBanner() {
  const spa = useSpaNav();
  const { t } = useLocale();

  return (
    <section className="relative overflow-hidden bg-[#E11D25]">
      <div className="pointer-events-none absolute inset-0 hidden bg-[linear-gradient(100deg,#F87171_0%,#E11D25_45%,#991B1B_100%)] md:block" />
      <div className="relative mx-auto flex max-w-[1400px] flex-col items-start justify-between gap-6 px-4 py-10 md:flex-row md:items-center md:px-8 md:py-[48px]">
        <div className="flex-1">
          <h2 className="text-[28px] font-extrabold leading-[1.05] tracking-[-0.02em] text-white md:text-[34px]">
            {t("landing.ctaTitle")}
          </h2>
          <p className="mt-2 text-[14px] text-white/90 md:text-[15px]">
            {t("landing.ctaSubtitle")}
          </p>
        </div>
        <div className="flex items-center gap-4">
          <div className="hidden items-center gap-3 text-[16px] text-white/90 md:flex">
            <ShieldCheck className="h-5 w-5" />
            {t("money.price")} • {t("money.escrow")}
          </div>
          <button
            type="button"
            onClick={() => spa.goAuth("signup", "customer")}
            className="h-[48px] rounded-full bg-white px-8 text-[16px] font-bold text-[#E11D25] transition duration-300 hover:shadow-lg hover:bg-[#111111ed] hover:text-white active:scale-[0.98] md:text-[#222325]"
          >
            {t("landing.ctaButton")}
          </button>
        </div>
      </div>
    </section>
  );
}
