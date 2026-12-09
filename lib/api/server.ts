/** Server-side fetch to the Django backend (used by the pages to render their first paint). */
export const DJANGO_URL = (process.env.DJANGO_URL ?? "http://127.0.0.1:8000").replace(/\/$/, "");

export class BackendError extends Error {}

export async function serverGet<T>(path: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${DJANGO_URL}${path}`, { cache: "no-store" });
  } catch {
    throw new BackendError(`Can't reach the Django backend at ${DJANGO_URL}. Start it with "npm run dev" (or "npm run dev:api").`);
  }
  if (!res.ok) throw new BackendError(`The backend answered ${res.status} for ${path}.`);
  return (await res.json()) as T;
}
