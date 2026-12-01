import * as Dialog from '@radix-ui/react-dialog'
import { ArrowUpRight, X } from 'lucide-react'
import type { ReactNode } from 'react'
import { Badge, Button } from '../../../components/ui'
import { serviceIcon } from '../artwork-model'
import { industryRoleName, serviceExample, type GalleryContext } from '../context'
import { getService, isServiceId, verificationDate } from '../services'
import type { Node } from '../types'

export function ServiceDetailsDrawer({ node, context, themeAction, onClose, restoreFocus }: {
  node?: Node; context: GalleryContext; themeAction: ReactNode; onClose: () => void; restoreFocus: () => void
}) {
  const service = node && getService(node.service)
  const icon = node && serviceIcon(node)
  const capabilities = node?.bullets.length ? node.bullets : service?.capabilities
  const contextualRole = node && industryRoleName(node.id, context)
  return <Dialog.Root open={!!node} onOpenChange={(open) => { if (!open) onClose() }}>
    <Dialog.Portal>
      <Dialog.Overlay className="dialog-overlay arch-drawer-overlay" />
      {node && service && icon && <Dialog.Content className="arch-drawer"
        onCloseAutoFocus={(event) => { event.preventDefault(); restoreFocus() }}>
        <header className="arch-drawer-header">
          <div className="arch-service-icon" data-tone={service.category}>
            {icon.src ? <img src={icon.src} width={30} height={30} alt="" /> : <icon.Icon size={25} aria-hidden="true" />}
          </div>
          <div className="arch-view-tools">
            {themeAction}
            <Dialog.Close asChild><Button variant="ghost" aria-label="Close service details"><X size={20} aria-hidden="true" /></Button></Dialog.Close>
          </div>
        </header>
        <p className="eyebrow">Capability details</p>
        <Dialog.Title className="arch-drawer-title">{contextualRole ?? node.label}</Dialog.Title>
        {contextualRole && contextualRole !== node.label ? <p className="secondary">Reference diagram: {node.label}</p>
          : node.label !== service.name && node.service !== 'role' && <p className="secondary">{service.name}</p>}
        <Dialog.Description className="secondary">{service.value}</Dialog.Description>
        <dl className="arch-service-status">
          <div><dt>AURORA implementation</dt><dd><Badge tone="teal">{service.status}</Badge></dd></div>
          <div><dt>Product maturity</dt><dd><Badge tone={service.maturity === 'Preview' ? 'warning' : 'neutral'}>{service.maturity}</Badge></dd></div>
        </dl>
        {service.caveat && <p className="arch-caveat">{service.caveat}</p>}
        <section><h3>Role in the target design</h3><p>{node.subtext}. The diagram does not activate this capability.</p></section>
        {capabilities && <section><h3>Primary capabilities</h3><ul>{capabilities.map((value) => <li key={value}>{value}</li>)}</ul></section>}
        <section><h3>{context.industry?.name ?? 'Enterprise'} example</h3><p>{serviceExample(node.service, context)}</p></section>
        {service.related && <section><h3>Works with</h3><ul className="arch-related">{service.related.filter(isServiceId).map((id) => <li key={id}><Badge>{getService(id).name}</Badge></li>)}</ul></section>}
        <a className="button button-secondary" href={service.docs} target="_blank" rel="noreferrer">Official documentation <ArrowUpRight size={15} aria-hidden="true" /></a>
        <p className="arch-verified-date">Reference review: <time dateTime={verificationDate}>{new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(verificationDate))}</time></p>
      </Dialog.Content>}
    </Dialog.Portal>
  </Dialog.Root>
}
