// /verzija.txt: the commit this site was built from (SPEC.md §20.2). .github/workflows/obvestilo.yml reads it to know
// whether a new version is really live, and mails the result. COMMIT_REF comes from Netlify; the repository is public.
import type { APIRoute } from "astro";

export const GET: APIRoute = () =>
  new Response(`${process.env.COMMIT_REF ?? "lokalno"}\n`, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
