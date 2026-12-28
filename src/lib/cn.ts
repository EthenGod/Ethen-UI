// The library joins scoped class names. Keep each consumer class verbatim.
export function cn(...values: (string | false | null | undefined)[]) {
  return values.filter(Boolean).join(' ')
}
