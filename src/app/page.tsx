import { getPublicConfig, getEnvironmentPresence } from "@/shared/config/env";
import { CAMPUS_ROLES, ATTACHMENT_LIMITS } from "@/shared/types";

export default function HomePage() {
  const config = getPublicConfig();
  const presence = getEnvironmentPresence();

  return (
    <main className="container" id="main-content">
      <header className="header">
        <span className="header-badge">Phase 1: Environment Foundation</span>
        <h1 className="header-title">Campus Plus</h1>
        <p className="header-subtitle">
          Campus Complaint &amp; Grievance Resolution System — Development Baseline
        </p>
      </header>

      {/* Section 1: Runtime & Environment Verification */}
      <section className="section-card" aria-labelledby="status-heading">
        <h2 id="status-heading" className="section-title">
          Runtime &amp; Foundation Status
        </h2>
        <dl className="status-grid">
          <div className="status-item">
            <dt>Application Boot</dt>
            <dd>
              <span className="status-pill ready">Active</span> — Next.js App Router
            </dd>
          </div>
          <div className="status-item">
            <dt>Environment</dt>
            <dd>{config.appEnv}</dd>
          </div>
          <div className="status-item">
            <dt>Configured Base URL</dt>
            <dd>{config.appUrl}</dd>
          </div>
          <div className="status-item">
            <dt>Local Configuration</dt>
            <dd>
              {presence.hasSupabaseUrlConfigured ? (
                <span className="status-pill ready">URL Detected</span>
              ) : (
                <span className="status-pill open">Placeholder / Template</span>
              )}
            </dd>
          </div>
        </dl>
      </section>

      {/* Section 2: Subsystem Status & Deferred Workflows */}
      <section className="section-card" aria-labelledby="subsystems-heading">
        <h2 id="subsystems-heading" className="section-title">
          Subsystem Readiness (Phase Boundaries)
        </h2>
        <p style={{ marginBottom: "1rem", color: "var(--color-text-secondary)" }}>
          In accordance with Phase 1 safety constraints, no live database connections, authentication sessions, or product workflows are simulated.
        </p>
        <dl className="status-grid">
          <div className="status-item">
            <dt>Project Tooling &amp; Types</dt>
            <dd>
              <span className="status-pill ready">Ready</span> (Phase 1)
            </dd>
          </div>
          <div className="status-item">
            <dt>Database &amp; Migrations</dt>
            <dd>
              <span className="status-pill deferred">Deferred to Phase 09B-1/2</span>
            </dd>
          </div>
          <div className="status-item">
            <dt>Auth &amp; Google OAuth</dt>
            <dd>
              <span className="status-pill deferred">Deferred to Phase 09C</span>
            </dd>
          </div>
          <div className="status-item">
            <dt>Complaint Workflows</dt>
            <dd>
              <span className="status-pill deferred">Deferred to Phase 09D</span>
            </dd>
          </div>
          <div className="status-item">
            <dt>Private Storage Bucket</dt>
            <dd>
              <span className="status-pill deferred">Deferred to Phase 09B-3</span>
            </dd>
          </div>
          <div className="status-item">
            <dt>Role Dashboards</dt>
            <dd>
              <span className="status-pill deferred">Deferred to Phase 09D</span>
            </dd>
          </div>
        </dl>
      </section>

      {/* Section 3: Grounded Product Baseline */}
      <section className="section-card" aria-labelledby="baseline-heading">
        <h2 id="baseline-heading" className="section-title">
          Confirmed Baseline Grounding (PRD &amp; TRD v1.0)
        </h2>
        <div>
          <h3 style={{ fontSize: "1rem", fontWeight: 600, marginBottom: "0.5rem" }}>
            Target Role Experiences (5 Confirmed Roles):
          </h3>
          <ul className="role-list" aria-label="Confirmed roles">
            {CAMPUS_ROLES.map((role) => (
              <li key={role} className="role-pill">
                {role}
              </li>
            ))}
          </ul>
        </div>

        <div style={{ marginTop: "1.25rem" }}>
          <h3 style={{ fontSize: "1rem", fontWeight: 600, marginBottom: "0.5rem" }}>
            Confirmed Attachment Policy:
          </h3>
          <p style={{ color: "var(--color-text-secondary)", fontSize: "0.9375rem" }}>
            Up to <strong>{ATTACHMENT_LIMITS.MAX_COUNT} files</strong> per complaint, maximum{" "}
            <strong>5 MiB</strong> each. Supported formats:{" "}
            <strong>{ATTACHMENT_LIMITS.ALLOWED_EXTENSIONS.join(", ")}</strong>.
          </p>
        </div>

        <div style={{ marginTop: "1.25rem" }}>
          <h3 style={{ fontSize: "1rem", fontWeight: 600, marginBottom: "0.5rem" }}>
            Complaint Immutability:
          </h3>
          <p style={{ color: "var(--color-text-secondary)", fontSize: "0.9375rem" }}>
            Closed complaints are strictly immutable. Recurrence is recorded as a new linked complaint.
          </p>
        </div>

        <div className="alert-banner" role="region" aria-label="Open decisions notice">
          <strong>Institutional Open Decisions:</strong> Complaint taxonomy, priority override authority, SLA calendar, escalation thresholds, and migration reconciliation remain open decisions pending stakeholder sign-off (see <code>docs/assumptions.md</code>).
        </div>
      </section>

      <footer className="footer">
        <p>Campus Plus — Department Project • Academic Year 2025–26 • Phase 1 Verified</p>
      </footer>
    </main>
  );
}
