"use client";

import Image from "next/image";

function initials(name) {
  const letters = String(name || "User")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return letters || "U";
}

function sameOriginImagePath(src) {
  if (typeof src !== "string") return null;
  const value = src.trim();
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\") || value.includes("://")) {
    return null;
  }
  return value;
}

export default function UserAvatar({ name, src, size, className }) {
  const path = sameOriginImagePath(src);
  const frame = `${className} rounded-full`;
  if (path) {
    return (
      <Image
        src={path}
        alt={name || "User"}
        width={size}
        height={size}
        className={`${frame} object-cover`}
      />
    );
  }
  return (
    <span
      role="img"
      aria-label={name || "User"}
      className={`${frame} inline-flex shrink-0 items-center justify-center bg-zinc-200 font-medium text-zinc-700`}
      style={{ width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.36)) }}
    >
      {initials(name)}
    </span>
  );
}
