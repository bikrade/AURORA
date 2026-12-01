import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { ArrowDownAZ, ChevronLeft, ChevronRight, Search } from 'lucide-react'
import { label, money, number, timestamp } from '../lib/format'
import { Badge, Button, Card, EmptyState, ErrorState, Loading, PageHeader } from '../components/ui'
import { useDataMode } from '../hooks/useDataMode'

const collections = ['products', 'suppliers', 'warehouses', 'stores', 'inventory', 'sales', 'purchase-orders', 'budgets', 'quotes', 'policies', 'contracts', 'audit', 'outbox']

export function EnterprisePage() {
  const { api, industry, mode } = useDataMode()
  const simulated = mode === 'simulation'
  const operations = simulated && industry.terms.impact !== 'sales'
  const availableCollections = operations ? collections.filter((item) => item !== 'stores' && item !== 'sales') : collections
  const collectionTitles: Record<string, string> = operations ? {
    products: 'Operational assets', warehouses: 'Sites',
    inventory: industry.terms.buffer === 'capacity' ? 'Available capacity' : 'On-hand supplies',
    ...(industry.terms.action === 'mitigation' && { 'purchase-orders': 'Mitigations', quotes: 'Runbooks' }),
  } : {}
  const collectionTitle = (item: string) => collectionTitles[item] ?? label(item.replaceAll('-', ' '))
  const health = useQuery({ queryKey: ['health'], queryFn: api.health })
  const [params, setParams] = useSearchParams()
  const requestedResource = params.get('resource')
  const resource = requestedResource && availableCollections.includes(requestedResource) ? requestedResource : 'products'
  const page = Math.max(1, Number(params.get('page')) || 1)
  const q = params.get('q') ?? ''
  const queryParams = new URLSearchParams({ page: String(page), page_size: '20', q, direction: params.get('direction') === 'desc' ? 'desc' : 'asc' })
  const query = useQuery({ queryKey: ['enterprise', resource, queryParams.toString()], queryFn: () => api.enterprise(resource, queryParams) })
  const update = (values: Record<string, string>) => setParams((old) => { const next = new URLSearchParams(old); Object.entries(values).forEach(([key, value]) => next.set(key, value)); return next })
  const columns = query.data?.items[0] ? Object.keys(query.data.items[0]).filter((column) =>
    !['digest', 'payload', 'schema_version'].includes(column) && !(operations && resource === 'products' && column === 'price_cents')) : []
  return <>
    <PageHeader eyebrow={simulated ? `AURORA ${industry.name}` : 'Grounded in enterprise data'} title="Enterprise Data" description="Explore the records behind every analysis, decision and transaction." />
    <div className="explorer-toolbar">
      <label className="select-field">Collection<select name="collection" value={resource} onChange={(event) => update({ resource: event.target.value, page: '1', q: '' })}>{availableCollections.map((item) => <option key={item} value={item}>{collectionTitle(item)}</option>)}</select></label>
      <form className="search-field" onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget); update({ q: String(data.get('q') ?? ''), page: '1' }) }} key={`${resource}-${q}`}>
        <label className="sr-only" htmlFor="enterprise-search">Search enterprise records</label><Search size={17} aria-hidden="true" /><input id="enterprise-search" name="q" defaultValue={q} placeholder="Search names, IDs or categories..." autoComplete="off" /><Button variant="secondary" type="submit">Search</Button>
      </form>
      <Button variant="secondary" onClick={() => update({ direction: params.get('direction') === 'desc' ? 'asc' : 'desc' })}><ArrowDownAZ size={16} />{params.get('direction') === 'desc' ? 'ID Descending' : 'ID Ascending'}</Button>
    </div>
    <Card title={collectionTitle(resource)} note={<Badge>{simulated ? 'Simulation stubs' : `${health.data?.data ?? 'Backend'} records`}</Badge>}>
      {query.isPending ? <Loading /> : query.error ? <ErrorState error={query.error} retry={() => void query.refetch()} /> : query.data.items.length === 0 ? <EmptyState title="No matching records">Try a different search or collection.</EmptyState> :
        <div className="table-scroll"><table><thead><tr>{columns.map((column) => <th key={column}>{label(column).replace(' cents', ' (USD)').replace(' bps', ' (bps)')}</th>)}</tr></thead>
          <tbody>{query.data.items.map((row, index) => <tr key={String(row.id ?? index)}>{columns.map((column) => {
            const value = row[column]
            const content = value === null ? '-' : typeof value === 'boolean' ? value ? 'Yes' : 'No'
              : column.endsWith('_cents') && typeof value === 'number' ? money(value)
                : column.endsWith('_at') && typeof value === 'string' ? timestamp(value)
                  : typeof value === 'object' ? JSON.stringify(value) : String(value)
            return <td key={column} className={column === 'id' || column.endsWith('_id') ? 'mono' : ''}>{content}</td>
          })}</tr>)}</tbody></table></div>}
      {query.data && <div className="pagination"><span>{number(query.data.total)} records · Page {page} of {Math.max(1, Math.ceil(query.data.total / 20))}</span><div><Button variant="secondary" aria-label="Previous page" disabled={page === 1 || query.isFetching} onClick={() => update({ page: String(page - 1) })}><ChevronLeft size={16} /></Button><Button variant="secondary" aria-label="Next page" disabled={page * 20 >= query.data.total || query.isFetching} onClick={() => update({ page: String(page + 1) })}><ChevronRight size={16} /></Button></div></div>}
    </Card>
  </>
}
