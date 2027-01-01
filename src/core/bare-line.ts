/** A line of an agent's Markdown as text; "" for one that only draws something. */
export function bare(line: string): string {
  const t = line.trim();
  // A rule, a table's rule row, the underline of a heading.
  if (/^[-=*_|:\s]+$/.test(t)) return "";
  return t
    .replace(/^#{1,6}\s+/, "")
    .replace(/^>\s?/, "")
    .replace(/^(?:[-*+]|\d{1,3}[.)])\s+/, "")
    .replace(/^\[[ xX]\]\s+/, "")
    .replace(/!?\[([^\][]*)\]\([^()\s]*\)/g, "$1")
    .replace(/[`*]+/g, "")
    .replace(/(^|\s)_{1,2}(?=\S)/g, "$1")
    .replace(/(\S)_{1,2}(?=\s|[.,;:!?]|$)/g, "$1")
    .replace(/^\||\|$/g, "")
    .replace(/\s*\|\s*/g, " · ")
    .trim();
}
