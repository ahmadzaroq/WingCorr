import { serve } from "https://deno.land/std@0.192.0/http/server.ts";

declare const Deno: {
  env: {
    get(key: string): string | undefined;
  };
};

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "*",
};

serve(async (req) => {
  // ✅ CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const { reportText, techName, empId, tailNumber, msn, passCount, failCount, totalCount } = body;

    const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
    if (!RESEND_API_KEY) {
      return new Response(
        JSON.stringify({ error: "RESEND_API_KEY is not configured in Edge Function secrets" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Resend free accounts: sender MUST be onboarding@resend.dev
    // Paid accounts with verified domain: use SENDER_EMAIL env var
    const SENDER_EMAIL = Deno.env.get("SENDER_EMAIL") || "onboarding@resend.dev";

    // Resend free accounts: recipient MUST be the account owner's email
    // Set ENGINEERING_EMAIL in Supabase secrets to override
    const ENGINEERING_EMAIL = Deno.env.get("ENGINEERING_EMAIL") ?? "zaroqahmad@gmail.com";

    const subject = `Wing Corrosion Evaluation Report — ${tailNumber ?? "Aircraft"} · MSN ${msn ?? "N/A"}`;

    const htmlBody = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    body { font-family: 'Courier New', monospace; background: #f8f9fa; margin: 0; padding: 24px; color: #1a1a1a; }
    .container { max-width: 700px; margin: 0 auto; background: #fff; border: 1px solid #ddd; border-radius: 8px; overflow: hidden; }
    .header { background: #1e3a5f; color: #fff; padding: 20px 24px; }
    .header h1 { margin: 0 0 4px; font-size: 16px; letter-spacing: 1px; text-transform: uppercase; }
    .header p { margin: 0; font-size: 12px; opacity: 0.75; }
    .meta { padding: 16px 24px; background: #f1f5f9; border-bottom: 1px solid #e2e8f0; display: flex; flex-wrap: wrap; gap: 16px; }
    .meta-item { font-size: 12px; }
    .meta-item strong { display: block; color: #64748b; font-size: 10px; text-transform: uppercase; letter-spacing: 0.5px; }
    .badges { padding: 12px 24px; background: #fff; border-bottom: 1px solid #e2e8f0; display: flex; gap: 8px; }
    .badge { padding: 4px 10px; border-radius: 20px; font-size: 11px; font-weight: 700; }
    .badge-ok { background: #d1fae5; color: #065f46; border: 1px solid #6ee7b7; }
    .badge-ool { background: #fee2e2; color: #991b1b; border: 1px solid #fca5a5; }
    .report-body { padding: 20px 24px; }
    pre { white-space: pre-wrap; word-break: break-word; font-size: 12px; line-height: 1.6; margin: 0; color: #1e293b; }
    .footer { padding: 12px 24px; background: #f8fafc; border-top: 1px solid #e2e8f0; font-size: 11px; color: #94a3b8; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>Wing Corrosion Evaluation Report</h1>
      <p>Generated from the Corrosion Evaluation System</p>
    </div>
    <div class="meta">
      ${tailNumber ? `<div class="meta-item"><strong>Aircraft</strong>${tailNumber}</div>` : ""}
      ${msn ? `<div class="meta-item"><strong>MSN</strong>${msn}</div>` : ""}
      ${techName ? `<div class="meta-item"><strong>Technician</strong>${techName}</div>` : ""}
      ${empId ? `<div class="meta-item"><strong>Employee ID</strong>${empId}</div>` : ""}
      <div class="meta-item"><strong>Total Areas</strong>${totalCount ?? 0}</div>
    </div>
    <div class="badges">
      ${passCount > 0 ? `<span class="badge badge-ok">&#10003; ${passCount} Within Limits</span>` : ""}
      ${failCount > 0 ? `<span class="badge badge-ool">&#10007; ${failCount} Out of Limits</span>` : ""}
    </div>
    <div class="report-body">
      <pre>${reportText ?? ""}</pre>
    </div>
    <div class="footer">
      This report was automatically generated. Always confirm against the current document revision.
    </div>
  </div>
</body>
</html>`;

    const resendPayload = {
      from: SENDER_EMAIL,
      to: [ENGINEERING_EMAIL],
      subject,
      html: htmlBody,
      text: reportText ?? "",
    };

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(resendPayload),
    });

    const result = await res.json();

    if (!res.ok) {
      // Surface the exact Resend error message to the client
      const resendError = result?.message ?? result?.error ?? JSON.stringify(result);
      console.error("Resend API error:", res.status, resendError);
      return new Response(
        JSON.stringify({
          error: `Resend rejected the request (${res.status}): ${resendError}`,
          hint: res.status === 403
            ? "Check that SENDER_EMAIL is a verified domain sender in your Resend account, or leave it unset to use onboarding@resend.dev"
            : res.status === 422
            ? "Check that ENGINEERING_EMAIL is a valid email address and that your Resend account allows sending to it"
            : undefined,
        }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({ success: true, id: result.id, to: ENGINEERING_EMAIL }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error: any) {
    console.error("Edge function error:", error);
    return new Response(
      JSON.stringify({ error: error?.message ?? "Unexpected error in edge function" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
