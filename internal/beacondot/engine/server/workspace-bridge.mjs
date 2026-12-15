import { timingSafeEqual } from 'node:crypto';
import { HttpError } from './http-error.mjs';
import { providers } from './models.mjs';

export const cloudProviders = ['deepseek', 'openai'];

export function workspaceBridge(store, token) {
  if (!/^[a-f0-9]{48}$/.test(token || '')) throw new Error('Missing Workspace bridge configuration.');
  const expected = Buffer.from(token);
  const db = store.db;
  db.exec('CREATE TABLE IF NOT EXISTS workspace_accounts (id TEXT PRIMARY KEY)');
  const remember = db.prepare('INSERT OR IGNORE INTO workspace_accounts (id) VALUES (?)');

  return {
    identity(req) {
      const provided = Buffer.from(String(req.headers['x-beacon-bridge'] || ''));
      if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
        throw new HttpError(401, 'Open Beacon Dot through One Workspace.');
      }
      const id = req.headers['x-beacon-account'];
      const role = req.headers['x-beacon-role'];
      if (!/^[a-f0-9]{64}$/.test(id || '') || !['owner', 'member'].includes(role)) {
        throw new HttpError(401, 'Connect with MyAccounts.');
      }
      remember.run(id);
      return { id, owner: role === 'owner', username: role === 'owner' ? 'Workspace owner' : 'Workspace member' };
    },
    ids() {
      return db.prepare('SELECT id FROM workspace_accounts ORDER BY id').all().map(row => row.id);
    }
  };
}

export function sharedModels(store) {
  const model = provider => store.setting('model.' + provider, providers[provider].model);
  const ready = provider => provider === 'ollama' || Boolean(store.providerKey(provider));
  const key = provider => cloudProviders.includes(provider) ? store.providerKey(provider) : '';
  function defaultProvider() {
    const selected = store.setting('workspace.models.default');
    if (cloudProviders.includes(selected) && ready(selected)) return selected;
    return cloudProviders.find(ready) || 'ollama';
  }

  function view() {
    return {
      defaultProvider: defaultProvider(),
      providers: cloudProviders.map(provider => ({ id: provider, label: providers[provider].label,
        model: model(provider), configured: ready(provider) }))
    };
  }

  function update(input) {
    const { action, provider } = input;
    if (!cloudProviders.includes(provider)) throw new HttpError(400, 'Choose OpenAI or DeepSeek.');
    if (action === 'save') {
      const name = typeof input.model === 'string' ? input.model.trim() : '';
      const secret = typeof input.key === 'string' ? input.key.trim() : '';
      if (!/^[A-Za-z0-9][A-Za-z0-9._:\/-]{0,119}$/.test(name) ||
          (secret ? !/^[!-~]{12,400}$/.test(secret) : !ready(provider))) {
        throw new HttpError(400, 'Enter a valid model ID and provider key.');
      }
      store.transaction(() => {
        store.set('model.' + provider, name);
        if (secret) store.saveProviderKey(provider, secret);
      });
    } else if (action === 'use') {
      if (!ready(provider)) throw new HttpError(409, 'Save a provider key first.');
      store.set('workspace.models.default', provider);
    } else if (action === 'remove') {
      store.db.prepare('DELETE FROM provider_keys WHERE provider = ?').run(provider);
    } else throw new HttpError(400, 'Choose a provider action.');
    return view();
  }

  return { model, ready, key, defaultProvider, view, update };
}
