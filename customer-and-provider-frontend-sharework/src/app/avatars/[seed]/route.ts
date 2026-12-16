import { avatarSvg } from "@/lib/avatarSvg";

// Serves /avatars/<seed>.svg — a unique generated avatar per provider.
// Static files in /public/avatars (legacy preset pictures) still take precedence.
export async function GET(_req: Request, ctx: { params: Promise<{ seed: string }> }) {
  const { seed: raw } = await ctx.params;
  const seed = raw.replace(/\.svg$/i, "");
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(seed)) return new Response("Not found", { status: 404 });
  return new Response(avatarSvg(seed), {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
