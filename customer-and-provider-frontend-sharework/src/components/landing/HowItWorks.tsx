"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Pause, Play } from "lucide-react";
import { useSpaNav } from "@/components/app/SpaNav";
import { SIMPLE_WORKFLOW_STEPS } from "@/lib/landing-content";

const STEP_CTA_LABELS = ["Search your need", "Connect experts", "Get work ready"];

/** One step video with an inline play/pause control. */
function StepVideo({
  src,
  poster,
  className,
}: {
  src: string;
  poster: string;
  className?: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(true);

  const toggle = () => {
    const video = videoRef.current;
    if (!video) return;

    if (video.paused) {
      void video.play();
    } else {
      video.pause();
    }
  };

  return (
    <div
      className={`relative overflow-hidden rounded-[16px] bg-[#111111] ${className ?? ""}`}
    >
      <video
        ref={videoRef}
        src={src}
        poster={poster}
        autoPlay
        muted
        loop
        playsInline
        preload="metadata"
        aria-hidden="true"
        className="h-full w-full object-cover"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
      />

      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? "Pause video" : "Play video"}
        className="absolute bottom-3 right-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white/20 text-white shadow-sm transition hover:bg-white active:scale-95"
      >
        {playing ? (
          <Pause className="h-[14px] w-[14px]" fill="currentColor" />
        ) : (
          <Play className="ml-0.5 h-[14px] w-[14px]" fill="currentColor" />
        )}
      </button>
    </div>
  );
}

export default function HowItWorks() {
  const spa = useSpaNav();
  const router = useRouter();
  const [activeStep, setActiveStep] = useState(0);
  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);
  const autoSlideTimeout = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );

  const totalSteps = SIMPLE_WORKFLOW_STEPS.length;

  const handleCta = (index: number) => {
    if (index === 0) {
      router.push("/search");
      return;
    }
    spa.goAuth("signup", "customer");
  };

  const goToStep = useCallback(
    (step: number) => {
      setActiveStep((step + totalSteps) % totalSteps);
    },
    [totalSteps]
  );

  // Auto-slide, restarting the timer whenever the active step changes.
  useEffect(() => {
    if (totalSteps <= 1) return;

    const interval = setInterval(() => {
      setActiveStep((prev) => (prev + 1) % totalSteps);
    }, 3500);

    return () => clearInterval(interval);
  }, [totalSteps, activeStep]);

  // Cancel the current auto-slide timer briefly after manual interaction.
  const pauseAutoSlide = () => {
    if (autoSlideTimeout.current) {
      clearTimeout(autoSlideTimeout.current);
    }

    autoSlideTimeout.current = setTimeout(() => {
      autoSlideTimeout.current = null;
    }, 5000);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    touchStartX.current = e.touches[0].clientX;
    touchStartY.current = e.touches[0].clientY;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartX.current === null || touchStartY.current === null) {
      return;
    }

    const deltaX = touchStartX.current - e.changedTouches[0].clientX;
    const deltaY = touchStartY.current - e.changedTouches[0].clientY;

    // Ignore vertical scrolling and small accidental movements.
    if (Math.abs(deltaX) > 50 && Math.abs(deltaX) > Math.abs(deltaY)) {
      if (deltaX > 0) {
        goToStep(activeStep + 1);
      } else {
        goToStep(activeStep - 1);
      }

      pauseAutoSlide();
    }

    touchStartX.current = null;
    touchStartY.current = null;
  };

  return (
    <section
      id="how-it-works"
      className="w-full bg-white px-4 py-8 sm:px-6 sm:py-12 lg:px-24"
    >
      <div className="mx-auto max-w-[1400px]">
        <div className="mb-8 text-center">
          <p className="mb-3 text-[11px] font-medium uppercase tracking-[0.16em] text-[#929292]">
            How it works
          </p>

          <h2 className="text-2xl font-bold tracking-tight text-[#222325] sm:text-3xl lg:text-4xl">
            See the workflow in action
          </h2>

        </div>

        {/* Mobile swipe carousel */}
        <div className="mt-5 md:hidden">
          <div
            className="relative overflow-hidden touch-pan-y"
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
          >
            <div
              className="flex will-change-transform transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
              style={{
                transform: `translate3d(-${activeStep * 86 - (activeStep === totalSteps - 1 ? 14 : 0)
                }%, 0, 0)`,
              }}
            >
              {SIMPLE_WORKFLOW_STEPS.map((step, index) => (
                <div key={step.title} className="w-[86%] shrink-0 pr-3">
                  <article className="h-full rounded-[18px] border border-[#ECECEE] bg-white p-2.5 shadow-[0_2px_12px_rgba(17,17,17,0.06)]">
                    <StepVideo
                      src={step.video}
                      poster={step.poster}
                      className="aspect-square w-full"
                    />

                    <div className="px-2 pb-2 pt-4">
                      <h3 className="text-[17px] font-semibold leading-[1.25] tracking-[-0.01em] text-[#111111]">
                        {step.title}
                      </h3>

                      <p className="mt-2 text-[13px] leading-[1.5] text-[#6B7280]">
                        {step.description}
                      </p>

                      <button
                        type="button"
                        onClick={() => handleCta(index)}
                        className="mt-4 h-10 w-full rounded-full bg-[#222325] text-[13px] font-semibold text-white transition active:scale-[0.99]"
                      >
                        {STEP_CTA_LABELS[index]}
                      </button>
                    </div>
                  </article>
                </div>
              ))}
            </div>
          </div>

          {/* Interactive page indicators */}
          <div className="mt-4 flex items-center justify-center gap-2">
            {SIMPLE_WORKFLOW_STEPS.map((step, index) => (
              <button
                key={step.title}
                type="button"
                aria-label={`Go to step ${index + 1}`}
                aria-current={activeStep === index ? "step" : undefined}
                onClick={() => {
                  goToStep(index);
                  pauseAutoSlide();
                }}
                className={`h-1.5 rounded-full transition-all duration-300 ${activeStep === index
                    ? "w-7 bg-[#222325]"
                    : "w-1.5 bg-[#D9D9D9]"
                }`}
              />
            ))}
          </div>
        </div>

        {/* Desktop workflow cards: text and button reveal on hover */}
        <div className="mx-auto mt-6 hidden max-w-[1400px] gap-8 px-2 md:grid md:grid-cols-3 lg:gap-12">
          {SIMPLE_WORKFLOW_STEPS.map((step, index) => (
            <article key={step.title} className="group flex h-full flex-col">
              <StepVideo src={step.video} poster={step.poster} className="aspect-[5/3] w-full" />

              <h3 className="mt-5 text-[18px] font-semibold leading-[1.25] tracking-[-0.01em] text-[#111111] lg:text-[20px]">
                {step.title}
              </h3>

              {/* Description and button stay at the bottom */}
              <div className="mt-auto min-h-[120px] opacity-0 transition-opacity duration-300 ease-out group-hover:opacity-100 group-focus-within:opacity-100">
                <p className="mt-2 text-[14px] leading-[1.5] text-[#6B7280]">
                  {step.description}
                </p>

                <button
                  type="button"
                  onClick={() => handleCta(index)}
                  className="mt-5 h-11 w-full rounded-full bg-[#222325] text-[14px] font-semibold text-white transition hover:scale-[1.02]"
                >
                  {STEP_CTA_LABELS[index]}
                </button>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
