import { describe, expect, test } from 'claude-code/testing'

import { type Federation, githubIdentityToken, readFederation, withAccessToken, withRetries } from '../evals/sign-in.js'

const env = {
  ANTHROPIC_FEDERATION_RULE_ID: 'fdrl_test',
  ANTHROPIC_ORGANIZATION_ID: 'org-test',
  ANTHROPIC_SERVICE_ACCOUNT_ID: 'svac_test',
  ANTHROPIC_WORKSPACE_ID: 'wrkspc_test',
  ACTIONS_ID_TOKEN_REQUEST_URL: 'https://github.test/token?api-version=2',
  ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'request-test',
}

/** The message of the error `run` ends with, or "none". */
const failure = async (run: () => Promise<unknown>): Promise<string> => {
  try {
    await run()
    return 'none'
  } catch (error) {
    return (error as Error).message
  }
}

describe('readFederation', () => {
  test('is off when the rule is not set, so a run with a key needs nothing else', () => {
    expect(readFederation({})).toBeUndefined()
  })

  test('names every variable that is missing or empty', () => {
    expect(() => readFederation({ ...env, ANTHROPIC_WORKSPACE_ID: '', ACTIONS_ID_TOKEN_REQUEST_URL: undefined })).toThrow(
      'ANTHROPIC_WORKSPACE_ID, ACTIONS_ID_TOKEN_REQUEST_URL.',
    )
  })

  test('treats an empty rule as missing, not as off: that is what an unset GitHub variable passes', () => {
    expect(() => readFederation({ ...env, ANTHROPIC_FEDERATION_RULE_ID: '' })).toThrow('ANTHROPIC_FEDERATION_RULE_ID.')
  })
})

describe('githubIdentityToken', () => {
  const reply = (status: number, body: unknown) => async () => ({ status, headers: {}, text: JSON.stringify(body) })

  test('fails on an error status or an empty reply, without quoting the request token', async () => {
    const federation = readFederation(env) as Federation
    expect(await failure(githubIdentityToken(reply(403, {}), federation))).toBe('GitHub gave no identity token: status 403')
    expect(await failure(githubIdentityToken(reply(200, {}), federation))).toBe('GitHub gave no identity token: empty reply')
  })
})

describe('withRetries', () => {
  /** Fails with each status in turn, then succeeds; returns the outcome and the waits. */
  const run = async (statuses: Array<number | null>) => {
    const slept: number[] = []
    let calls = 0
    const exchange = async () => {
      const statusCode = statuses[calls++]
      if (statusCode !== undefined) throw Object.assign(new Error('body with identity-1'), { statusCode, requestId: 'req_1' })
      return 'token'
    }
    const outcome = await failure(
      withRetries(exchange, async ms => {
        slept.push(ms)
      }),
    )
    return { outcome, slept, calls }
  }

  test('asks again after a dropped connection, a server error or a rate limit', async () => {
    expect(await run([null, 503])).toEqual({ outcome: 'none', slept: [1000, 2000], calls: 3 })
    expect(await run([429])).toEqual({ outcome: 'none', slept: [1000], calls: 2 })
  })

  test('gives up after three tries, and at once when the exchange is refused, without quoting the reply', async () => {
    const refused = (status: number) =>
      `The Claude API refused the sign-in: status ${status}, request req_1. The reason is in the authentication history at platform.claude.com/keys/workload-identity.`
    expect(await run([503, 503, 503])).toEqual({ outcome: refused(503), slept: [1000, 2000], calls: 3 })
    expect(await run([401])).toEqual({ outcome: refused(401), slept: [], calls: 1 })
  })
})

describe('withAccessToken', () => {
  test('replaces the key header and keeps the rest of the request', async () => {
    const seen: unknown[] = []
    const fetch = withAccessToken(
      async (url, init) => {
        seen.push({ url, init })
        return { status: 200, headers: {}, text: '' }
      },
      async () => 'access-test',
    )
    await fetch('https://api.test', { method: 'POST', headers: { 'x-api-key': '', 'anthropic-version': 'v' }, body: '{}' })
    expect(seen).toEqual([
      {
        url: 'https://api.test',
        init: {
          method: 'POST',
          headers: { 'anthropic-version': 'v', authorization: 'Bearer access-test', 'anthropic-beta': 'oauth-2025-04-20' },
          body: '{}',
        },
      },
    ])
  })
})
