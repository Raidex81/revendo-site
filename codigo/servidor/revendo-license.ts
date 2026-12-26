// Revendo Pro licences.
// GET  ?session_id=cs_...  -> confirms the Stripe Checkout session is paid, returns (or creates) its licence key.
// POST {"key": "RVND-..."} -> {"valid": true|false}
// Public endpoints: no JWT. Security comes from Stripe verification and 80-bit random keys (16 characters from a 32-letter alphabet).
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

const db = () =>
  createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

const KEY_RE = /^RVND-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/;
const SESSION_RE = /^cs_(live|test)_[A-Za-z0-9]{10,200}$/;
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I

function newKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const chars = Array.from(bytes, (b) => ALPHABET[b % 32]).join("");
  return "RVND-" + chars.match(/.{4}/g)!.join("-");
}

async function claim(sessionId: string) {
  if (!SESSION_RE.test(sessionId)) return json({ ok: false, error: "bad_session" }, 400);
  const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
  if (!stripeKey) return json({ ok: false, error: "not_configured" }, 503);

  const supa = db();
  const existing = await supa.from("revendo_licenses").select("license_key").eq("stripe_session_id", sessionId).maybeSingle();
  if (existing.data) return json({ ok: true, key: existing.data.license_key });

  const res = await fetch("https://api.stripe.com/v1/checkout/sessions/" + encodeURIComponent(sessionId), {
    headers: { Authorization: "Bearer " + stripeKey },
  });
  if (!res.ok) return json({ ok: false, error: "session_not_found" }, 404);
  const session = await res.json();
  if (session.payment_status !== "paid") return json({ ok: false, error: "not_paid" }, 402);

  const key = newKey();
  const email = session.customer_details?.email ?? null;
  const ins = await supa.from("revendo_licenses").insert({ license_key: key, stripe_session_id: sessionId, email });
  if (ins.error) {
    // Two tabs claiming at once: return whichever row won.
    const again = await supa.from("revendo_licenses").select("license_key").eq("stripe_session_id", sessionId).maybeSingle();
    if (again.data) return json({ ok: true, key: again.data.license_key });
    return json({ ok: false, error: "server" }, 500);
  }
  return json({ ok: true, key });
}

async function verify(req: Request) {
  let key = "";
  try {
    const body = await req.json();
    key = String(body?.key ?? "").trim().toUpperCase();
  } catch {
    return json({ valid: false }, 400);
  }
  if (!KEY_RE.test(key)) return json({ valid: false });
  const supa = db();
  const row = await supa.from("revendo_licenses").select("id, revoked").eq("license_key", key).maybeSingle();
  if (!row.data || row.data.revoked) return json({ valid: false });
  await supa.from("revendo_licenses").update({ last_verified_at: new Date().toISOString() }).eq("id", row.data.id);
  return json({ valid: true });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    if (req.method === "GET") {
      const sessionId = new URL(req.url).searchParams.get("session_id") ?? "";
      return await claim(sessionId);
    }
    if (req.method === "POST") return await verify(req);
    return json({ error: "method" }, 405);
  } catch (_e) {
    return json({ ok: false, error: "server" }, 500);
  }
});

