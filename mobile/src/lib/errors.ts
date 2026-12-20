// Turn anything that was thrown into a short sentence for the screen.
export function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
