// Supabase Edge Function: sends two emails (via Gmail SMTP) whenever a new row
// is added to public.enquiries. It is called by a Database Webhook, not by the
// browser, so the Gmail app password never reaches the website.
//
// Secrets (Dashboard -> Edge Functions -> Secrets):
//   GMAIL_USER          the Gmail address that sends the emails
//   GMAIL_APP_PASSWORD  16-character Google app password (NOT your normal password)
//   OWNER_EMAIL         where the owner notification goes
//   WEBHOOK_SECRET      any long random text; the webhook sends it in the x-webhook-secret header

import { SMTPClient } from "https://deno.land/x/denomailer@1.6.0/mod.ts";

const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

Deno.serve(async (req) => {
  if (req.headers.get("x-webhook-secret") !== Deno.env.get("WEBHOOK_SECRET")) {
    return new Response("Unauthorized", { status: 401 });
  }

  const body = await req.json();
  if (body.type !== "INSERT" || body.table !== "enquiries") {
    return new Response("Ignored", { status: 200 });
  }
  const r = body.record;
  const user = Deno.env.get("GMAIL_USER")!;
  const owner = Deno.env.get("OWNER_EMAIL")!;
  const from = `Lohiya Jewellers <${user}>`;

  const client = new SMTPClient({
    connection: {
      hostname: "smtp.gmail.com",
      port: 465,
      tls: true,
      auth: { username: user, password: Deno.env.get("GMAIL_APP_PASSWORD")! },
    },
  });

  try {
    // 1. Notification to the owner. Reply-To is the visitor, so "Reply" works.
    await client.send({
      from,
      to: owner,
      replyTo: r.email,
      subject: `New enquiry: ${r.gemstone_interest} from ${r.full_name}`,
      html: `<h2>New website enquiry</h2>
        <p><b>Name:</b> ${esc(r.full_name)}<br>
        <b>Email:</b> ${esc(r.email)}<br>
        <b>Phone:</b> ${esc(r.phone) || "not given"}<br>
        <b>Gemstone:</b> ${esc(r.gemstone_interest)}</p>
        <p><b>Message:</b><br>${esc(r.message).replace(/\n/g, "<br>")}</p>`,
    });

    // 2. Automatic acknowledgement to the visitor.
    await client.send({
      from,
      to: r.email,
      replyTo: owner,
      subject: "We got your enquiry - Lohiya Jewellers",
      html: `<p>Hello ${esc(r.full_name)},</p>
        <p>Thank you for writing to Lohiya Jewellers about <b>${esc(r.gemstone_interest)}</b>.
        We have received your message and will get back to you soon.</p>
        <p>Your message:<br><i>${esc(r.message).replace(/\n/g, "<br>")}</i></p>
        <p>Lohiya Jewellers<br>Ghee Walon Ka Rasta, Jaipur, Rajasthan</p>`,
    });
  } catch (err) {
    console.error(err);
    return new Response("Email failed", { status: 500 });
  } finally {
    await client.close();
  }

  return new Response("OK", { status: 200 });
});
