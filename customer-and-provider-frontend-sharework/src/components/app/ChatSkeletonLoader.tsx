"use client";

import React from "react";

export function ChatSkeletonLoader({ count = 5 }: { count?: number }) {
  // Predefined layouts for natural chat appearance
  const bubblePatterns = [
    { own: false, width: "w-48 sm:w-64", height: "h-12" },
    { own: true, width: "w-40 sm:w-56", height: "h-10" },
    { own: false, width: "w-60 sm:w-80", height: "h-16" },
    { own: true, width: "w-52 sm:w-72", height: "h-14" },
    { own: false, width: "w-36 sm:w-44", height: "h-10" },
  ];

  return (
    <div className="flex flex-col space-y-4 p-4" aria-label="Loading chat messages" role="status">
      {bubblePatterns.slice(0, count).map((item, idx) => (
        <div
          key={idx}
          className={`flex gap-2.5 items-end ${item.own ? "justify-end" : "justify-start"} animate-pulse`}
        >
          {!item.own && (
            <div className="h-7 w-7 shrink-0 rounded-full bg-zinc-200" />
          )}
          <div
            className={`rounded-[14px] bg-zinc-200/80 ${item.width} ${item.height} ${
              item.own ? "rounded-tr-[2px]" : "rounded-tl-[2px]"
            }`}
          />
          {item.own && (
            <div className="h-7 w-7 shrink-0 rounded-full bg-zinc-200" />
          )}
        </div>
      ))}
      <span className="sr-only">Loading messages…</span>
    </div>
  );
}
