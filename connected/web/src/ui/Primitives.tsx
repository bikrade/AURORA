import { AlertCircle, ArrowUpRight, LoaderCircle, RefreshCw, ShieldCheck } from 'lucide-react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'

export const simulationUrl = 'https://ca-aurora-static.blackriver-9f70cae0.swedencentral.azurecontainerapps.io'

export function Button({ variant = 'primary', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger' }) {
  return <button type="button" className={`button button-${variant} ${className}`} {...props} />
}

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'primary' | 'warning' | 'success' | 'error' }) {
  return <span className={`badge badge-${tone}`}><span className="badge-dot" aria-hidden="true" />{children}</span>
}

export function Card({ title, children, className = '', note }: { title?: string; children: ReactNode; className?: string; note?: ReactNode }) {
  return <section className={`card ${className}`}>{title && <div className="card-heading"><h2>{title}</h2>{note}</div>}{children}</section>
}

export function Loading({ children = 'Reading Connected server records…' }: { children?: ReactNode }) {
  return <p className="loading" role="status"><LoaderCircle size={18} className="spinner" aria-hidden="true" />{children}</p>
}

export function Failure({ error, retry, title = 'Connected records unavailable' }: { error: Error | string; retry?: () => void; title?: string }) {
  return <div className="notice notice-error" role="alert"><AlertCircle size={20} aria-hidden="true" /><div>
    <strong>{title}</strong><p>{typeof error === 'string' ? error : error.message}</p>
    {retry && <Button variant="secondary" onClick={retry}><RefreshCw size={14} aria-hidden="true" />Retry reads</Button>}
  </div></div>
}

export function Empty({ title, children }: { title: string; children: ReactNode }) {
  return <div className="empty"><ShieldCheck size={24} aria-hidden="true" /><h3>{title}</h3><p>{children}</p></div>
}

export function SimulationLink({ compact = false }: { compact?: boolean }) {
  return <a className={compact ? 'text-link' : 'button button-secondary'} href={simulationUrl} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
    Open independent Simulation<ArrowUpRight size={15} aria-hidden="true" />
  </a>
}

export function Footer() {
  return <footer className="app-footer"><span>Sense. Think. Collaborate. Act.</span>
    <span>Developed by Bikramjit Debnath, Asia AI Microsoft · Copyright 2026</span>
  </footer>
}
