// Football Legacy emails: alerts to the admin (admin page opened, blocked network, a puzzle reported 5 times,
// weekly summary) and friend notifications to players with an account. Only the database knows the shared secret.
// Secrets to set in Supabase (Edge Functions > Secrets): GMAIL_USER, GMAIL_APP_PASSWORD, optional ALERT_TO.
import { SMTPClient } from "https://deno.land/x/denomailer@1.6.0/mod.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Not found", { status: 404 });
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data } = await db.from("app_secrets").select("value").eq("name", "alerts").single();
  const given = req.headers.get("x-alert-secret") ?? "";
  if (!data?.value || given.length !== data.value.length || given !== data.value) {
    return new Response("Not allowed", { status: 401 });
  }
  const { subject, text, to } = await req.json();
  const okTo = typeof to === "string" && /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(to) && to.length <= 200;
  const user = Deno.env.get("GMAIL_USER")!;
  const client = new SMTPClient({
    connection: { hostname: "smtp.gmail.com", port: 465, tls: true, auth: { username: user, password: Deno.env.get("GMAIL_APP_PASSWORD")! } },
  });
  try {
    await client.send({
      from: `Football Legacy <${user}>`,
      to: okTo ? to : Deno.env.get("ALERT_TO") ?? user,
      subject: String(subject ?? "Football Legacy alert").slice(0, 150),
      content: String(text ?? "").slice(0, 3000),
    });
  } finally {
    await client.close();
  }
  return new Response("sent");
});
