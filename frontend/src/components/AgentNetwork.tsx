import { useState } from 'react'
import { Background, Controls, ReactFlow } from '@xyflow/react'
import * as Dialog from '@radix-ui/react-dialog'
import { Bot, X } from 'lucide-react'
import '@xyflow/react/dist/style.css'
import { useQuery } from '@tanstack/react-query'
import { api } from '../services/api'
import { Badge, Button } from './ui'
import { useDataMode } from '../hooks/useDataMode'

const roles = [
  { id: 'chief-operating', name: 'Chief Operating Agent', role: 'Coordinates the response', tools: ['Incident context', 'Specialist findings'], x: 235, y: 0 },
  { id: 'supply-chain', name: 'Supply Chain Agent', role: 'Checks stock & demand', tools: ['Inventory', 'Demand forecasts', 'Pending orders'], x: 0, y: 160 },
  { id: 'procurement', name: 'Procurement Agent', role: 'Compares eligible suppliers', tools: ['Approved suppliers', 'Contracts', 'Supplier quotes'], x: 235, y: 160 },
  { id: 'finance', name: 'Finance Agent', role: 'Estimates cost & sales at risk', tools: ['Available budget', 'Financial scenarios', 'Product margins'], x: 470, y: 160 },
]

export function AgentNetwork({ compact = false }: { compact?: boolean }) {
  const { mode } = useDataMode()
  const simulated = mode === 'simulation'
  const [selected, setSelected] = useState<(typeof roles)[number] | null>(null)
  const executions = useQuery({ queryKey: ['executions'], queryFn: api.executions, refetchInterval: simulated ? 1000 : 10000 })
  const incidents = useQuery({ queryKey: ['incidents'], queryFn: api.incidents, refetchInterval: simulated ? 1000 : 5000 })
  const active = incidents.data?.find((item) => ['DETECTED', 'ASSESSING', 'PLANNING'].includes(item.status))
  const completed = executions.data?.filter((item) => item.incident_id === active?.id).length ?? 0
  const activeRole = simulated && active ? roles[Math.min(completed, 3)].id : null
  const nodes = roles.map((role) => {
    const runs = executions.data?.filter((run) => run.agent_id === role.id).length
    const activity = activeRole === role.id ? 'Simulated task running'
      : executions.error ? 'Run history unavailable' : runs === undefined ? 'Loading run history'
        : `${runs} ${simulated ? 'simulated' : 'recorded'} ${runs === 1 ? 'run' : 'runs'}`
    return {
      id: role.id, position: { x: role.x, y: role.y }, draggable: false,
      data: { label: <div className="agent-node"><span className="agent-symbol"><Bot size={19} aria-hidden="true" /></span><strong>{role.name}</strong><small>{role.role}</small><span className="agent-availability">{activity}</span></div> },
    }
  })
  const edges = roles.slice(1).map((role) => ({ id: `chief-${role.id}`, source: roles[0].id, target: role.id, animated: activeRole === role.id }))
  return <><div className={compact ? 'agent-canvas compact' : 'agent-canvas'} aria-label="Four-role operating model">
    <ReactFlow nodes={nodes} edges={edges} fitView fitViewOptions={{ padding: 0.18 }} minZoom={0.4} maxZoom={1.5}
      nodesConnectable={false} nodesDraggable={false} panOnDrag={!compact} zoomOnScroll={false}
      onNodeClick={(_, node) => setSelected(roles.find((role) => role.id === node.id) ?? null)}>
      <Background gap={24} size={1} />{!compact && <Controls showInteractive={false} />}
    </ReactFlow>
  </div>
    <div className="network-caption"><Badge tone={simulated ? 'warning' : 'neutral'}>{simulated ? 'Simulated agent activity' : 'Architecture view'}</Badge><span>{simulated ? 'Run counts show scripted role steps across your saved scenarios, not real model calls or purchases.' : 'Four planned roles. This connected rehearsal does not run live agents.'}</span></div>
    <Dialog.Root open={selected !== null} onOpenChange={(open) => { if (!open) setSelected(null) }}>
      <Dialog.Portal><Dialog.Overlay className="dialog-overlay" /><Dialog.Content className="dialog-content">
        <Dialog.Title>{selected?.name}</Dialog.Title><Dialog.Description>{selected?.role}. {simulated ? 'This demo role uses labeled simulation stubs, not model inference.' : 'This is the intended role contract, not a running cloud agent.'}</Dialog.Description>
        <h3>Permitted evidence tools</h3><ul>{selected?.tools.map((tool) => <li key={tool}>{tool}</li>)}</ul>
        <p className="secondary">No approval, policy modification or transaction permissions.</p>
        <Dialog.Close asChild><Button variant="secondary"><X size={15} />Close</Button></Dialog.Close>
      </Dialog.Content></Dialog.Portal>
    </Dialog.Root>
  </>
}
