"use client";

import { FormEvent, useState, type ReactNode } from "react";
import { Bot, Send, X } from "lucide-react";
import { api } from "@/lib/api";
import { useSessionState } from "@/components/session/use-session";

const SERVICES = [
  ["website", "Website Development"],
  ["mobile_app", "Mobile App Development"],
  ["uiux", "UI/UX Design"],
  ["cloud_services", "Cloud Services"],
  ["cyber_security", "Cyber & Tech Security"],
  ["ai_chatbots", "AI Chatbots"],
  ["custom_ai_products", "Custom AI Products"],
  ["smart_ai_integrations", "Smart AI Integrations"],
  ["instant_support", "Instant Tech Support"],
  ["managed_ops", "Managed Tech Operations"],
  ["hourly_tech_talent", "Hourly Tech Talent"],
  ["cto", "CTO & Tech Co-founder"],
  ["seo", "SEO & Analytics"],
  ["social_accounts", "Social Media Account Management"],
  ["instagram_marketing", "Instagram & Facebook Marketing"],
  ["google_meta_ads", "Google & Meta Ads"],
  ["linkedin_marketing", "LinkedIn Marketing"],
  ["video_editing", "Video Editing"],
  ["graphic_design", "Graphic Design"],
  ["qa_services", "QA Services"],
  ["data_analytics", "Data Analytics & Research"],
  ["emerging_tech", "Emerging Technologies"],
  ["influencers_marketing", "Influencers Marketing"],
] as const;

type Service = (typeof SERVICES)[number][0];
type Role = "customer" | "provider";
type Match = {id:string;name:string;title?:string;location?:string;startingPrice?:number};
type MentorResponse = { providers?: Match[]; reply: string; mode: "ai" | "template" | "safety" };

function renderMentorMessage(text: string): ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);

  return parts.map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={`${index}-${part}`}>{part.slice(2, -2)}</strong>;
    }

    return <span key={`${index}-${part}`}>{part}</span>;
  });
}

export default function MentorWidget() {
  const session = useSessionState();
  const [open, setOpen] = useState(false);
  const [service, setService] = useState<Service>("website");
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState<string[]>([
    "Hi, I’m W, your ShareWork Mentor. Choose a service, ask a question or find an expert.",
  ]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [loading, setLoading] = useState(false);
  const role: Role = session?.user.role === "provider" ? "provider" : "customer";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = message.trim();
    if (!text || loading) return;
    setMessage("");
    setMatches([]);
    const history = messages
      .filter((item) => item.startsWith("You:") || !item.startsWith("Hi,"))
      .slice(-6)
      .map((item) => ({
        role: item.startsWith("You:") ? ("user" as const) : ("assistant" as const),
        content: item.startsWith("You:") ? item.slice(5).trim() : item,
      }));
    setMessages((current) => [...current, `You: ${text}`]);
    setLoading(true);
    try {
      const result = await api<MentorResponse>("/api/mentor/chat", {
        method: "POST",
        body: JSON.stringify({ service, role, message: text, history }),
      });
      setMessages((current) => [...current, result.reply]);
      setMatches(result.providers ?? []);
    } catch {
      setMessages((current) => [
        ...current,
        "Mentor is temporarily unavailable. Please try again or continue through ShareWork support.",
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open ShareWork Mentor"
        className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 z-[60] inline-flex h-14 w-14 items-center justify-center rounded-full bg-[#0F172A] text-white shadow-[0_8px_24px_rgba(15,23,42,0.28)] transition hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 active:scale-95 sm:bottom-6 sm:right-6 sm:h-auto sm:w-auto sm:gap-2 sm:rounded-full sm:px-5 sm:py-3.5 sm:text-sm sm:font-bold"
      >
        <Bot aria-hidden="true" className="h-6 w-6 sm:h-5 sm:w-5" />
        <span className="hidden sm:inline">Ask</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/25 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:justify-end sm:p-6">
          <section
            role="dialog"
            aria-modal="true"
            aria-label="ShareWork Mentor"
            className="flex h-[min(78dvh,560px)] w-full max-w-[400px] flex-col rounded-2xl bg-white shadow-2xl sm:h-[min(560px,calc(100vh-3rem))]"
          >
            <header className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
              <div>
                <h2 className="font-semibold text-zinc-900">ShareWork Mentor</h2>
                <p className="text-xs text-zinc-500">
                  {role === "provider" ? "Provider guidance" : "Customer guidance"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close mentor"
                className="rounded-full p-2 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
              >
                <X aria-hidden="true" className="h-5 w-5" />
              </button>
            </header>

            <div className="border-b border-zinc-200 p-3">
              <label htmlFor="mentor-service" className="mb-1 block text-xs font-medium text-zinc-600">
                Service
              </label>
              <select
                id="mentor-service"
                value={service}
                onChange={(event) => setService(event.target.value as Service)}
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
              >
                {SERVICES.map(([value, label]) => (
                  <option value={value} key={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-4 text-sm leading-6 text-zinc-700">
              {messages.map((item, index) => (
                <p
                  key={`${index}-${item.slice(0, 12)}`}
                  className={item.startsWith("You:") ? "ml-8 rounded-xl bg-blue-50 p-3" : "rounded-xl bg-zinc-100 p-3"}
                >
                  {renderMentorMessage(item)}
                </p>
              ))}
              {matches.map(p => <a key={p.id} href={`/providers/${encodeURIComponent(p.id)}`} className="block rounded-xl border border-blue-200 p-3"><strong>{p.name}</strong><span className="block text-xs">{p.title} {p.location}</span>{typeof p.startingPrice === "number" && p.startingPrice > 0 && <span className="block">From ₹{p.startingPrice.toLocaleString("en-IN")}</span>}<span className="text-blue-700">View profile</span></a>)}
              {loading && <p className="rounded-xl bg-zinc-100 p-3 text-zinc-500">W is thinking…</p>}
            </div>

            <form onSubmit={submit} className="flex gap-2 border-t border-zinc-200 p-3">
              <input
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                placeholder="Ask what to do next..."
                maxLength={2000}
                className="min-w-0 flex-1 rounded-lg border border-zinc-300 px-3 py-2 text-base outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
              />
              <button
                type="submit"
                disabled={loading || !message.trim()}
                aria-label="Send mentor question"
                className="rounded-lg bg-[#0F172A] px-3 text-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Send aria-hidden="true" className="h-5 w-5" />
              </button>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
