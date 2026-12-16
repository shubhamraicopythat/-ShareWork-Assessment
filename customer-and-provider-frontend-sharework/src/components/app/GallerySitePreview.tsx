"use client";

import { useEffect, useRef, useState } from "react";
import { Globe, Loader2 } from "lucide-react";
import { galleryAssetUrl, galleryHost, type GalleryProject } from "@/lib/gallery";

type PreviewStatus = "idle" | "loading" | "ready" | "blocked";

function PreviewFallback({ project }: { project: GalleryProject }) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-zinc-100 via-zinc-50 to-zinc-200 p-5 text-center">
      <span className="flex h-11 w-11 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-400 shadow-sm">
        <Globe className="h-5 w-5" />
      </span>
      <p className="text-[12px] font-semibold text-zinc-700">Live preview unavailable</p>
      <p className="max-w-[240px] text-[10.5px] leading-4 text-zinc-500">
        {galleryHost(project.liveUrl)} does not allow embedding. Open the website in a new tab to explore it.
      </p>
    </div>
  );
}

export default function GallerySitePreview({
  project,
  fit = "cover",
}: {
  project: GalleryProject;
  /** `contain` shows the whole screenshot inside a padded frame instead of cropping it. */
  fit?: "cover" | "contain";
}) {
  const holderRef = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);
  const [status, setStatus] = useState<PreviewStatus>("idle");
  const [imageFailed, setImageFailed] = useState(false);
  const thumbnailUrl = galleryAssetUrl(project.thumbnail?.url);

  useEffect(() => {
    const node = holderRef.current;
    if (!node) return undefined;

    if (typeof IntersectionObserver === "undefined") {
      const timer = window.setTimeout(() => setVisible(true), 0);
      return () => window.clearTimeout(timer);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "320px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return undefined;
    const timer = window.setTimeout(() => {
      setStatus((current) => (current === "ready" ? current : "blocked"));
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [visible]);

  if (thumbnailUrl && !imageFailed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={thumbnailUrl}
        alt={`${project.title} website preview`}
        loading="lazy"
        decoding="async"
        onError={() => setImageFailed(true)}
        className={
          fit === "contain"
            ? "h-full w-full object-contain"
            : "h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
        }
      />
    );
  }

  const showIframe = visible && status !== "blocked";

  return (
    <div ref={holderRef} className="relative h-full w-full overflow-hidden">
      {showIframe ? (
        <iframe
          src={project.liveUrl}
          title={`${project.title} live website preview`}
          loading="lazy"
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
          referrerPolicy="no-referrer"
          tabIndex={-1}
          onLoad={() => setStatus("ready")}
          className="h-full w-full origin-top bg-white"
          style={{ transform: "scale(0.72)", width: "138.9%", height: "138.9%" }}
        />
      ) : null}

      {status === "blocked" ? <PreviewFallback project={project} /> : null}

      {(status === "idle" || status === "loading") && !project.thumbnail ? (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#F7F7F7]">
          <span className="flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-[10.5px] font-medium text-zinc-500 shadow-sm">
            <Loader2 className="h-3 w-3 animate-spin" /> Loading preview
          </span>
        </div>
      ) : null}
    </div>
  );
}
