// The live eval's sign-in (evals/sign-in.ts, wired in evals/harness.mjs) with the pinned SDK, against a stand-in
// for GitHub's token endpoint and the Claude API. The stand-in holds the documented limits: an identity token
// lasts 5 minutes and is exchanged once, an access token lasts the smaller of the rule's lifetime and twice what
// is left of the identity token, and a call with an expired access token gets a 401. Every token is made up.
// Run with `node --test`, because the engine's test runner refuses `node:` imports.
import assert from 'node:assert/strict'
import { afterEach, beforeEach, mock, test } from 'node:test'

import { createJudge, createSignIn } from '../../evals/harness.mjs'

const MINUTE = 60_000
const RULE_LIFETIME = 10 * MINUTE
const realFetch = globalThis.fetch

const env = {
  ANTHROPIC_FEDERATION_RULE_ID: 'fdrl_test',
  ANTHROPIC_ORGANIZATION_ID: 'org-test',
  ANTHROPIC_SERVICE_ACCOUNT_ID: 'svac_test',
  ANTHROPIC_WORKSPACE_ID: 'wrkspc_test',
  ACTIONS_ID_TOKEN_REQUEST_URL: 'https://github.test/token?api-version=2',
  ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'request-test',
}

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

/** Replaces the global fetch. `fail` may answer a request itself, to play an outage or a refusal. */
const standIn = (fail = () => undefined) => {
  const seen = { identity: 0, exchanges: 0, calls: 0, rejected: 0, bodies: [], headers: [] }
  const identities = new Map()
  const accesses = new Map()
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(input)
    const headers = new Headers(init.headers)
    const answer = fail(url, seen)
    if (answer !== undefined) return answer
    if (url.hostname === 'github.test') {
      assert.equal(headers.get('authorization'), 'Bearer request-test')
      assert.equal(url.searchParams.get('audience'), 'https://api.anthropic.com')
      assert.equal(url.searchParams.get('api-version'), '2')
      const value = `identity-${(seen.identity += 1)}`
      identities.set(value, Date.now() + 5 * MINUTE)
      return json(200, { value })
    }
    assert.equal(url.origin, 'https://api.anthropic.com')
    if (url.pathname === '/v1/oauth/token') {
      const body = JSON.parse(init.body)
      seen.bodies.push(body)
      const left = (identities.get(body.assertion) ?? 0) - Date.now()
      identities.delete(body.assertion)
      if (left <= 0) return json(401, { error: { type: 'authentication_error', message: 'Authentication failed' } })
      const lifetime = Math.min(RULE_LIFETIME, 2 * left)
      const access = `access-${(seen.exchanges += 1)}`
      accesses.set(access, Date.now() + lifetime)
      return json(200, { access_token: access, token_type: 'Bearer', expires_in: Math.floor(lifetime / 1000) })
    }
    seen.calls += 1
    seen.headers.push(headers)
    const access = headers.get('authorization')?.replace('Bearer ', '')
    if ((accesses.get(access) ?? 0) <= Date.now()) {
      seen.rejected += 1
      return json(401, { error: { type: 'authentication_error' } })
    }
    return json(200, { ok: true })
  }
  return seen
}

const call = api => api.fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'x-api-key': '' }, body: '{}' })

beforeEach(() => mock.timers.enable({ apis: ['Date'], now: 1_800_000_000_000 }))
afterEach(() => {
  mock.timers.reset()
  globalThis.fetch = realFetch
})

test('a three-hour run with parallel calls renews on time and never sends an expired token', async () => {
  const seen = standIn()
  const { api } = await createSignIn(env)
  for (let elapsed = 0; elapsed < 180 * MINUTE; elapsed += 20_000) {
    const replies = await Promise.all([call(api), call(api), call(api), call(api)])
    assert.deepEqual(
      replies.map(r => r.status),
      [200, 200, 200, 200],
    )
    mock.timers.tick(20_000)
  }
  assert.equal(seen.calls, 2160)
  assert.equal(seen.rejected, 0)
  // One exchange every 8 to 9 minutes, never one per call, each with an identity token of its own.
  assert.ok(seen.exchanges >= 20 && seen.exchanges <= 23, `${seen.exchanges} exchanges`)
  assert.equal(new Set(seen.bodies.map(b => b.assertion)).size, seen.bodies.length)
})

test('a gap longer than the token lifetime renews before the next call', async () => {
  const seen = standIn()
  const { api } = await createSignIn(env)
  await call(api)
  mock.timers.tick(60 * MINUTE)
  const replies = await Promise.all([call(api), call(api), call(api)])
  assert.ok(replies.every(r => r.status === 200))
  assert.equal(seen.exchanges, 2)
})

test('the exchange names the rule, and a call carries the access token and no key header', async () => {
  const seen = standIn()
  const { api, apiKey } = await createSignIn(env)
  await call(api)
  assert.equal(apiKey, '')
  assert.deepEqual(seen.bodies, [
    {
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: 'identity-1',
      federation_rule_id: 'fdrl_test',
      organization_id: 'org-test',
      service_account_id: 'svac_test',
      workspace_id: 'wrkspc_test',
    },
  ])
  assert.equal(seen.headers[0].get('authorization'), 'Bearer access-1')
  assert.equal(seen.headers[0].get('x-api-key'), null)
  assert.equal(seen.headers[0].get('anthropic-beta'), 'oauth-2025-04-20')
})

test('a dropped exchange is tried again with a new identity token', async () => {
  let isDropped = false
  const seen = standIn(url => {
    if (url.pathname !== '/v1/oauth/token' || isDropped) return undefined
    isDropped = true
    return json(503, {})
  })
  const { ready } = await createSignIn(env)
  assert.equal(await ready(), 'access-1')
  assert.equal(seen.bodies[0].assertion, 'identity-2')
})

test('a refused exchange stops at once and does not show the identity token', async () => {
  const seen = standIn(url => (url.pathname === '/v1/oauth/token' ? json(401, { error: { message: 'identity-1' } }) : undefined))
  const { ready } = await createSignIn(env)
  await assert.rejects(ready(), error => /status 401/.test(error.message) && !error.message.includes('identity-1'))
  assert.equal(seen.identity, 1)
})

test('the judge sends its calls with the access token', async () => {
  const seen = standIn()
  const signIn = await createSignIn(env)
  const { judge } = await createJudge({ ...signIn, effort: 'low', mode: 'direct' })
  // The stand-in's reply holds no verdict, so the judgment fails; what matters is how the call was signed.
  await assert.rejects(judge('a', 'b'))
  assert.equal(seen.headers[0].get('authorization'), 'Bearer access-1')
  assert.equal(seen.rejected, 0)
})
