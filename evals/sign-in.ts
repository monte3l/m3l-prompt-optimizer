// How a live eval signs in to the Claude API when there is no API key: Workload Identity Federation from a
// GitHub Actions job. GitHub's identity token lasts about 5 minutes and can be exchanged once, and the access
// token it buys lasts about 10, so a long run needs a new pair every few minutes. The official SDK does the
// exchange and decides when to renew (evals/harness.mjs wires it in). This file holds the parts around it.

type Env = Record<string, string | undefined>
type Reply = { status: number; headers: Record<string, string>; text: string }
type Init = { method?: string; headers?: Record<string, string>; body?: string }
type Fetch = (url: string, init: Init) => Promise<Reply>

export type Federation = {
  federationRuleId: string
  organizationId: string
  serviceAccountId: string
  workspaceId: string
  requestUrl: string
  requestToken: string
}

/** The audience the federation rule expects in GitHub's identity token. */
export const AUDIENCE = 'https://api.anthropic.com'

/** The `anthropic-beta` value the SDK sends with every request that carries an access token. */
export const OAUTH_BETA = 'oauth-2025-04-20'

const VARIABLES = {
  federationRuleId: 'ANTHROPIC_FEDERATION_RULE_ID',
  organizationId: 'ANTHROPIC_ORGANIZATION_ID',
  serviceAccountId: 'ANTHROPIC_SERVICE_ACCOUNT_ID',
  workspaceId: 'ANTHROPIC_WORKSPACE_ID',
  // GitHub sets these two in a job that has `id-token: write`.
  requestUrl: 'ACTIONS_ID_TOKEN_REQUEST_URL',
  requestToken: 'ACTIONS_ID_TOKEN_REQUEST_TOKEN',
} as const

/**
 * The federation settings, or undefined when this run does not use federation. The rule's variable decides,
 * even when it is empty: eval.yml always passes it, and an environment without the variable passes "".
 */
export const readFederation = (env: Env): Federation | undefined => {
  if (env[VARIABLES.federationRuleId] === undefined) return undefined
  const missing = Object.values(VARIABLES).filter(name => (env[name] ?? '') === '')
  if (missing.length > 0) throw new Error(`Signing in without a key needs these variables: ${missing.join(', ')}.`)
  return Object.fromEntries(Object.entries(VARIABLES).map(([key, name]) => [key, env[name]])) as Federation
}

/** Asks GitHub for a new identity token on every call, because each one can be exchanged only once. */
export const githubIdentityToken =
  (fetch: Fetch, { requestUrl, requestToken }: Federation) =>
  async (): Promise<string> => {
    const url = new URL(requestUrl)
    url.searchParams.set('audience', AUDIENCE)
    const res = await fetch(url.href, { headers: { authorization: `Bearer ${requestToken}` } })
    if (res.status !== 200) throw new Error(`GitHub gave no identity token: status ${res.status}`)
    const { value } = JSON.parse(res.text) as { value?: unknown }
    if (typeof value !== 'string' || value === '') throw new Error('GitHub gave no identity token: empty reply')
    return value
  }

type ExchangeError = { statusCode?: number | null; requestId?: string | null }

/** An error for the log: the status and request id only, because a reply body could quote the token it was sent. */
const refusal = (status: number, requestId: string | null | undefined): Error =>
  new Error(
    `The Claude API refused the sign-in: status ${status}, request ${requestId ?? 'unknown'}. ` +
      'The reason is in the authentication history at platform.claude.com/keys/workload-identity.',
  )

/**
 * Tries a whole exchange up to three times, so one dropped connection does not cost a verdict. Each try starts
 * from a new identity token. A 4xx from the token endpoint is a refusal that asking again cannot change.
 */
export const withRetries =
  <T>(exchange: () => Promise<T>, sleep: (ms: number) => Promise<void>) =>
  async (): Promise<T> => {
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await exchange()
      } catch (error) {
        const { statusCode, requestId } = error as ExchangeError
        const status = statusCode ?? 0
        const isRefused = status >= 400 && status < 500 && status !== 429
        if (isRefused || attempt === 2) throw status === 0 ? error : refusal(status, requestId)
        await sleep(1000 * 2 ** attempt)
      }
    }
  }

/** Sends each request with the current access token in place of the API key header. */
export const withAccessToken =
  (fetch: Fetch, getToken: () => Promise<string>): Fetch =>
  async (url, init) => {
    const { 'x-api-key': _unused, ...headers } = init.headers ?? {}
    return fetch(url, { ...init, headers: { ...headers, authorization: `Bearer ${await getToken()}`, 'anthropic-beta': OAUTH_BETA } })
  }
