"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Search, Home, Briefcase, MessageCircle, User, Compass } from "lucide-react";
import { api } from "@/lib/api";
import { fetchSearchPage } from "@/lib/search";
import type { DiscoveryProvider } from "@/lib/express";
import { useSpaNav } from "./SpaNav";

export default function AppHome() {
  const spa = useSpaNav();
  const [query, setQuery] = useState("");
  const [categories, setCategories] = useState<{id:string;name:string}[]>([]);
  const [providers, setProviders] = useState<DiscoveryProvider[]>([]);
  const [status, setStatus] = useState("loading");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setStatus("loading");
    Promise.allSettled([api<{categories:{id:string;name:string}[]}>("/api/categories"), fetchSearchPage("")]).then(([c,p]) => {
      if (!active) return;
      if(c.status === "fulfilled") setCategories(c.value.categories ?? []);
      if(p.status === "fulfilled") setProviders(p.value.providers.slice(0,8));
      setStatus(c.status === "fulfilled" && p.status === "fulfilled" ? "ready" : "error");
    });
    return () => { active = false; };
  }, [retry]);
  return <div className="min-h-dvh bg-[#f6f7f9] text-zinc-900 pb-28 md:pb-12">
    <header className="sticky top-0 z-30 border-b border-zinc-200 bg-white"><div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-8"><Link href="/" className="text-2xl font-black tracking-tight">ShareWork<span className="text-blue-600">.</span></Link><button onClick={()=>spa.goAuth("login")} className="rounded-full border border-zinc-300 px-4 py-2 text-sm font-semibold">Sign in</button></div></header>
    <main className="mx-auto max-w-6xl space-y-8 px-4 py-6 sm:px-8 sm:py-10">
      <section className="rounded-3xl bg-[#101827] p-6 text-white sm:p-10"><p className="text-sm font-medium text-blue-200">Find your next expert</p><h1 className="mt-2 max-w-xl text-3xl font-bold tracking-tight sm:text-5xl">What are you building today?</h1><form action="/search" className="mt-6 flex items-center gap-2 rounded-xl bg-white p-2 text-zinc-900"><Search className="ml-2 h-5 w-5 shrink-0"/><input aria-label="Search services" name="q" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search services or skills" className="min-w-0 flex-1 p-2 outline-none"/><button className="rounded-lg bg-blue-700 px-4 py-3 text-sm font-bold text-white">Search</button></form></section>
      <div className="grid grid-cols-2 gap-3"><Link href="/search?category=Hire%20Tech%20Talent" className="rounded-2xl border bg-white p-4 font-semibold">Hire talent <ArrowUpRight className="float-right h-5 w-5"/></Link><button onClick={()=>spa.goAuth("signup","provider")} className="rounded-2xl border bg-white p-4 text-left font-semibold">Offer services <ArrowUpRight className="float-right h-5 w-5"/></button></div>
      {status === "loading" && <p role="status">Loading live services…</p>}{status === "error" && <div role="alert" className="rounded-xl border bg-white p-4">Some live data is unavailable. <button className="font-bold underline" onClick={()=>setRetry(x=>x+1)}>Retry</button></div>}
      <section><h2 className="mb-4 text-xl font-bold">Explore categories</h2><div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{categories.map(c=><Link key={c.id} href={`/search?category=${encodeURIComponent(c.name)}`} className="flex min-h-24 items-center justify-between gap-2 rounded-2xl border border-zinc-200 bg-white p-4 text-sm font-semibold hover:border-blue-500"><span>{c.name}</span><ArrowUpRight className="h-4 w-4 shrink-0 text-blue-700"/></Link>)}</div>{status === "ready" && !categories.length && <p>No active categories.</p>}</section>
      <section><div className="mb-4 flex items-center justify-between"><h2 className="text-xl font-bold">Discover experts</h2><Link href="/search" className="text-sm font-semibold text-blue-700">View all</Link></div><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{providers.map(p=><Link key={p.id} href={`/providers/${encodeURIComponent(p.id)}`} className="rounded-2xl border bg-white p-4"><div className="flex items-center gap-3"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-blue-50 font-bold text-blue-800">{p.name?.slice(0,1) || "S"}</span><div className="min-w-0"><p className="truncate font-bold">{p.name}</p><p className="truncate text-sm text-zinc-600">{p.title || p.categories?.[0]}</p></div></div><p className="mt-3 text-sm text-zinc-600">{p.location}</p>{typeof p.startingPrice === "number" && p.startingPrice > 0 && <p className="mt-2 font-semibold">From ₹{p.startingPrice.toLocaleString("en-IN")}</p>}</Link>)}</div>{status === "ready" && !providers.length && <p>No experts available yet.</p>}</section>
    </main>
    <nav aria-label="App navigation" className="fixed inset-x-0 bottom-0 z-40 flex justify-around border-t bg-white px-2 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] md:hidden"><Link href="/" className="flex flex-col items-center gap-1 text-xs text-blue-700"><Home size={21}/>Home</Link><Link href="/search" className="flex flex-col items-center gap-1 text-xs"><Compass size={21}/>Explore</Link><button onClick={()=>spa.goAuth("login")} className="flex flex-col items-center gap-1 text-xs"><Briefcase size={21}/>Projects</button><button onClick={()=>spa.goAuth("login")} className="flex flex-col items-center gap-1 text-xs"><MessageCircle size={21}/>Chat</button><button onClick={()=>spa.goAuth("login")} className="flex flex-col items-center gap-1 text-xs"><User size={21}/>Profile</button></nav>
  </div>;
}
