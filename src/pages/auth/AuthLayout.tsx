import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, ShieldCheck, Sparkles, Workflow } from 'lucide-react'

export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string
  subtitle: string
  children: ReactNode
  footer?: ReactNode
}) {
  return (
    <div className="auth-screen">
      <div className="auth-hero">
        <Link to="/login" className="auth-brand">
          <span className="brand-mark" aria-hidden="true">
            A
          </span>
          <span>Aurora</span>
        </Link>
        <div className="auth-hero-content">
          <p className="auth-eyebrow">The metadata-driven business platform</p>
          <h1>Run customers, finance, delivery and content from one place.</h1>
          <p className="auth-hero-text">
            Model your business with no-code objects, automate approvals, bill from records, publish content and
            give customers a self-service portal.
          </p>
          <ul className="auth-feature-list">
            <li>
              <Workflow size={18} aria-hidden="true" />
              <div>
                <strong>Workflows &amp; approvals</strong>
                <span>Declarative automation with role-based sign-off.</span>
              </div>
            </li>
            <li>
              <ShieldCheck size={18} aria-hidden="true" />
              <div>
                <strong>Tenant-isolated security</strong>
                <span>Permissions, sharing rules and full audit history.</span>
              </div>
            </li>
            <li>
              <Sparkles size={18} aria-hidden="true" />
              <div>
                <strong>Explainable insight</strong>
                <span>Dashboards, natural-language questions and universal search.</span>
              </div>
            </li>
          </ul>
        </div>
        <div className="auth-hero-foot">
          <CheckCircle2 size={15} aria-hidden="true" /> Multi-tenant by design · Role-aware · API-first
        </div>
      </div>
      <div className="auth-panel">
        <div className="auth-card">
          <div className="auth-card-head">
            <h2>{title}</h2>
            <p>{subtitle}</p>
          </div>
          {children}
          {footer ? <div className="auth-footer">{footer}</div> : null}
        </div>
      </div>
    </div>
  )
}
