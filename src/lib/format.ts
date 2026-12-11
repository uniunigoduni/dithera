export function jstNow(): Date {
  return new Date(Date.now() + 9 * 60 * 60_000);
}

export function jstYear(): number {
  return jstNow().getUTCFullYear();
}
