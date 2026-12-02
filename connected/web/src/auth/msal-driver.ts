import { PublicClientApplication } from '@azure/msal-browser'
import type { RuntimeConfig } from '../contracts/runtime'
import type { AuthDriver } from './types'

export function createAuthDriver(config: RuntimeConfig): AuthDriver {
  const client = new PublicClientApplication({
    auth: {
      clientId: config.clientId,
      authority: `https://login.microsoftonline.com/${config.tenantId}`,
      redirectUri: `${window.location.origin}/redirect.html`,
      postLogoutRedirectUri: `${window.location.origin}/redirect.html`,
    },
    cache: { cacheLocation: 'memoryStorage' },
    system: { loggerOptions: { piiLoggingEnabled: false } },
  })
  const scopes = [config.scope]
  return {
    async initialize() {
      await client.initialize()
      await client.handleRedirectPromise({ navigateToLoginRequestUrl: false })
      const active = client.getActiveAccount()
      const account = active?.tenantId.toLowerCase() === config.tenantId ? active :
        client.getAllAccounts().find((candidate) => candidate.tenantId.toLowerCase() === config.tenantId)
      client.setActiveAccount(account ?? null)
      return Boolean(account)
    },
    async signIn() {
      const result = await client.loginPopup({ scopes, prompt: 'select_account' })
      if (result.account.tenantId.toLowerCase() !== config.tenantId) throw new Error('Unexpected tenant.')
      client.setActiveAccount(result.account)
    },
    async getToken() {
      const account = client.getActiveAccount()
      if (!account || account.tenantId.toLowerCase() !== config.tenantId) throw new Error('Sign-in required.')
      const result = await client.acquireTokenSilent({ scopes, account })
      if (!result.accessToken) throw new Error('No API access token.')
      return result.accessToken
    },
    async signOut() {
      await client.logoutPopup({ account: client.getActiveAccount(), mainWindowRedirectUri: `${window.location.origin}/` })
      client.setActiveAccount(null)
    },
  }
}
