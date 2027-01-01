import type { MetadataRoute } from "next";

/** Only public pages belong in search engines. The others need an account anyway. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      disallow: [
        "/admin",
        "/apply",
        "/bookings",
        "/complete-registration",
        "/dashboard",
        "/learning",
        "/lessons",
        "/notifications",
        "/profile",
        "/reset-password",
        "/teaching",
      ],
    },
  };
}
