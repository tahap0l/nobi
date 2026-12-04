// The agenda's time field: what is typed there, read as the island writes
// times everywhere (24-hour "HH:MM", the form agenda.rs keeps).

/**
 * A typed time as "HH:MM": "14:30", "9:05", "9.05", "9", "930", "0930", and
 * with a.m./p.m. "2:30 pm", "2pm", "12 am". "" for an empty field; null for
 * anything else ("25:00", "9:75", "9:5", "noon").
 */
export function readClockTime(raw: string): string | null {
  const s = raw.trim().toLowerCase();
  if (!s) return "";
  const m =
    /^(\d{1,2})(?:[:.](\d{2}))?\s*(?:([ap])\.?\s*m?\.?)?$/.exec(s) ?? /^(\d{1,2})(\d{2})\s*(?:([ap])\.?\s*m?\.?)?$/.exec(s);
  if (!m) return null;
  let hour = Number(m[1]);
  const minute = m[2] === undefined ? 0 : Number(m[2]);
  if (m[3]) {
    // 12-hour: 1–12 only; 12 a.m. is midnight and 12 p.m. noon.
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + (m[3] === "p" ? 12 : 0);
  }
  if (hour > 23 || minute > 59) return null;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}
