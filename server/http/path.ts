/**
 * Every route starts with a plain segment such as /ar or /media. An encoded or doubled first segment
 * ("/%2Fevil.example/admin") would decode into `params.lang` and turn our own redirects into open redirects.
 */
export function hasPlainFirstSegment(pathname: string): boolean {
  return /^\/(?:[\w.-]+(?:\/|$)|$)/.test(pathname);
}

/** The https address for a plain http request, or null when the request is already encrypted. */
export function httpsUpgrade(requestUrl: string): string | null {
  const url = new URL(requestUrl);
  if (url.protocol !== "http:") return null;
  url.protocol = "https:";
  return url.href;
}
