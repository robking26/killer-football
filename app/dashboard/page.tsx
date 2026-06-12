import { listFeedback, kvConfigured, Feedback } from "@/lib/feedbackStore";

export const dynamic = "force-dynamic";

const TYPE_META: Record<Feedback["type"], { emoji: string; label: string; color: string }> = {
  bug: { emoji: "🐞", label: "Bug", color: "#FF5A74" },
  feedback: { emoji: "💬", label: "Feedback", color: "#04F5FF" },
  other: { emoji: "✨", label: "Other", color: "#FFC93C" },
};

function Gate({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ position: "fixed", inset: 0, overflowY: "auto", background: "#0E0A24", color: "#fff", fontFamily: "system-ui, sans-serif" }}>
      <div style={{ maxWidth: 760, margin: "0 auto", padding: "28px 20px 80px" }}>{children}</div>
    </div>
  );
}

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ key?: string }> }) {
  const { key } = await searchParams;
  const secret = process.env.DASHBOARD_KEY;

  if (!secret) {
    return (
      <Gate>
        <h1 style={{ fontWeight: 900, fontSize: 24, textTransform: "uppercase" }}>Dashboard not configured</h1>
        <p style={{ color: "#B6B0D2", marginTop: 10, lineHeight: 1.6 }}>
          Set a <code>DASHBOARD_KEY</code> environment variable in Vercel, then open
          <code> /dashboard?key=YOUR_KEY</code>. For persistent storage, also add a KV / Upstash store
          (it injects <code>KV_REST_API_URL</code> and <code>KV_REST_API_TOKEN</code>).
        </p>
      </Gate>
    );
  }
  if (key !== secret) {
    return (
      <Gate>
        <h1 style={{ fontWeight: 900, fontSize: 24, textTransform: "uppercase" }}>🔒 Private</h1>
        <p style={{ color: "#B6B0D2", marginTop: 10 }}>Append your access key: <code>/dashboard?key=…</code></p>
      </Gate>
    );
  }

  const items = await listFeedback();
  const counts = items.reduce((a, f) => { a[f.type] = (a[f.type] || 0) + 1; return a; }, {} as Record<string, number>);
  // Marketing list = only emails where the person ticked the consent box.
  const emails = Array.from(new Set(items.filter((f) => f.emailConsent && f.email).map((f) => f.email))) as string[];

  return (
    <Gate>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <h1 style={{ fontWeight: 900, fontSize: 26, textTransform: "uppercase", letterSpacing: "-0.02em" }}>⚽ Killer Dashboard</h1>
        <span style={{ fontSize: 12, color: kvConfigured() ? "#3DF59B" : "#FFB800" }}>
          {kvConfigured() ? "● storage connected" : "● in-memory (set up KV to persist)"}
        </span>
      </div>

      {/* Stats — placeholder until tracking is enabled */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: 10, marginTop: 18 }}>
        {(["bug", "feedback", "other"] as const).map((t) => (
          <div key={t} style={{ background: "#1A1338", border: "1px solid #2F2656", borderRadius: 16, padding: "14px 16px" }}>
            <div style={{ fontSize: 26, fontWeight: 900 }}>{counts[t] || 0}</div>
            <div style={{ fontSize: 12, color: "#B6B0D2" }}>{TYPE_META[t].emoji} {TYPE_META[t].label}</div>
          </div>
        ))}
        <div style={{ background: "#140E2C", border: "1px dashed #2F2656", borderRadius: 16, padding: "14px 16px", display: "flex", flexDirection: "column", justifyContent: "center" }}>
          <div style={{ fontSize: 12, color: "#8C86B2" }}>📊 Play stats</div>
          <div style={{ fontSize: 11, color: "#6b6690", marginTop: 2 }}>Coming soon</div>
        </div>
      </div>

      {/* Collected emails — a copyable list for marketing */}
      {emails.length > 0 && (
        <div style={{ marginTop: 18, background: "#140E2C", border: "1px solid #2F2656", borderRadius: 14, padding: 14 }}>
          <div style={{ fontSize: 12, color: "#B6B0D2", marginBottom: 8 }}>📧 Marketing list ({emails.length}) — opted-in emails only · tap/select to copy</div>
          <div style={{ fontSize: 12.5, color: "#fff", userSelect: "all", WebkitUserSelect: "all", wordBreak: "break-all", lineHeight: 1.7 }}>{emails.join(", ")}</div>
        </div>
      )}

      <h2 style={{ fontWeight: 800, fontSize: 14, textTransform: "uppercase", letterSpacing: "0.1em", color: "#B6B0D2", margin: "26px 0 12px" }}>
        Recent feedback ({items.length})
      </h2>
      {items.length === 0 ? (
        <p style={{ color: "#8C86B2" }}>No feedback yet.</p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {items.map((f) => {
            const m = TYPE_META[f.type];
            return (
              <div key={f.id} style={{ background: "#1A1338", border: "1px solid #2F2656", borderRadius: 14, padding: 16 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8, flexWrap: "wrap" }}>
                  <span style={{ fontSize: 11, fontWeight: 800, color: m.color, textTransform: "uppercase", letterSpacing: "0.06em" }}>{m.emoji} {m.label}</span>
                  {f.variant && <span style={{ fontSize: 11, color: "#8C86B2" }}>· {f.variant}</span>}
                  <span style={{ fontSize: 11, color: "#6b6690", marginLeft: "auto" }}>{new Date(f.ts).toLocaleString()}</span>
                </div>
                <div style={{ fontSize: 14, color: "#fff", lineHeight: 1.55, whiteSpace: "pre-wrap" }}>{f.message}</div>
                <div style={{ display: "flex", gap: 14, flexWrap: "wrap", marginTop: 8, fontSize: 12, color: "#9aa" }}>
                  {(f.name || f.contact) && <span>👤 {f.name || f.contact}</span>}
                  {f.email && (
                    <span>✉️ <a href={`mailto:${f.email}`} style={{ color: "#04F5FF", textDecoration: "none" }}>{f.email}</a>
                      {f.emailConsent
                        ? <span style={{ color: "#3DF59B", marginLeft: 6 }}>✓ opted in</span>
                        : <span style={{ color: "#6b6690", marginLeft: 6 }}>(reply only)</span>}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Gate>
  );
}
