import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createAuthDriver } from '../../src/auth/msal-driver'
import { runtimeConfig } from '../fixtures/records'

const msal = vi.hoisted(() => ({
  initialize: vi.fn(), handleRedirectPromise: vi.fn(), getActiveAccount: vi.fn(), getAllAccounts: vi.fn(),
  setActiveAccount: vi.fn(), loginPopup: vi.fn(), acquireTokenSilent: vi.fn(), logoutPopup: vi.fn(),
}))
vi.mock('@azure/msal-browser', () => ({
  PublicClientApplication: class {
    initialize = msal.initialize
    handleRedirectPromise = msal.handleRedirectPromise
    getActiveAccount = msal.getActiveAccount
    getAllAccounts = msal.getAllAccounts
    setActiveAccount = msal.setActiveAccount
    loginPopup = msal.loginPopup
    acquireTokenSilent = msal.acquireTokenSilent
    logoutPopup = msal.logoutPopup
  },
}))

beforeEach(() => {
  vi.clearAllMocks()
  msal.initialize.mockResolvedValue(undefined)
  msal.handleRedirectPromise.mockResolvedValue(null)
  msal.getAllAccounts.mockReturnValue([])
  msal.getActiveAccount.mockReturnValue(null)
})

describe('MSAL delegated identity boundary (library-mocked)', () => {
  it('does not restore an account from a different tenant', async () => {
    const other = { tenantId: '99999999-9999-4999-8999-999999999999' }
    msal.getActiveAccount.mockReturnValue(other)
    msal.getAllAccounts.mockReturnValue([other])
    const driver = createAuthDriver(runtimeConfig)
    expect(await driver.initialize()).toBe(false)
    await expect(driver.getToken()).rejects.toThrow('Sign-in required')
    expect(msal.acquireTokenSilent).not.toHaveBeenCalled()
    expect(msal.setActiveAccount).toHaveBeenLastCalledWith(null)
  })

  it('rejects an unexpected popup tenant and never turns it into a local account', async () => {
    msal.loginPopup.mockResolvedValue({ account: { tenantId: '99999999-9999-4999-8999-999999999999' } })
    await expect(createAuthDriver(runtimeConfig).signIn()).rejects.toThrow('Unexpected tenant')
    expect(msal.setActiveAccount).not.toHaveBeenCalled()
  })

  it('requests only the delegated configured scope and never silently starts interactive sign-in on token failure', async () => {
    const account = { tenantId: runtimeConfig.tenantId }
    msal.getActiveAccount.mockReturnValue(account)
    msal.acquireTokenSilent.mockRejectedValue(new Error('Interaction required'))
    await expect(createAuthDriver(runtimeConfig).getToken()).rejects.toThrow('Interaction required')
    expect(msal.acquireTokenSilent).toHaveBeenCalledWith({ scopes: [runtimeConfig.scope], account })
    expect(msal.loginPopup).not.toHaveBeenCalled()
  })
})
