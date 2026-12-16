"use client";

import { Star } from "lucide-react";

type Testimonial = {
  quote: string;
  name: string;
  role: string;
  image: string;
};

/** One card per photo supplied in public/testimonials. */
const TESTIMONIALS: Testimonial[] = [
  {
    quote:
      "Our SaaS dashboard went from Figma to production in nine days. The fixed price was agreed in chat before a rupee moved, and escrow released only after I approved the build.",
    name: "Rahul Verma",
    role: "SaaS founder",
    image: "/testimonials/WhatsApp%20Image%202026-11-2%20at%2000.48.25.jpeg",
  },
  {
    quote:
      "I finally see which channel brings enquiries instead of just clicks. The dashboard built for us reconciles ad spend, calls and closed deals in one view.",
    name: "Ankit Sharma",
    role: "Business consultant",
    image: "/testimonials/WhatsApp%20Image%202026-11-21%20a%2000.48.24.jpeg",
  },
  {
    quote:
      "We had eighteen release checks in a spreadsheet. The QA expert turned them into a repeatable test pass, and our last two releases shipped with zero rollbacks.",
    name: "Karan Malhotra",
    role: "Operations manager",
    image: "/testimonials/WhatsApp%20Image%202026-11-21%20a00.48.24.jpeg",
  },
  {
    quote:
      "Deployments, uptime alerts and backups are now someone else's problem. Monthly reports tell me exactly what changed on our systems and what it cost.",
    name: "Suresh Iyer",
    role: "Manufacturing director",
    image: "/testimonials/WhatsApp%20Image%202026-11-21%20at%200.48.25.jpeg",
  },
  {
    quote:
      "My flower shop had no website at all. Now customers order online, and the WhatsApp button alone brings in a few orders every week. Fixed price, no surprises.",
    name: "Mohit Gupta",
    role: "Florist",
    image: "/testimonials/WhatsApp%20Image%202026-11-21%20at%2000.4.21.jpeg",
  },
  {
    quote:
      "Our export catalogue was rebuilt and connected to our order system. The expert explained every step without jargon, and the scope never crept beyond what we agreed.",
    name: "Vivek Agarwal",
    role: "Textile exporter",
    image: "/testimonials/WhatsApp%20Image%202026-11-21%20at%2000.48.2.jpeg",
  },
  {
    quote:
      "Patients book appointments from the website now instead of calling the clinic. The whole build was done in under a week and paid through escrow.",
    name: "Dr Ritu Kapoor",
    role: "Clinic owner",
    image: "/testimonials/WhatsApp%20Image%202026-11-21%20at%2000.48.21.jpeg",
  },
  {
    quote:
      "Our Instagram and Facebook pages finally run on one content calendar, with reels edited for us every month. Clear scope, clear price, and the chat stayed on the platform.",
    name: "Sneha Rao",
    role: "D2C co-founder",
    image: "/testimonials/WhatsApp%20Image%202026-11-21%20at%2000.48.22.jpeg",
  },
  {
    quote:
      "A logo, packaging and a small online store for my tailoring studio, all quoted separately and delivered together. I knew the total before work started.",
    name: "Imran Qureshi",
    role: "Boutique owner",
    image: "/testimonials/WhatsApp%20Image%202026-11-21%20at%2000.48.23.jpeg",
  },
  {
    quote:
      "The content plan and growth reports made our label look far bigger than we are. Revisions were quick and nobody asked to move the conversation off the platform.",
    name: "Priya Nair",
    role: "Fashion label founder",
    image: "/testimonials/WhatsApp%20Image%202026-11-21%20at%2000.48.24.jpeg",
  },
  {
    quote:
      "We hired two developers through the talent listings. Resumes, expected salaries and notice periods were on the profiles, so shortlisting took a day instead of a month.",
    name: "Meera Joshi",
    role: "HR lead",
    image: "/testimonials/WhatsApp%20Image%202026-11-21%20at%2000.48.25.jpeg",
  },
  {
    quote:
      "The AI support bot answered the questions our team kept repeating. It was trained on our own documents and handed over with a short guide for the team.",
    name: "Aditya Menon",
    role: "Startup co-founder",
    image: "/testimonials/WhatsApp%20Image%202026-11-21%20at%2000.48.3.jpeg",
  },
  {
    quote:
      "Our service pages finally rank for the terms that matter, and the monthly report explains what changed. No promises of a number-one ranking, just steady progress.",
    name: "Tanvi Shah",
    role: "Content lead",
    image: "/testimonials/WhatsApp%20Image%202026-11-21%20at00.48.23.jpeg",
  },
  {
    quote:
      "Booking a developer by the hour was the easiest part of our launch week. The rate was agreed up front and we only paid for the hours we approved.",
    name: "Ishita Bose",
    role: "Project manager",
    image: "/testimonials/WhatsApp%20Image2026-11-21%20at%2000.48.24.jpeg",
  },
];

