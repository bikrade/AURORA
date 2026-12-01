import type { ButtonHTMLAttributes, ReactNode } from 'react'
import * as AlertDialog from '@radix-ui/react-alert-dialog'
import { AlertCircle, ArrowRight, Inbox, LoaderCircle, RefreshCw, ShieldCheck } from 'lucide-react'
import { clsx } from 'clsx'
import { label } from '../lib/format'

export function AppFooter({ note }: { note?: string }) {
  return <footer className="app-footer">
    <span className="app-attribution">Developed by Bikramjit Debnath, Asia AI Microsoft, Copyright 2026</span>
    {note && <span className="app-footer-note"><ShieldCheck size={13} aria-hidden="true" />{note}</span>}
  </footer>
}

export function Button({ className, variant = 'default', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'default' | 'secondary' | 'danger' | 'ghost' }) {
  return <button className={clsx('button', `button-${variant}`, className)} {...props} />
}

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: string }) {
  return <span className={clsx('badge', `badge-${tone}`)}><span className="badge-dot" aria-hidden="true" />{children}</span>
}

export function Status({ value }: { value: string }) {
  const tone = ['RESOLVED', 'APPROVED', 'EXECUTED', 'COMPLETED', 'OBSERVED', 'RECOMMENDED'].includes(value) ? 'success'
    : ['FAILED', 'DENIED', 'REJECTED'].includes(value) ? 'error'
    : ['AWAITING_APPROVAL', 'PENDING', 'LIMIT_BLOCKED'].includes(value) ? 'warning' : 'primary'
  return <Badge tone={tone}>{value === 'LIMIT_BLOCKED' ? 'Above autonomous limit' : label(value)}</Badge>
}

export function PageHeader({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: ReactNode }) {
  return <div className="page-heading"><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p className="secondary">{description}</p></div>{action}</div>
}

export function Card({ title, note, children, className }: { title?: string; note?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={clsx('card', className)}>{title && <div className="card-heading"><h2>{title}</h2>{note}</div>}{children}</section>
}

export function EmptyState({ title, children }: { title: string; children: ReactNode }) {
  return <div className="empty-state"><Inbox size={30} aria-hidden="true" /><h3>{title}</h3><p>{children}</p></div>
}

export function Loading() {
  return <div className="loading-state" role="status"><LoaderCircle className="spinner" size={22} />Loading enterprise data...</div>
}

export function ErrorState({ error, retry }: { error: Error; retry: () => void }) {
  return <div className="error-state" role="alert"><AlertCircle aria-hidden="true" /><div><h3>Unable to load enterprise data</h3><p>{error.message}</p><Button variant="secondary" onClick={retry}><RefreshCw size={15} />Retry</Button></div></div>
}

export function Confirm({ trigger, title, description, onConfirm, pending, destructive = false, confirmLabel }: {
  trigger: ReactNode; title: string; description: string; onConfirm: () => void; pending?: boolean; destructive?: boolean; confirmLabel?: string
}) {
  return <AlertDialog.Root><AlertDialog.Trigger asChild>{trigger}</AlertDialog.Trigger><AlertDialog.Portal>
    <AlertDialog.Overlay className="dialog-overlay" />
    <AlertDialog.Content className="dialog-content">
      <ShieldCheck className="dialog-icon" size={32} aria-hidden="true" />
      <AlertDialog.Title>{title}</AlertDialog.Title>
      <AlertDialog.Description>{description}</AlertDialog.Description>
      <div className="dialog-actions"><AlertDialog.Cancel asChild><Button variant="secondary">Cancel</Button></AlertDialog.Cancel>
        <AlertDialog.Action asChild><Button variant={destructive ? 'danger' : 'default'} disabled={pending} onClick={onConfirm}>{confirmLabel ?? `Confirm ${destructive ? 'Rejection' : 'Action'}`}<ArrowRight size={15} /></Button></AlertDialog.Action>
      </div>
    </AlertDialog.Content>
  </AlertDialog.Portal></AlertDialog.Root>
}
