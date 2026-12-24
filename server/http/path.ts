/**
 * Every route starts with a plain segment such as /ar or /media. An encoded or doubled first segment
 * ("/%2Fevil.example/admin") would decode into `params.lang` and turn our own redirects into open redirects.
 */
export function hasPlainFirstSegment(pathname: string): boolean {
  return /^\/(?:[\w.-]+(?:\/|$)|$)/.test(pathname);
}
