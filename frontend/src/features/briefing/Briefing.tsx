import { useEffect } from 'react'
import { ArrowDown, ArrowLeft, ArrowRight, Brain, Cloud, Database, Globe, Layers3, Moon, ShieldCheck, Sun, type LucideIcon } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { AppFooter, Badge, Button, Card, PageHeader } from '../../components/ui'
import { useDataMode } from '../../hooks/useDataMode'
import { simulationAutonomyLabel } from '../../services/simulation-autonomy'
import { briefingActs, briefingPath, readBriefingAct, type BriefingAct } from './context'
import './briefing.css'

const acts = {
  '1': {
    numeral: 'I', icon: Globe, tone: 'primary',
    title: 'Imagine the autonomous enterprise',
    topics: 'Six industries · Eighteen scenarios · Four autonomy levels',
    cue: 'Ask the audience which business disruption they face and how much authority they would delegate.',
  },
  '2': {
    numeral: 'II', icon: Brain, tone: 'violet',
    title: 'Watch intelligence at work',
    topics: 'Agent collaboration · Native harness · Business outcomes',
    cue: 'Follow the signal, the specialist handoffs, the recommendation and the outcome. Read the key takeaway before opening evidence.',
  },
  '3': {
    numeral: 'III', icon: Database, tone: 'teal',
    title: 'Discover the enterprise data advantage',
    topics: 'Fabric · OneLake · Mirroring · Fabric IQ · Foundry IQ',
    cue: 'Start with the record behind the decision. Then explain how the reference architecture adds analytical and knowledge context without creating another write path.',
  },
  '4': {
    numeral: 'IV', icon: ShieldCheck, tone: 'success',
    title: 'Understand governed autonomy',
    topics: 'Agent 365 · Entra Agent ID · AI Gateway · Human oversight',
    cue: 'Show who is allowed to act and where the workflow stops. Try a high-value L3 run to show a decision a human must make.',
  },
  '5': {
    numeral: 'V', icon: Layers3, tone: 'warning',
    title: 'Explore the Microsoft platform',
    topics: 'Architecture Gallery · Security · Azure · GitHub Copilot',
    cue: 'Use the ecosystem diagram to connect the business result to the Microsoft platform. Explain only the layers relevant to the customer.',
  },
  '6': {
    numeral: 'VI', icon: Cloud, tone: 'primary',
    title: 'See the real technology in action',
    topics: 'Cloud resources · Foundry traces · Fabric replication · Agent registry',
    cue: 'Close with evidence. Present only deployments, traces, replication and registrations you have verified. If cloud is unavailable, show what the local rehearsal can prove.',
  },
} satisfies Record<BriefingAct, { numeral: string; icon: LucideIcon; tone: string; title: string; topics: string; cue: string }>

function ActActions({ act, incidentId }: { act: BriefingAct; incidentId?: string }) {
  const { mode, industry, industryId, simulationLevel } = useDataMode()
  const incident = incidentId ? `/incidents/${encodeURIComponent(incidentId)}` : undefined
  const origin = { briefingAct: act, industryPreview: mode ? undefined : industryId }
  switch (act) {
    case '1':
      return <>
        <p>Choose an industry and a business problem. In Simulation, compare the same scenario from observation through bounded action without connecting to Azure.</p>
        {mode && <p className="secondary">Current workspace: {industry.name}{mode === 'simulation' && ` · Next run: ${simulationAutonomyLabel(simulationLevel)}`}</p>}
        <div className="briefing-actions"><Link className="button button-default" to={mode ? '/simulator' : '/'}>{mode ? 'Choose a business scenario' : 'Choose an industry'}<ArrowRight size={16} aria-hidden="true" /></Link></div>
      </>
    case '2':
      return <>
        <p>{mode === 'simulation' ? 'Follow the scripted roles and their evidence in the browser. The agent activity, tools and outcomes are simulated.'
          : mode === 'connected' ? 'Follow the human-led Retail incident and the records produced by the local API. The rehearsal does not call live agents.'
            : 'Launch a Simulation to watch scripted agent handoffs, or check the backend to run the human-led Retail rehearsal.'}</p>
        <p className="secondary">The Microsoft Agent Framework Harness and live Foundry agents are part of the target design, not proof of inference in this demo.</p>
        <div className="briefing-actions">
          <Link className="button button-default" to={incident ?? (mode ? '/simulator' : '/')}>{incident ? 'Return to this incident' : mode ? 'Run a business scenario' : 'Choose a demo experience'}<ArrowRight size={16} aria-hidden="true" /></Link>
          {incident && <Link className="button button-secondary" to={`${incident}?view=technology`}>Open Technology Lens</Link>}
        </div>
      </>
    case '3':
      return <>
        <p>Connect the decision to its stock, capacity or cost records. In the reference architecture, OneLake unifies analytical data, Fabric IQ adds business context and Foundry IQ retrieves authorized knowledge.</p>
        <p className="secondary">This build shows browser fixtures or local operational records. Fabric replication and IQ retrieval are reference capabilities, not live connections.</p>
        <div className="briefing-actions">
          {mode && <Link className="button button-default" to="/enterprise">Open Enterprise Data<ArrowRight size={16} aria-hidden="true" /></Link>}
          <Link className={`button ${mode ? 'button-secondary' : 'button-default'}`} to="/architecture/fabric-onelake" state={origin}>Explore Fabric &amp; OneLake</Link>
          <Link className="button button-secondary" to="/architecture/microsoft-iq" state={origin}>Explore Microsoft IQ</Link>
        </div>
      </>
    case '4':
      return <>
        <p>Show how policy separates a recommendation from authority to act. In Simulation, L3 requires a human decision and L4 stops above $5,000. The local Retail backend also checks the bound approval and revalidates the purchase.</p>
        <p className="secondary">Agent 365, Entra Agent ID and AI Gateway illustrate additional controls. The approval record is not proof of a tenant registration.</p>
        <div className="briefing-actions">
          {mode && <Link className="button button-default" to="/approvals">Open Approval Centre<ArrowRight size={16} aria-hidden="true" /></Link>}
          {incident && <Link className="button button-secondary" to={incident}>Return to this incident</Link>}
          <Link className={`button ${mode ? 'button-secondary' : 'button-default'}`} to="/architecture/agent-365" state={origin}>Explore Agent 365</Link>
          <Link className="button button-secondary" to="/architecture/governed-connectivity" state={origin}>Explore AI Gateway &amp; MCP</Link>
        </div>
      </>
    case '5':
      return <>
        <p>Make the Microsoft platform visible: agent development with GitHub Copilot, runtime on Azure, data and reasoning, security and governance.</p>
        <p className="secondary">Use the fixed reference diagrams in the selected theme. Open presentation controls for zoom, full screen and guided highlights.</p>
        <div className="briefing-actions">
          <Link className="button button-default" to="/architecture/presentation" state={origin}>Open architecture presentation<ArrowRight size={16} aria-hidden="true" /></Link>
          <Link className="button button-secondary" to="/architecture/zero-trust-security" state={origin}>Explore Zero Trust</Link>
          <Link className="button button-secondary" to="/architecture/github-devsecops" state={origin}>Explore GitHub &amp; DevSecOps</Link>
        </div>
      </>
    case '6':
      return <>
        <div className="briefing-proof"><Badge tone="warning">Live cloud evidence is not available</Badge>
          <p>Azure workloads, Foundry traces, Fabric replication and agent registry entries are not verified in this build.</p>
          <p className="secondary">Connected Readiness can check the local backend and Retail baseline. Simulation stays offline unless you explicitly leave it to check the API.</p>
        </div>
        <div className="briefing-actions">
          <Link className="button button-default" to="/readiness">Check connected readiness<ArrowRight size={16} aria-hidden="true" /></Link>
          {incident && <Link className="button button-secondary" to={`${incident}?view=evidence`}>Inspect recorded incident evidence</Link>}
          <Link className="button button-secondary" to="/architecture?tab=current" state={origin}>See Current Implementation</Link>
        </div>
      </>
  }
}

