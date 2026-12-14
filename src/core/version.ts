// Version numbers as Nobi writes them (`4.1.0`).

/** Below zero when `a` is older than `b`, above when newer, 0 when equal or not comparable. */
export function compareVersions(a: string, b: string): number {
  const parts = (v: string) => (/^v?(\d{1,6})\.(\d{1,6})\.(\d{1,6})$/.exec(v) ?? []).slice(1).map(Number);
  const x = parts(a);
  const y = parts(b);
  if (x.length !== 3 || y.length !== 3) return 0;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
}
