import type { Metadata } from "next";
import Link from "next/link";
import { Check, Mail, ShieldCheck } from "lucide-react";
import {
  MarketingPage,
  PageHero,
  Section,
  SectionHeading,
} from "@/components/marketing/MarketingPage";

export const metadata: Metadata = {
  title: "Grievance Redressal | ShareWork",
  description:
    "How to raise a complaint with ShareWork: 48-hour acknowledgement, resolution timelines, the evidence we review and how to reach the grievance officer.",
  alternates: { canonical: "/grievance" },
};

const COMMITMENTS = [
  "We acknowledge every complaint within 48 hours.",
  "We aim to resolve every complaint within one month.",
  "We review the on-platform chat, scope and delivery before deciding.",
  "We tell you the outcome and the reason for it.",
] as const;

export default function GrievancePage() {
  return (
    <MarketingPage>
      <PageHero
        eyebrow="Grievance redressal"
        title="A clear way to raise a complaint."
        description="If something has gone wrong with an account, payment or project, tell us. We acknowledge every complaint within 48 hours and aim to resolve it within one month."
      />

      <Section>
        <div className="grid gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:gap-14">
          <div>
            <SectionHeading
              eyebrow="Our commitment"
              title="Every complaint gets a review and a response."
              description="Escrow and chat records let us look at what was agreed and what was delivered. We use that evidence to reach a fair outcome."
            />

            <ul className="mt-6 space-y-2.5">
              {COMMITMENTS.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-3 rounded-xl border border-[#E4E5E7] bg-white p-4"
                >
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#E11D25] text-white">
                    <Check className="h-3.5 w-3.5" strokeWidth={3} />
                  </span>
                  <p className="text-[13px] leading-relaxed text-[#404145]">
                    {item}
                  </p>
                </li>
              ))}
            </ul>

            <div className="mt-6 rounded-xl border border-[#E4E5E7] bg-[#FAFAFA] p-4">
              <h2 className="text-[15px] font-bold text-[#111111]">
                What to include
              </h2>
              <ul className="mt-2 space-y-1.5 text-[13px] leading-relaxed text-[#62646A]">
                <li>• The email address on your ShareWork account.</li>
                <li>• The project or order ID, if you have one.</li>
                <li>• What happened and the outcome you are asking for.</li>
                <li>• Any relevant dates or on-platform messages.</li>
              </ul>
            </div>
          </div>

          <aside className="h-fit rounded-xl bg-[#0B0C0B] p-5 text-white sm:p-6">
            <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-[#F7B9BC]">
              <ShieldCheck className="h-4 w-4" />
              Grievance Officer
            </p>
            <h2 className="mt-3 text-[24px] font-extrabold leading-[1.12] tracking-[-0.03em] text-white">
              Contact the ShareWork grievance team.
            </h2>

            <dl className="mt-5 space-y-4 text-[13px] leading-relaxed">
              <div>
                <dt className="text-white/45">Name</dt>
                <dd className="mt-0.5 font-semibold text-white">
                  Raul P
                </dd>
              </div>
              <div>
                <dt className="text-white/45">Designation</dt>
                <dd className="mt-0.5 font-semibold text-white">
                  CRM
                </dd>
              </div>
              <div>
                <dt className="text-white/45">Email</dt>
                <dd className="mt-0.5">
                  <a
                    href="mailto:admin@twwios.com?subject=Grievance"
                    className="font-semibold text-[#F7B9BC] underline underline-offset-2"
                  >
                    admin@twwios.com
                  </a>
                </dd>
              </div>
            </dl>

            <a
              href="mailto:admin@twwios.com?subject=Grievance"
              className="mt-6 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-[#E11D25] px-5 text-[13px] font-bold text-white transition hover:bg-[#C41820]"
            >
              <Mail className="h-4 w-4" />
              Email a grievance
            </a>

            <p className="mt-4 text-[11px] leading-relaxed text-white/45">
              You can also read the{" "}
              <Link
                href="/privacy"
                className="underline underline-offset-2 hover:text-white"
              >
                Privacy Policy
              </Link>{" "}
              and{" "}
              <Link
                href="/terms"
                className="underline underline-offset-2 hover:text-white"
              >
                Terms and Conditions
              </Link>
              .
            </p>
          </aside>
        </div>
      </Section>
    </MarketingPage>
  );
}
