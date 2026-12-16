type LogoProps = {
  className?: string;
  size?: "sm" | "lg";
  color?: "default" | "white";
};

/**
 * The ShareWork wordmark, drawn from `public/logo.png` (951 x 194, ~4.9:1).
 * `color="white"` inverts the mark for dark surfaces such as the footer.
 */
export default function Logo({
  className = "",
  size = "lg",
  color = "default",
}: LogoProps) {
  const sizeClasses = {
    sm: "h-5",
    lg: "h-7",
  };

  return (
    <span
      className={`inline-flex shrink-0 items-center ${className}`}
      aria-label="ShareWork"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/logo.png"
        alt="ShareWork"
        width={951}
        height={194}
        className={`w-auto object-contain ${sizeClasses[size]} ${color === "white" ? "brightness-0 invert" : ""}`}
      />
    </span>
  );
}
