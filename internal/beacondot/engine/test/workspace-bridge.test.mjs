import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import http from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { test } from 'node:test';

test('Workspace bridge isolates accounts and shares provider configuration without exposing secrets', async () => {
  const temp = mkdtempSync(join(tmpdir(), 'beacon-workspace-'));
  const bridge = 'b'.repeat(48);
  const base = 'https://workspace.example';
  const owner = '1'.repeat(64);
  const member = '2'.repeat(64);
  const fakeKeys = ['fixture-openai-key', 'fixture-deepseek-key'];
  const child = spawn(process.execPath, ['server/server.mjs'], {
    env: { ...process.env, BEACON_DATA: temp, BEACON_PORT: '0',
      BEACON_WORKSPACE_ORIGIN: base + '/beacon', BEACON_WORKSPACE_BRIDGE: bridge },
    stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true
  });
  const stopped = once(child, 'exit');
  let port;
  const call = (path, { id = member, role = 'member', token = bridge, payload } = {}) =>
    new Promise((resolve, reject) => {
      const request = http.request({ hostname: '127.0.0.1', port, path: '/api/' + path,
        method: payload ? 'POST' : 'GET',
        headers: { Host: 'workspace.example', Origin: base, 'X-Beacon-Bridge': token,
          'X-Beacon-Account': id, 'X-Beacon-Role': role, 'Content-Type': 'application/json' } }, async response => {
        try {
          const chunks = [];
          for await (const chunk of response) chunks.push(chunk);
          resolve(new Response(Buffer.concat(chunks), { status: response.statusCode }));
        } catch (error) {
          reject(error);
        }
      });
      request.on('error', reject);
      request.end(payload && JSON.stringify(payload));
    });
  const admin = (payload, id = owner, role = 'owner') => call('admin/providers', { id, role, payload });
  try {
    const lines = createInterface({ input: child.stdout });
    const first = await Promise.race([
      once(lines, 'line'),
      stopped.then(() => { throw new Error('Workspace engine stopped before startup.'); })
    ]);
    port = Number(/^BEACON_PORT (\d+)$/.exec(first[0])?.[1]);
    assert(port);
    assert.equal((await call('state', { token: 'wrong' })).status, 401);
    assert.equal((await call('state', { id: '../../..' })).status, 401);
    assert.equal((await admin(undefined, member, 'member')).status, 403);
    assert.equal((await admin({ action: 'remove', provider: 'openai' }, member, 'member')).status, 403);
    for (const [provider, key] of [['openai', fakeKeys[0]], ['deepseek', fakeKeys[1]]]) {
      const response = await admin({ action: 'save', provider, key, model: provider + '-model' });
      assert.equal(response.status, 200);
      const raw = await response.text();
      assert(!fakeKeys.some(secret => raw.includes(secret)));
      assert(JSON.parse(raw).providers.find(item => item.id === provider).configured);
    }
    assert.equal((await admin({ action: 'use', provider: 'deepseek' })).status, 200);
    const memberState = await (await call('state')).json();
    assert.equal(memberState.models.active, 'deepseek');
    assert(memberState.models.options.find(item => item.id === 'openai').ready);
    assert(!fakeKeys.some(key => JSON.stringify(memberState).includes(key)));
    assert.equal((await call('models', { payload: { action: 'save', provider: 'openai', key: 'wrong-key-xxyy' } })).status, 403);
    assert.equal((await call('preferences', { payload: { name: 'Private name', color: 'iris', memory: '' } })).status, 200);
    assert.equal((await (await call('state', { id: owner, role: 'owner' })).json()).name, 'Beacon');
    assert.equal((await (await call('state')).json()).name, 'Private name');
    assert.equal((await admin({ action: 'remove', provider: 'deepseek' })).status, 200);
    assert.equal((await (await call('state')).json()).models.active, 'openai');
  } finally {
    child.stdin.end();
    await stopped;
    rmSync(temp, { recursive: true, force: true });
  }
});