function Stars() {
  return (
    <div className="flex items-center gap-0.5" aria-label="Rated 5 out of 5">
      {Array.from({ length: 5 }).map((_, index) => (
        <Star
          key={index}
          aria-hidden="true"
          className="h-3 w-3 fill-[#F5B301] text-[#F5B301]"
        />
      ))}
    </div>
  );
}

function TestimonialCard({ item }: { item: Testimonial }) {
  return (
    <figure className="flex w-[212px] shrink-0 flex-col rounded-xl border border-[#E4E5E7] bg-white p-3 sm:w-[240px] sm:p-3.5">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={item.image}
        alt={item.name}
        loading="lazy"
        className="h-[150px] w-full rounded-lg object-cover object-top sm:h-[165px]"
      />

      <div className="mt-2.5">
        <Stars />
      </div>

      <blockquote className="mt-1.5 line-clamp-5 text-[12px] leading-relaxed text-[#404145]">
        “{item.quote}”
      </blockquote>

      <figcaption className="mt-2.5">
        <p className="text-[12px] font-bold text-[#111111]">{item.name}</p>
        <p className="mt-0.5 text-[10.5px] text-[#62646A]">{item.role}</p>
      </figcaption>
    </figure>
  );
}

/** Serif italic accent used in the reference headline. */
function Accent({ children }: { children: string }) {
  return (
    <span className="font-serif italic font-normal tracking-[-0.01em]">
      {children}
    </span>
  );
}

/**
 * Auto-scrolling testimonials. The list is rendered twice so the marquee can
 * loop seamlessly; it pauses on hover and stops for reduced-motion users.
 */
export default function Testimonials() {
  return (
    <div className="relative mt-10 sm:mt-16">
      <div className="flex flex-col items-center text-center">
        <h2 className="text-[26px] font-semibold leading-[1.12] tracking-[-0.04em] text-[#111111] sm:text-[32px] md:text-[40px]">
          The <Accent>proof</Accent> is in the <Accent>voice</Accent>
        </h2>

        <p className="mt-3 max-w-[520px] text-[13px] leading-relaxed text-[#62646A] sm:text-[14px]">
          Real clients, real deliveries — what working with ShareWork experts
          sounds like.
        </p>
      </div>

      <div className="testimonial-marquee mt-7 sm:mt-9">
        <div className="testimonial-marquee-track">
          {[0, 1].map((copy) => (
            <div
              key={copy}
              aria-hidden={copy === 1}
              className="flex shrink-0 gap-3 sm:gap-4"
            >
              {TESTIMONIALS.map((item) => (
                <TestimonialCard key={`${copy}-${item.name}`} item={item} />
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* Oversized faded wordmark, like the reference's background type. */}
      <p
        aria-hidden="true"
        className="pointer-events-none mt-8 pb-6 select-none overflow-hidden whitespace-nowrap text-center text-[10vw] font-extrabold leading-[0.8] tracking-[-0.06em] text-[#F7B9BC]/40"
      >
        Let&apos;s Make It Easy
      </p>
    </div>
  );
}
