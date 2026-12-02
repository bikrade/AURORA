import { broadcastResponseToMainFrame } from '@azure/msal-browser/redirect-bridge'
import '../styles.css'

void broadcastResponseToMainFrame().catch(() => {
  const status = document.getElementById('sign-in-response')
  if (status) status.textContent = 'Microsoft sign-in could not return to the application. Close this window and retry sign-in from AURORA Connected.'
})
