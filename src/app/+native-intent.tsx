// Rewrites incoming links before Expo Router matches them.
// - Reset links carry the token in the URL fragment (#token=…, so it never reaches server logs);
//   routes read query params, so the fragment becomes ?token=.
// - Web paths that differ from app routes (/exceptions → /alerts, /login/set-password → web only).

export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    const url = new URL(path, "mdeskadmin://app");
    const hash = new URLSearchParams(url.hash.replace(/^#/, ""));
    const token = hash.get("token");
    if (url.pathname.startsWith("/login/reset-password")) {
      return token && /^[a-f0-9]{64}$/.test(token) ? `/login/reset-password?token=${token}` : "/login/reset-password";
    }
    if (url.pathname.startsWith("/exceptions")) return `/alerts${url.search}`;
    if (url.pathname.startsWith("/login")) return "/sign-in";
    return path;
  } catch {
    return "/";
  }
}
