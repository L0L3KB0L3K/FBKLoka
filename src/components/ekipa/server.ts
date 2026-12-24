// The connection of the hidden team pages with the Apps Script web app (SPEC.md §19.5).
import type { EkipaData } from "../../lib/ekipa.ts";

/** The server does not accept the team code: a typing mistake, or a new season with a new code. */
export class BadCodeError extends Error {}

/** One request with its answer. Throws BadCodeError for a rejected code and Error for everything else that fails. */
export async function askServer(endpoint: string, body: object): Promise<EkipaData> {
  // A string body is sent as text/plain: a "simple" request, so the browser sends no CORS preflight
  // (Apps Script cannot answer one). The web app redirects to googleusercontent.com; fetch follows it.
  const response = await fetch(endpoint, { method: "POST", body: JSON.stringify(body) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const answer = (await response.json()) as EkipaData;
  if (answer.error === "bad_code") throw new BadCodeError();
  if (answer.error) throw new Error(answer.error);
  return answer;
}
