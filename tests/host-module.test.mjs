import test from 'node:test'
import assert from 'node:assert/strict'
import { inject, apply } from '../index.js'

test('host half injects sessionProjections and registers conversationCost', async () => {
  assert.deepEqual(inject, ['sessionProjections'])
  let registered
  const ctx = {
    sessionProjections: {
      async register(definition) {
        registered = definition
        return { stateOf() {}, readerFor() { return () => ({}) }, async dispose() {} }
      },
    },
  }
  await apply(ctx, {})
  assert.equal(registered.key, 'conversationCost')
  assert.equal(registered.wire.summary, false)
  assert.equal(typeof registered.wire.view, 'function')
  const state = registered.init({}, 0)
  const view = registered.wire.viewSchema.parse(registered.wire.view(state))
  assert.equal(view.currency, 'CNY')
  assert.equal(view.total.cost.total, 0)
})

test('host half forwards config to the price table', async () => {
  let registered
  const ctx = {
    sessionProjections: {
      async register(definition) {
        registered = definition
        return { stateOf() {}, readerFor() { return () => ({}) }, async dispose() {} }
      },
    },
  }
  await apply(ctx, { prices: { 'custom-model': { peak: { input: 100, output: 200 } } } })
  const state = registered.apply(registered.init({}, 0), {
    type: 'assistant/message', seq: 1, time: Date.parse('2026-12-23T10:00:00+08:00'),
    data: { turn: 1, step: 1, usage: { inputTokens: 1_000_000, outputTokens: 0 },
      message: { source: { kind: 'model', provider: 'p', model: 'custom-model' } } },
  })
  const view = registered.wire.view(state)
  assert.equal(view.total.cost.total, 100)
})
