import type { AuthDriver } from '../../src/auth/types'

export function createAuthDriver(): AuthDriver {
  let signedIn = false
  return {
    async initialize() { return false },
    async signIn() {
      if (sessionStorage.getItem('aurora.test.auth-failure') === 'true') throw new Error('Test-only identity dependency failure.')
      signedIn = true
    },
    async getToken() {
      if (!signedIn) throw new Error('Test-only sign-in required.')
      return 'test-only-access-token'
    },
    async signOut() { signedIn = false },
  }
}
