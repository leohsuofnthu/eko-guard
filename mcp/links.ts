/** Where the map opens a given notice: /?permit=<number> shows it with its layers and evidence list. */
const PLATFORM_URL = (process.env.PLATFORM_URL ?? 'https://eko-guard-live.vercel.app').replace(/\/$/, '');
export const platform = (id: string) => `${PLATFORM_URL}/?permit=${encodeURIComponent(id)}`;
