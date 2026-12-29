import { ArrowRight, Boxes, CircleCheck, Cloud, Eye, KeyRound, LockKeyhole, Network, ShieldCheck, ShoppingBag } from 'lucide-react'
import { useAuth } from '../auth/context'
import { Badge, Button, Card, Failure, Footer, Loading, SimulationLink } from '../ui/Primitives'

const stages = [
  { icon: Eye, name: 'Sense', text: 'Read authoritative inventory and demand.' },
  { icon: Network, name: 'Think & collaborate', text: 'The worker records actual role and model evidence.' },
  { icon: ShieldCheck, name: 'Govern', text: 'Server policy binds approvals to exact parameters.' },
  { icon: Boxes, name: 'Act', text: 'Purchase and receipt remain distinct, audited steps.' },
]

export function Landing() {
  const auth = useAuth()
  return <main id="main-content" className="landing" tabIndex={-1}>
    <section className="landing-intro">
      <div className="inline-actions"><Badge tone="primary">Connected Experience</Badge><span className="eyebrow">The Microsoft Agentic Enterprise Experience</span></div>
      <h1>From disruption to a governed decision.</h1>
      <p className="landing-lead">Your backend. Your identities. Recorded execution.<br className="desktop-break" /> A deliberate next step beyond Simulation.</p>
    </section>
    <div className="landing-grid">
      <Card className="scenario-preview">
        <div className="preview-heading"><span className="feature-icon"><ShoppingBag size={24} aria-hidden="true" /></span><Badge tone="warning">Cloud acceptance required</Badge></div>
        <p className="eyebrow">Six industries · Eighteen governed scenarios</p><h2>Enterprise disruptions, handled on Azure</h2>
        <p className="secondary">Retail, Banking, Manufacturing, Healthcare, Telco and Engineering. Follow operational evidence through Azure services, policy, human review and recovery. All business data is labeled synthetic; model responses are never invented in this application.</p>
        <ol className="stage-list">{stages.map(({ icon: Icon, name, text }, index) => <li key={name}>
          <span className="stage-icon"><Icon size={18} aria-hidden="true" /></span><div><h3><span className="stage-number">0{index + 1}</span>{name}</h3><p>{text}</p></div>
        </li>)}</ol>
        <div className="scope-note"><CircleCheck size={16} aria-hidden="true" /><span>L1 observation · L2 advisory · L3 human approval · L4 within USD 5,000</span></div>
      </Card>
      <div className="stack">
        <Card className="sign-in-card">
          <span className="feature-icon"><KeyRound size={23} aria-hidden="true" /></span><h2>Connect your workspace</h2>
          <p className="secondary">Use your organization’s Microsoft identity. API authorization and financial authority remain on the server.</p>
          {auth.configPending ? <Loading>Checking this deployment’s public sign-in configuration…</Loading> : <>
            {auth.configError && <Failure title="Sign-in unavailable" error={auth.configError} />}
            {auth.error && <Failure title="Authentication unavailable" error={auth.error} />}
            <Button className="full-width" disabled={!auth.available || auth.busy} onClick={() => { void auth.signIn() }}>
              <LockKeyhole size={16} aria-hidden="true" />{auth.busy ? 'Signing in with Microsoft…' : 'Sign in with Microsoft'}<ArrowRight size={16} aria-hidden="true" />
            </Button>
            {auth.configError && <Button variant="ghost" className="full-width" onClick={auth.retryConfig}>Retry deployment configuration</Button>}
          </>}
          <p className="fine-print"><Cloud size={14} aria-hidden="true" />A configured host is not proof of working SQL, inference or cloud acceptance. Actual checks appear after sign-in.</p>
        </Card>
        <Card title="Prefer the independent experience?">
          <p className="secondary">The original public Simulation remains separate. Opening it transfers no Connected data, query, event or transaction.</p>
          <SimulationLink />
          <p className="fine-print">No automatic failover. No command is replayed.</p>
        </Card>
      </div>
    </div>
    <div className="boundary-strip"><ShieldCheck size={18} aria-hidden="true" /><p>Connected scope: <strong>six industries, synthetic data.</strong> No payment, clinical, filing, production or live supplier system is contacted. No reset or cloud-seed controls are exposed here.</p></div>
    <Footer />
  </main>
}
