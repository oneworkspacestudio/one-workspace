export const providers = Object.freeze({
  ollama: { label: 'Ollama', model: '' },
  openai: { label: 'OpenAI', model: 'gpt-6.1-terra', url: 'https://api.openai.com/v1/responses' },
  deepseek: { label: 'DeepSeek', model: 'deepseek-flash', url: 'https://api.deepseek.com/chat/completions' }
});

export function modelName(store, config, provider) {
  if (config.sharedModels && provider !== 'ollama') return config.sharedModels.model(provider);
  return store.setting('model.' + provider, providers[provider].model || config.model);
}

export function providerState(store, config) {
  const fallback = config.sharedModels?.defaultProvider() || 'ollama';
  const active = store.setting('provider', fallback);
  return {
    active: Object.hasOwn(providers, active) && (!config.sharedModels || config.sharedModels.ready(active)) ? active : fallback,
    options: Object.entries(providers).map(([id, item]) => ({
      id, label: item.label, model: modelName(store, config, id),
      ready: config.sharedModels ? config.sharedModels.ready(id) : id === 'ollama' || Boolean(store.db.prepare('SELECT provider FROM provider_keys WHERE provider = ?').get(id))
    }))
  };
}

async function* lines(stream) {
  let buffer = '';
  for await (const chunk of stream.pipeThrough(new TextDecoderStream())) {
    const split = (buffer + chunk).split('\n');
    buffer = split.pop();
    if (buffer.length > 1048576) throw new Error('The model returned an oversized stream event.');
    for (const line of split) yield line.replace(/\r$/, '');
  }
  if (buffer) yield buffer;
}

async function* streamEvents(response, sse) {
  let data = [];
  for await (const line of lines(response.body)) {
    if (!sse) {
      if (line.trim()) yield JSON.parse(line);
    } else if (line.startsWith('data:')) {
      data.push(line.slice(5).replace(/^ /, ''));
    } else if (!line && data.length) {
      const payload = data.join('\n');
      yield payload === '[DONE]' ? { end: true } : JSON.parse(payload);
      data = [];
    }
  }
  if (data.length) {
    const payload = data.join('\n');
    yield payload === '[DONE]' ? { end: true } : JSON.parse(payload);
  }
}

export async function generate(options, fetchModel = fetch) {
  const { config, provider, model, key, messages, onText, json = false } = options;
  const local = provider === 'ollama';
  const name = providers[provider].label;
  if (!local && !key) throw new Error('Add a ' + name + ' API key in Preferences.');
  const instruct = messages[0].content;
  const params = {
    ollama: () => ({
      model, messages, stream: true, think: false,
      options: { num_predict: json ? 1800 : 1300, num_ctx: 8192, ...(json ? { temperature: 0.1 } : {}) },
      ...(json ? { format: 'json' } : {})
    }),
    openai: () => ({
      model, instructions: instruct, input: messages.slice(1), stream: true, store: false, max_output_tokens: 3000
    }),
    deepseek: () => ({
      model, messages, stream: true, thinking: { type: 'disabled' }, max_tokens: 1800,
      ...(json ? { response_format: { type: 'json_object' } } : {})
    })
  };
  const url = local ? new URL('/api/chat', config.ollama) : providers[provider].url;
  let response;
  try {
    response = await fetchModel(url, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(180000),
      headers: { 'Content-Type': 'application/json', ...(!local ? { Authorization: 'Bearer ' + key } : {}) },
      body: JSON.stringify(params[provider]())
    });
  } catch {
    throw new Error(name + ' is unavailable. Check the connection and try again.');
  }
  if (!response.ok) {
    void response.body?.cancel().catch(() => {});
    if (!local && [401, 403].includes(response.status)) throw new Error(name + ' rejected the API key or model access.');
    if (!local && [402, 429].includes(response.status)) throw new Error(name + ' reported a billing or rate limit.');
    throw new Error(name + ' could not start the selected model (' + response.status + ').');
  }
  let answer = '';
  let complete = false;
  let updated = 0;
  for await (const event of streamEvents(response, !local)) {
    if (event.error || ['error', 'response.failed', 'response.incomplete'].includes(event.type)) {
      throw new Error(name + ' did not complete the reply.');
    }
    if (local) {
      answer += event.message?.content || '';
      complete ||= Boolean(event.done);
    } else if (provider === 'openai') {
      if (event.type === 'response.output_text.delta' || event.type === 'response.refusal.delta') answer += event.delta;
      complete ||= event.type === 'response.completed';
    } else {
      answer += event.choices?.[0]?.delta?.content || '';
      complete ||= Boolean(event.end);
    }
    if (answer.length > 100000) throw new Error(name + ' returned a reply that was too large.');
    if (answer && onText && Date.now() - updated > 300) {
      onText(answer);
      updated = Date.now();
    }
    if (complete) break;
  }
  if (!complete || !answer.trim()) throw new Error(name + ' did not return a complete reply. Try again.');
  return answer;
}
