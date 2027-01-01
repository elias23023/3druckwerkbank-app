const gesagt = new Set<string>();
/** Reckons something for a frame that must stand whatever an entry says (the islands, the head, the clock of the prints): when it throws, the fallback
 *  counts and the console names the place once. Pages and sheets have their own net (src/ui/Netz.tsx): they say so to the reader. */
export function sicher<T>(wo: string, was: () => T, sonst: T): T {
  try { return was(); } catch (e) { if (!gesagt.has(wo)) { gesagt.add(wo); console.error(`3Druckwerkbank (${wo}):`, e); } return sonst; }
}
