/** Small seeded generator (0..1): textures and checks come out the same on every run. */
export function seededRandom(seed: number) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return s / 2147483647
  }
}
