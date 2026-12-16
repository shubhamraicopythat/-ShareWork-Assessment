import { NextResponse } from "next/server";

const PROTECTED = [
  "/dashboard",
  "/connection-requests",
  "/users",
  "/profile-changes",
  "/projects",
  "/gallery",
  "/escrow",
  "/payment-reviews",
  "/leakage",
  "/violations",
  "/disputes",
  "/categories",
  "/notifications",
  "/settings",
];

export function middleware(request) {
  const { pathname } = request.nextUrl;
  const isProtected = PROTECTED.some((route) => pathname === route || pathname.startsWith(`${route}/`));
  if (!isProtected) {
    return NextResponse.next();
  }

  const token = request.cookies.get("sw_admin_token")?.value;
  if (!token) {
    const login = new URL("/login", request.url);
    return NextResponse.redirect(login);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/dashboard",
    "/connection-requests/:path*",
    "/connection-requests",
    "/users/:path*",
    "/users",
    "/profile-changes/:path*",
    "/profile-changes",
    "/projects/:path*",
    "/projects",
    "/gallery/:path*",
    "/gallery",
    "/escrow/:path*",
    "/escrow",
    "/payment-reviews/:path*",
    "/payment-reviews",
    "/leakage/:path*",
    "/leakage",
    "/violations/:path*",
    "/violations",
    "/disputes/:path*",
    "/disputes",
    "/categories/:path*",
    "/categories",
    "/notifications/:path*",
    "/notifications",
    "/settings/:path*",
    "/settings",
  ],
};
