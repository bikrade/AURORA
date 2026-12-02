import * as Dialog from '@radix-ui/react-dialog'
import { ShieldCheck } from 'lucide-react'
import { useRef, type ReactNode, type RefObject } from 'react'
import { Button } from './Primitives'

export function ConfirmationDialog({ open, title, description, children, pending, disabled, destructive, confirmLabel, onConfirm, onClose, returnFocus }: {
  open: boolean; title: string; description: string; children: ReactNode; pending: boolean
  disabled?: boolean; destructive?: boolean; confirmLabel: string; onConfirm(): void; onClose(): void
  returnFocus: RefObject<HTMLButtonElement | null>
}) {
  const content = useRef<HTMLDivElement | null>(null)
  return <Dialog.Root open={open} onOpenChange={(value) => { if (!value && !pending) onClose() }}>
    <Dialog.Portal><Dialog.Overlay className="dialog-overlay" />
      <Dialog.Content className="dialog-content confirmation-dialog" role="alertdialog" ref={content} tabIndex={-1}
        onOpenAutoFocus={(event) => { event.preventDefault(); content.current?.focus({ preventScroll: true }) }}
        onEscapeKeyDown={(event) => { if (pending) event.preventDefault() }}
        onPointerDownOutside={(event) => { if (pending) event.preventDefault() }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          const target = returnFocus.current
          if (target?.isConnected && !target.disabled) target.focus({ preventScroll: true })
          else document.getElementById('main-content')?.focus({ preventScroll: true })
        }}>
        <ShieldCheck className="dialog-symbol" size={26} aria-hidden="true" />
        <Dialog.Title>{title}</Dialog.Title><Dialog.Description>{description}</Dialog.Description>
        {children}
        <p className="fine-print">This is an exact server-record snapshot. The API revalidates identity, policy, binding and current state. The browser does not execute a purchase.</p>
        <div className="dialog-actions"><Button variant="secondary" disabled={pending} onClick={onClose}>Cancel</Button>
          <Button variant={destructive ? 'danger' : 'primary'} disabled={pending || disabled} onClick={onConfirm}>{pending ? 'Awaiting server response…' : confirmLabel}</Button></div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
}