export default function Briefing({ light, onToggleTheme }: { light: boolean; onToggleTheme: () => void }) {
  const { briefing, setBriefing, mode } = useDataMode()
  const [params] = useSearchParams()
  const act = readBriefingAct(params.get('act')) ?? briefing?.act ?? '1'
  const incidentId = mode ? briefing?.incidentId : undefined
  const index = briefingActs.indexOf(act)
  const { title, numeral, tone, cue } = acts[act]
  useEffect(() => {
    setBriefing({ act, incidentId })
  }, [act, incidentId, setBriefing])

  const content = <>
    <PageHeader eyebrow="Executive Briefing Centre · AURORA 2.0" title="The ultimate EBC demonstration"
      description="Tell the story in six acts. Move from a business decision to the Microsoft platform and the evidence you can verify."
      action={<Badge tone={mode === 'simulation' ? 'warning' : 'neutral'}>{mode === 'simulation' ? 'Simulation' : mode === 'connected' ? 'Local Retail rehearsal' : 'No workspace selected'}</Badge>} />
    <div className="briefing-layout">
      <nav className="briefing-rail" aria-label="Six-act briefing">
        <ol>{briefingActs.map((id) => {
          const { icon: Icon, numeral, tone, title, topics } = acts[id]
          return <li key={id}>
            <Link to={briefingPath(id)} className="briefing-step" data-tone={tone} aria-current={id === act ? 'step' : undefined}>
              <span className="briefing-icon"><Icon size={20} aria-hidden="true" /></span>
              <span><span className="eyebrow">Act {numeral}</span><strong>{title}</strong><small>{topics}</small></span>
            </Link>
            {id !== '6' && <ArrowDown className="briefing-arrow" size={14} aria-hidden="true" />}
          </li>
        })}</ol>
      </nav>
      <div className="briefing-detail">
        <Card className="briefing-act">
          <div className="briefing-act-heading" data-tone={tone}><p className="eyebrow">Act {numeral}</p><Badge>Act {index + 1} of {briefingActs.length}</Badge></div>
          <h2>{title}</h2>
          <ActActions act={act} incidentId={incidentId} />
          <details className="platform-details"><summary>Presenter cue</summary><p className="secondary">{cue}</p></details>
        </Card>
        <div className="briefing-controls" aria-label="Briefing navigation">
          {index > 0 && <Link className="button button-secondary" to={briefingPath(briefingActs[index - 1])}><ArrowLeft size={16} aria-hidden="true" />Previous act</Link>}
          {index < briefingActs.length - 1 && <Link className="button button-default" to={briefingPath(briefingActs[index + 1])}>Next act<ArrowRight size={16} aria-hidden="true" /></Link>}
          {act === '6' && <Link className="button button-secondary" to={briefingPath('1')}>Restart briefing</Link>}
        </div>
      </div>
    </div>
  </>
  if (mode) return content
  return <main className="mode-picker briefing-guest">
    <header className="briefing-guest-header">
      <Link className="back-link" to="/"><ArrowLeft size={16} aria-hidden="true" />Back to industry selection</Link>
      <Button variant="ghost" aria-label={light ? 'Switch to dark theme' : 'Switch to light theme'} onClick={onToggleTheme}>{light ? <Moon size={18} aria-hidden="true" /> : <Sun size={18} aria-hidden="true" />}</Button>
    </header>
    {content}
    <AppFooter note="No services are activated by the briefing." />
  </main>
}
