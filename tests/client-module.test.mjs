import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'

const clientUrl = new URL('../client.js', import.meta.url)

async function loadFactory() {
  const source = await readFile(clientUrl, 'utf8')
  let registration
  const window = { __ModuleLoader__: { load(value) { registration = value } } }
  vm.runInNewContext(source, { window })
  assert.equal(registration.id, 'dsh-conversation-cost')
  const react = {
    createElement() { return null },
    Fragment: Symbol('Fragment'),
    useState() { return [undefined, () => {}] },
    useRef() { return { current: null } },
    useEffect() {},
    useCallback(fn) { return fn },
  }
  const require = (name) => {
    if (name === 'react') return react
    if (name === 'react-dom') return { createPortal() { return null } }
    throw new Error(`unexpected require ${name}`)
  }
  return registration.factory(require)
}

test('client module registers locale dictionaries and the composer dock entry', async () => {
  const plugin = await loadFactory()
  assert.deepEqual(Array.from(plugin.inject), ['slots', 'locale', 'remote', 'remote.session'])
  let dictionaries
  let slot
  let translate
  const ctx = {
    effect(callback) { return callback() },
    locale: {
      register(namespace, value) { dictionaries = { namespace, value }; return () => {} },
      bind() { return key => key },
    },
    slots: {
      inject(_key, callback) { callback() },
      register(options, component) { slot = { options, component }; return () => {} },
    },
  }
  plugin.apply(ctx)
  assert.equal(dictionaries.namespace, 'conversationCost')
  assert.deepEqual(Object.keys(dictionaries.value).sort(), ['de', 'en', 'es', 'fr', 'ja', 'pt', 'ru', 'zh'])
  const zhKeys = Object.keys(dictionaries.value.zh).sort()
  for (const [locale, dict] of Object.entries(dictionaries.value)) {
    assert.deepEqual(Object.keys(dict).sort(), zhKeys, `locale ${locale} key mismatch`)
  }
  assert.equal(slot.options.name, 'conversation.composer.dock')
  assert.equal(slot.options.id, 'conversation-cost')
  assert.equal(slot.options.order, 2)
  assert.equal(slot.options.locale, 'conversationCost')
  assert.equal(typeof slot.component, 'function')
})

test('every literal translation key used by the client exists in every locale', async () => {
  const source = await readFile(clientUrl, 'utf8')
  const plugin = await loadFactory()
  let dictionaries
  const ctx = {
    effect(callback) { return callback() },
    locale: {
      register(namespace, value) { dictionaries = value; return () => {} },
      bind() { return key => key },
    },
    slots: { inject(_key, callback) { callback() }, register() { return () => {} } },
  }
  plugin.apply(ctx)
  const keys = new Set([...source.matchAll(/\bt\('([^']+)'/g)].map(match => match[1]))
  for (const conditional of ['pill.title', 'pill.titleIncomplete', 'dialog.loading', 'dialog.inherited']) {
    keys.add(conditional)
  }
  assert.ok(keys.size > 10)
  for (const [locale, dict] of Object.entries(dictionaries)) {
    for (const key of keys) assert.ok(key in dict, `${locale} is missing ${key}`)
  }
})
