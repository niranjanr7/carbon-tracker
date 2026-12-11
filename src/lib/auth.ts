export type ProtectedPath = "/calculator" | "/dashboard" | "/industry";

const RETURN_TO_KEY = "carbontracker.authReturnTo";

export function rememberProtectedPath(pathname: string) {
  const path: ProtectedPath =
    pathname === "/calculator"
      ? "/calculator"
      : pathname === "/industry"
        ? "/industry"
        : "/dashboard";
  sessionStorage.setItem(RETURN_TO_KEY, path);
}

export function consumeProtectedPath(
  fallback: ProtectedPath = "/dashboard",
): ProtectedPath {
  const path = sessionStorage.getItem(RETURN_TO_KEY);
  sessionStorage.removeItem(RETURN_TO_KEY);
  return path === "/calculator" ||
    (path === "/industry" && fallback === "/industry")
    ? path
    : fallback;
}
