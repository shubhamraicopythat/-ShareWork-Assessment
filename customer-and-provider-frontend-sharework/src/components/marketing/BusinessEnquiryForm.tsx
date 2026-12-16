"use client";

import { useState, type FormEvent } from "react";

const INPUT_CLASS =
  "h-11 w-full rounded-lg border border-[#D8DADE] bg-white px-3 text-[13px] text-[#222325] outline-none transition placeholder:text-[#9B9EA3] focus:border-[#E11D25] focus:ring-2 focus:ring-[#E11D25]/15";

const LABEL_CLASS = "mb-1.5 block text-[12px] font-semibold text-[#404145]";

export default function BusinessEnquiryForm() {
  const [name, setName] = useState("");
  const [company, setCompany] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [need, setNeed] = useState("");
  const [budget, setBudget] = useState("");
  const [timeline, setTimeline] = useState("");
  const [sent, setSent] = useState(false);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const subject = `Business enquiry — ${company.trim() || name.trim() || "ShareWork"}`;
    const body = [
      `Name: ${name.trim()}`,
      `Company: ${company.trim() || "Not provided"}`,
      `Work email: ${email.trim()}`,
      `Phone: ${phone.trim() || "Not provided"}`,
      `What they need: ${need.trim()}`,
      `Budget range: ${budget || "Not provided"}`,
      `Timeline: ${timeline || "Not provided"}`,
    ].join("\n");

    window.location.href = `mailto:support@thesharework.com?subject=${encodeURIComponent(
      subject,
    )}&body=${encodeURIComponent(body)}`;
    setSent(true);
  };

  return (
    <form onSubmit={submit} className="rounded-2xl border border-[#E4E5E7] bg-white p-5 sm:p-7">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="business-name" className={LABEL_CLASS}>
            Your name
          </label>
          <input
            id="business-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            autoComplete="name"
            className={INPUT_CLASS}
            placeholder="Full name"
          />
        </div>

        <div>
          <label htmlFor="business-company" className={LABEL_CLASS}>
            Company
          </label>
          <input
            id="business-company"
            value={company}
            onChange={(event) => setCompany(event.target.value)}
            autoComplete="organization"
            className={INPUT_CLASS}
            placeholder="Company name"
          />
        </div>

        <div>
          <label htmlFor="business-email" className={LABEL_CLASS}>
            Work email
          </label>
          <input
            id="business-email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
            autoComplete="email"
            className={INPUT_CLASS}
            placeholder="you@company.com"
          />
        </div>

        <div>
          <label htmlFor="business-phone" className={LABEL_CLASS}>
            Phone
          </label>
          <input
            id="business-phone"
            type="tel"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            autoComplete="tel"
            className={INPUT_CLASS}
            placeholder="+91"
          />
        </div>

        <div>
          <label htmlFor="business-budget" className={LABEL_CLASS}>
            Budget range
          </label>
          <select
            id="business-budget"
            value={budget}
            onChange={(event) => setBudget(event.target.value)}
            className={INPUT_CLASS}
          >
            <option value="">Select a range</option>
            <option>Under ₹25,000</option>
            <option>₹25,000 – ₹1,00,000</option>
            <option>₹1,00,000 – ₹5,00,000</option>
            <option>₹5,00,000+</option>
            <option>Not sure yet</option>
          </select>
        </div>

        <div>
          <label htmlFor="business-timeline" className={LABEL_CLASS}>
            Timeline
          </label>
          <select
            id="business-timeline"
            value={timeline}
            onChange={(event) => setTimeline(event.target.value)}
            className={INPUT_CLASS}
          >
            <option value="">Select a timeline</option>
            <option>As soon as possible</option>
            <option>2 – 4 weeks</option>
            <option>1 – 3 months</option>
            <option>Flexible</option>
          </select>
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="business-need" className={LABEL_CLASS}>
            What do you need?
          </label>
          <textarea
            id="business-need"
            value={need}
            onChange={(event) => setNeed(event.target.value)}
            required
            rows={5}
            className="w-full rounded-lg border border-[#D8DADE] bg-white px-3 py-2.5 text-[13px] leading-relaxed text-[#222325] outline-none transition placeholder:text-[#9B9EA3] focus:border-[#E11D25] focus:ring-2 focus:ring-[#E11D25]/15"
            placeholder="Tell us about the product, team or problem you need help with."
          />
        </div>
      </div>

      <div className="mt-5 flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[11px] leading-relaxed text-[#7A7D82]">
          We reply within one business day.
        </p>
        <button
          type="submit"
          className="inline-flex min-h-11 w-full items-center justify-center rounded-full bg-[#222325] px-6 text-[13px] font-bold text-white transition hover:bg-[#111111] sm:w-auto"
        >
          Send enquiry
        </button>
      </div>

      {sent ? (
        <p
          role="status"
          className="mt-3 rounded-lg bg-[#F0FDF4] px-3 py-2 text-[12px] leading-relaxed text-[#166534]"
        >
          Your email app should open with the enquiry filled in. If it does not,
          email support@thesharework.com directly.
        </p>
      ) : null}
    </form>
  );
}
