import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[70vh] w-full max-w-[720px] flex-col items-center justify-center px-6 py-20 text-center">
      <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#E11D25]">
        404
      </p>
      <h1 className="mt-3 text-[34px] font-extrabold leading-[1.1] tracking-[-0.03em] text-[#111111] sm:text-[42px]">
        This page could not be found.
      </h1>
      <p className="mt-3 max-w-[520px] text-[14px] leading-relaxed text-[#62646A]">
        The link may be broken or the page may have moved. Start from the
        services list, read the FAQs, or go back to the home page.
      </p>

      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/services"
          className="inline-flex min-h-11 items-center justify-center rounded-full bg-[#222325] px-6 text-[13px] font-bold text-white transition hover:bg-[#111111]"
        >
          Browse services
        </Link>
        <Link
          href="/faq"
          className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#D8DADE] bg-white px-6 text-[13px] font-bold text-[#222325] transition hover:border-[#222325]"
        >
          Read the FAQs
        </Link>
        <Link
          href="/"
          className="inline-flex min-h-11 items-center justify-center rounded-full border border-transparent px-4 text-[13px] font-semibold text-[#62646A] transition hover:text-[#111111]"
        >
          Back to ShareWork
        </Link>
      </div>

      <p className="mt-8 text-[12px] text-[#7A7D82]">
        Need help? Email{" "}
        <a
          href="mailto:support@thesharework.com"
          className="font-semibold text-[#E11D25] underline underline-offset-2"
        >
          support@thesharework.com
        </a>
        .
      </p>
    </main>
  );
}
