import { Link } from 'react-router-dom'

export function Brand() {
  return <Link className="brand" to="/" aria-label="AURORA Connected home">
    <svg viewBox="0 0 40 40" width="36" height="36" aria-hidden="true" fill="none">
      <circle cx="20" cy="20" r="13" stroke="currentColor" strokeWidth="1.5" />
      <ellipse cx="20" cy="20" rx="7" ry="17" transform="rotate(42 20 20)" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="20" cy="20" r="3" fill="currentColor" /><circle cx="30" cy="11" r="3" fill="currentColor" />
      <circle cx="10" cy="29" r="2" fill="currentColor" />
    </svg>
    <span className="brand-wordmark">AURORA<small>CONNECTED EXPERIENCE</small></span>
  </Link>
}
