import { renderMessageMarkdown } from './message-markdown.mjs';
import { browserPanel } from './browser-panel.mjs';

const managed = document.documentElement.dataset.managed === 'true';
let workspaceSession;
const $ = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const views = { chat: 'Chat', tasks: 'Tasks', apps: 'Connected apps', browser: 'Browser workspace', settings: 'Preferences', mock: 'Mock services' };
const mobile = matchMedia('(max-width: 740px)');
const sidebar = $('#sidebar');
const menu = $('#menu');
const naming = $('#name-dialog');
let workspace;
let thread;
let messageSignature = '';
let taskSignature = '';
const renderedMessages = new Map();
let working = false;
let sending = false;
let poll;
let draftId;
let draftText;
let activity = {};
let workLabel = '';
let polling = false;
let sessionGeneration = 0;
let mockHandoff;
let mockRequest = 0;
let inviteToken = /^#join\/([\w-]{43})$/.exec(location.hash)?.[1] || '';
let authMode = inviteToken ? 'join' : 'owner';
const remote = browserPanel(api, refreshMessages);

async function api(path, payload, prefix = 'api/') {
  const generation = sessionGeneration;
  const sessionHeaders = workspaceSession ? {
    'X-Workspace-Expected-Account': workspaceSession.user.id, 'X-CSRF-Token': workspaceSession.csrf
  } : {};
  const options = payload === undefined ? { headers: sessionHeaders } : {
    method: 'POST', headers: { ...sessionHeaders, 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
  };
  const response = await fetch('./' + prefix + path, options);
  const value = await response.json();
  if (generation !== sessionGeneration) throw new Error('Your sign-in changed.');
  if (!response.ok) {
    if (response.status === 401 && path !== 'login' && path !== 'join') showLock();
    throw new Error(value.error || 'Workspace request failed.');
  }
  return value;
}

function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function notice(selector, text = '', error = false) {
  const element = $(selector);
  element.textContent = text;
  element.classList.toggle('error', error);
}

function setDrawer(open) {
  sidebar.classList.toggle('open', open);
  menu.setAttribute('aria-expanded', String(open));
  menu.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
  $('#nav-scrim').hidden = !open;
}

function setView(requested, updateUrl = true) {
  const valid = Object.hasOwn(views, requested) && ((workspace?.mock || managed) ? requested !== 'browser' : true) && (requested !== 'mock' || workspace?.mock);
  const view = valid ? requested : 'chat';
  const placeFocus = sidebar.classList.contains('open') && sidebar.contains(document.activeElement);
  for (const name of Object.keys(views)) $('#' + name).hidden = name !== view;
  for (const button of all('.nav [data-view], .sidebar-bottom [data-view]')) {
    if (button.dataset.view === view) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  $('#view-title').textContent = views[view];
  if (updateUrl) {
    const hash = view === 'chat' && thread !== workspace?.mainThread ? '#chat/' + thread : '#' + view;
    history.replaceState({}, '', hash);
  }
  setDrawer(false);
  if (placeFocus) {
    const panel = $('#' + view);
    panel.tabIndex = -1;
    panel.focus({ preventScroll: true });
  }
  renderActivity();
  if (view === 'tasks') void refreshTasks();
  if (view === 'mock') void refreshMock();
  if (view === 'settings' && workspace?.account.owner) {
    if (managed) void sharedProviders();
    else void refreshMembers().catch(error => notice('#member-status', error.message, true));
  }
}

function authForm(mode) {
  authMode = mode;
  if (managed) {
    for (const id of ['auth-modes', 'owner-auth', 'member-auth', 'auth-submit']) $('#' + id).hidden = true;
    $('#workspace-signin').hidden = false;
    return;
  }
  const owner = mode === 'owner';
  const joining = mode === 'join';
  $('#lock-title').textContent = joining ? 'Create your Dot.' : 'Your workspace awaits.';
  $('#owner-auth').hidden = !owner;
  $('#member-auth').hidden = owner;
  $('#auth-modes').hidden = joining;
  $('#workspace-key').required = owner;
  $('#member-username').required = !owner;
  $('#member-password').required = !owner;
  $('#member-password').minLength = joining ? 12 : 0;
  $('#member-password').autocomplete = joining ? 'new-password' : 'current-password';
  $('#auth-submit').textContent = owner ? 'Unlock workspace' : joining ? 'Create account' : 'Sign in to your Dot';
  for (const button of all('[data-auth-mode]')) button.setAttribute('aria-pressed', String(button.dataset.authMode === mode));
}

function showLock() {
  sessionGeneration++;
  clearInterval(poll);
  poll = undefined;
  workspace = undefined;
  setDrawer(false);
  naming.close();
  $('#first-name').value = '';
  notice('#name-status');
  workspaceSession = undefined;
  $('#shared-providers').replaceChildren();
  activity = {};
  workLabel = '';
  remote.reset();
  mockHandoff = undefined;
  mockRequest++;
  $('#mock-handoff').close();
  for (const id of ['mock-scenarios', 'mock-mailboxes', 'mock-outbox', 'mock-order']) $('#' + id).replaceChildren();
  $('#activity-preview').close();
  $('#email-editor').close();
  editingEmail = undefined;
  $('#email-edit-form').reset();
  notice('#email-edit-error');
  $('#preview-image').removeAttribute('src');
  $('#model-key').value = '';
  $('#allow-cloud').checked = false;
  $('#workspace').hidden = true;
  $('#lock').hidden = false;
  $('#workspace-key').value = '';
  $('#member-password').value = '';
  $('#invite-link').value = '';
  $('#invite-output').hidden = true;
  $('#member-list').replaceChildren();
  $('#messages').replaceChildren();
  renderedMessages.clear();
  $('#threads').replaceChildren();
  $('#app-list').replaceChildren();
  $('#source').replaceChildren(new Option('Add app context', ''));
  for (const id of ['prompt','query','dot-name','memory','model-id','model-key','browser-url']) $('#' + id).value = '';
  $('#account-label').textContent = '';
  messageSignature = '';
  taskSignature = '';
  for (const id of ['tasks-active', 'tasks-schedule', 'tasks-recent']) $('#' + id).replaceChildren();
  notice('#tasks-status');
  draftId = undefined;
  draftText = undefined;
  authForm(authMode);
}

function updateThreads() {
  const items = workspace.threads.filter(item => item.id !== workspace.mainThread).map(item => {
    const button = node('button', item.title);
    button.type = 'button';
    button.title = item.title;
    button.setAttribute('aria-current', item.id === thread ? 'true' : 'false');
    button.addEventListener('click', () => openThread(item.id));
    return button;
  });
  $('#threads').replaceChildren(...(items.length ? items : [node('p', 'Your chats appear here.')]));
}

function updateWorkspace(state) {
  workspace = state;
  $('#mock-nav').hidden = !state.mock;
  $('#mock-badge').hidden = !state.mock;
  $('#google-access').hidden = state.mock;
  for (const button of all('[data-view="browser"]')) button.hidden = state.mock || managed;
  $('#model-explainer').textContent = state.mock
    ? 'The mock workspace uses fixture replies until you select DeepSeek. With DeepSeek active, test chat and inbox reviews send prompts and synthetic evidence to DeepSeek.'
    : 'Cloud models receive your chat prompts and recent conversation. Connected-app conversations use Ollama unless you choose to share app context for a reply. Inbox scans and drafts use Ollama.';
  $('#account-label').textContent = state.account.owner ? 'Workspace owner' : state.account.username;
  $('#member-settings').hidden = managed || !state.account.owner;
  $('#workspace-admin').hidden = !managed || !state.account.owner;
  $('#logout').lastChild.textContent = managed ? ' Sign out' : ' Lock workspace';
  document.documentElement.dataset.color = state.color;
  $('#header-name').textContent = state.name;
  $('#prompt').placeholder = 'Message ' + state.name + '…';
  $('#dot-name').value = state.name;
  $('#dot-color').value = state.color;
  $('#memory').value = state.memory;
  if (!$('#model-provider').options.length) {
    const options = state.mock ? state.models.options.filter(option => option.id !== 'openai') : state.models.options;
    $('#model-provider').replaceChildren(...options.map(option => new Option(
      state.mock && option.id === 'ollama' ? 'Fixture replies' : option.label, option.id)));
    $('#model-provider').value = state.models.active;
  }
  renderModelSettings();
  const connected = state.apps.filter(app => app.connected);
  const source = $('#source');
  const previous = source.value;
  source.replaceChildren(new Option('Add app context', ''), ...connected.map(app => new Option(app.name, app.id)));
  if (connected.some(app => app.id === previous)) source.value = previous;
  updateSource();
  $('#app-list').replaceChildren(...state.apps.map(app => {
    const card = node('div', '', 'app-card');
    const icon = node('span', { gmail: 'M', drive: '△', calendar: '□' }[app.id], 'tool-icon');
    icon.setAttribute('aria-hidden', 'true');
    const description = node('div');
    const detail = state.mock ? (app.connected ? 'Connected · mock data' : 'Disconnected · mock data') :
      app.connected ? app.canSend ? 'Connected · read and send' : 'Connected · read access' :
        app.configured ? 'Read access' : 'Google OAuth setup required';
    description.append(node('strong', app.name), node('small', detail));
    const button = node('button', app.connected ? 'Disconnect' : 'Connect', 'primary' + (app.connected ? ' secondary' : ''));
    button.type = 'button';
    button.disabled = !app.configured;
    button.addEventListener('click', async () => {
      button.disabled = true;
      try {
        const result = await api('apps/' + app.id + (app.connected ? '/disconnect' : '/connect'), {});
        if (result.url) window.location.assign(result.url);
        else {
          updateWorkspace(result);
          notice('#apps-status', app.name + (app.connected ? ' disconnected.' : ' connected.'));
        }
      } catch (error) {
        notice('#apps-status', error.message, true);
        button.disabled = false;
      }
    });
    if (app.id === 'gmail' && app.connected && !app.canSend && !state.mock) {
      const controls = node('div', '', 'app-controls');
      controls.append(connectionButton('Enable sending'), button);
      card.append(icon, description, controls);
    } else card.append(icon, description, button);
    return card;
  }));
  updateThreads();
}

function updateSource() {
  $('#query').hidden = !$('#source').value;
  const option = workspace?.models.options.find(item => item.id === workspace.models.active);
  if (!option) return;
  if (workspace.mock) {
    $('#model-consent').hidden = true;
    $('#allow-cloud').checked = false;
    $('#composer-model').textContent = option.id === 'deepseek' ? option.label + ' · ' + option.model : 'Fixture replies';
    return;
  }
  const privateContext = Boolean($('#source').value || (thread === workspace.mainThread && activity.chatHasGmailData) ||
    workspace.threads.find(item => item.id === thread)?.has_app_data);
  const cloud = privateContext && option.id !== 'ollama';
  $('#model-consent').hidden = !cloud;
  if (!cloud) $('#allow-cloud').checked = false;
  $('#model-consent-text').textContent = 'Send private app or browser context and recent chat to ' + option.label + ' for this reply.';
  $('#composer-model').textContent = cloud && !$('#allow-cloud').checked ? 'Ollama · connected-app context'
    : option.label + ' · ' + option.model;
}

function renderModelSettings() {
  const model = workspace.models.options.find(item => item.id === $('#model-provider').value);
  if (!model) return;
  const local = model.id === 'ollama';
  const active = model.id === workspace.models.active;
  $('#model-id').value = model.model;
  $('#model-id-label').hidden = managed;
  $('#model-id').hidden = managed;
  $('#model-id').disabled = managed;
  $('#save-model').hidden = managed;
  $('#model-key-label').hidden = managed || local;
  $('#model-key').hidden = managed || local;
  $('#model-key').placeholder = model.ready ? 'Enter a new key to replace the saved key' : 'Paste an API key';
  $('#model-summary').textContent = (local ? (workspace.mock ? 'Uses local fixture replies.' : 'Runs on your computer.') : model.ready ? (managed ? 'Configured by the Workspace owner.' : 'API key saved on this computer.')
      : (managed ? 'The Workspace owner can configure this provider.' : 'Save a key to use this provider.')) +
    (active ? ' Currently used for chat.' : '');
  $('#use-model').disabled = !model.ready || active;
  $('#remove-model-key').hidden = managed || local || !model.ready;
}

async function sharedProviders() {
  try {
    const state = await api('admin/providers');
    const items = state.providers.map(provider => {
      const form = node('form', '', 'page-form shared-provider');
      const modelId = 'shared-model-' + provider.id;
      const keyId = 'shared-key-' + provider.id;
      const modelLabel = node('label', 'Model ID');
      modelLabel.htmlFor = modelId;
      const model = node('input');
      model.id = modelId;
      model.value = provider.model;
      model.maxLength = 120;
      model.required = true;
      const keyLabel = node('label', 'API key');
      keyLabel.htmlFor = keyId;
      const key = node('input');
      key.id = keyId;
      key.type = 'password';
      key.autocomplete = 'off';
      key.maxLength = 400;
      key.required = !provider.configured;
      key.placeholder = provider.configured ? 'Enter a key to replace the saved key' : 'Paste an API key';
      const status = provider.id === state.defaultProvider ? 'Default for users' : provider.configured ? 'Key configured' : 'Key required';
      const actions = node('div', '', 'button-row');
      const save = node('button', 'Save shared provider', 'primary');
      save.type = 'submit';
      const use = node('button', 'Set as default', 'primary secondary');
      use.type = 'button';
      use.disabled = !provider.configured || provider.id === state.defaultProvider;
      const remove = node('button', 'Remove shared key', 'text-button');
      remove.type = 'button';
      remove.hidden = !provider.configured;
      const change = async action => {
        for (const button of [save, use, remove]) button.disabled = true;
        try {
          await api('admin/providers', { action, provider: provider.id,
            ...(action === 'save' ? { model: model.value, key: key.value } : {}) });
          key.value = '';
          updateWorkspace(await api('state'));
          notice('#shared-model-status', 'Shared provider settings updated.');
          await sharedProviders();
        } catch (error) {
          notice('#shared-model-status', error.message, true);
          save.disabled = false;
          use.disabled = !provider.configured || provider.id === state.defaultProvider;
          remove.disabled = false;
        }
      };
      form.addEventListener('submit', event => { event.preventDefault(); void change('save'); });
      use.addEventListener('click', () => void change('use'));
      remove.addEventListener('click', () => void change('remove'));
      actions.append(save, use, remove);
      form.append(node('h3', provider.label), node('p', status, 'notice'), modelLabel, model, keyLabel, key, actions);
      return form;
    });
    $('#shared-providers').replaceChildren(...items);
  } catch (error) {
    notice('#shared-model-status', error.message, true);
  }
}

async function changeModel(action) {
  const provider = $('#model-provider').value;
  const payload = { provider, action };
  if (action === 'save') {
    payload.model = $('#model-id').value;
    payload.key = $('#model-key').value;
  }
  notice('#model-status');
  try {
    updateWorkspace(await api('models', payload));
    $('#model-key').value = '';
    $('#allow-cloud').checked = false;
    updateSource();
    const messages = { save: 'Provider settings saved.', use: 'Chat model updated.', remove: 'API key removed.' };
    notice('#model-status', messages[action]);
  } catch (error) {
    notice('#model-status', error.message, true);
  }
}

function renderActivity() {
  if (!workspace) return;
  const main = thread === workspace.mainThread;
  const visible = main && !$('#chat').hidden;
  const key = 'beacon-update-seen-' + workspace.account.id;
  if (visible && activity.lastUpdate) {
    const seen = Number(localStorage.getItem(key) || 0);
    localStorage.setItem(key, String(Math.max(seen, activity.lastUpdate)));
  }
  $('#chat-badge').hidden = !(activity.lastUpdate > Number(localStorage.getItem(key) || 0));
  const connected = activity.connected ?? workspace.apps.some(app => app.id === 'gmail' && app.connected);
  $('#chat-activity').hidden = !main;
  $('#chat-gmail-connect').hidden = connected;
  let text = 'Get Gmail follow-ups in this chat.';
  if (connected) {
    text = 'Watching Gmail in the background';
    if (activity.phase === 'running') text = 'Reviewing Gmail in the background…';
    else if (activity.phase === 'preparing') text = 'Preparing Gmail follow-up…';
    else if (activity.phase === 'error') text = 'Gmail check will retry. See the update in chat.';
    else if (activity.lastAt) text += ' · Last checked ' + new Date(activity.lastAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }
  $('#chat-activity-text').textContent = text;
}

async function refreshMembers() {
  if (!workspace?.account.owner) return;
  const { members } = await api('members');
  if (!workspace?.account.owner) return;
  const list = $('#member-list');
  list.replaceChildren(...members.map(member => {
    const row = node('div', '', 'member-row');
    const label = node('div');
    label.append(node('strong', member.username), node('small', member.enabled ? 'Active' : 'Access paused'));
    const control = node('button', member.enabled ? 'Pause access' : 'Restore access', 'text-button');
    control.type = 'button';
    control.addEventListener('click', async () => {
      control.disabled = true;
      try {
        await api('members', { action:'access', id:member.id, enabled:!member.enabled });
        await refreshMembers();
      } catch (error) {
        notice('#member-status', error.message, true);
        control.disabled = false;
      }
    });
    row.append(label, control);
    return row;
  }));
}

function handoffCard(message) {
  const panel = node('div', '', 'handoff-card');
  panel.append(node('strong', workspace.mock ? 'Mock browser handoff' : 'Browser handoff'));
  if (message.handoff_status !== 'waiting') {
    panel.append(node('p', message.handoff_status === 'returned' ? 'Control returned to Beacon' : 'Handoff cancelled'));
    return panel;
  }
  panel.append(node('p', message.handoff_reason));
  if (!workspace.mock) panel.append(node('p', new URL(message.handoff_url).hostname));
  const actions = node('div', '', 'button-row');
  const open = node('button', 'Take control', 'primary secondary');
  open.type = 'button';
  open.addEventListener('click', () => {
    if (!workspace.mock) return void remote.open(message.handoff_id);
    mockHandoff = message.handoff_id;
    $('#mock-return').disabled = true;
    $('#mock-verify').disabled = false;
    notice('#mock-handoff-status');
    $('#mock-handoff').showModal();
  });
  const cancel = node('button', 'Cancel handoff', 'text-button');
  cancel.type = 'button';
  cancel.addEventListener('click', async () => {
    cancel.disabled = true;
    try {
      await api('browser/handoff', { id:message.handoff_id, action:'cancel' });
      await refreshMessages();
    } catch (error) {
      notice('#chat-error', error.message, true);
      cancel.disabled = false;
    }
  });
  actions.append(open, cancel);
  panel.append(actions);
  return panel;
}

function updateButton(id, action, title, style) {
  const button = node('button', title, style);
  button.type = 'button';
  button.addEventListener('click', async () => {
    button.disabled = true;
    notice('#chat-error');
    try {
      await api('chat-update', { action, id });
      await refreshMessages();
    } catch (error) {
      notice('#chat-error', error.message, true);
    } finally {
      button.disabled = false;
    }
  });
  return button;
}

function taskControls(message) {
  const controls = node('div', '', 'button-row update-actions');
  if (['queued', 'running'].includes(message.task_status)) {
    controls.append(node('span', 'Preparing follow-up…', 'notice'));
  }
  controls.append(updateButton(message.task_id, 'dismiss', 'Dismiss', 'text-button'));
  return controls;
}

function connectionButton(label) {
  const button = node('button', label, 'primary secondary');
  button.type = 'button';
  button.addEventListener('click', async () => {
    button.disabled = true;
    const status = $('#apps').hidden ? '#chat-error' : '#apps-status';
    try { window.location.assign((await api('apps/gmail/enable-sending', {})).url); }
    catch (error) {
      notice(status, error.message, true);
      button.disabled = false;
    }
  });
  return button;
}

function actionButton(item, action, label, variant = 'text-button') {
  const button = node('button', label, variant);
  button.type = 'button';
  button.addEventListener('click', async () => {
    button.disabled = true;
    notice('#chat-error');
    try { await api('actions', { id: item.id, revision: item.revision, action }); }
    catch (error) { notice('#chat-error', error.message, true); }
    finally {
      await refreshMessages().catch(() => {});
      button.disabled = false;
    }
  });
  return button;
}

let editingEmail;
function editEmail(item) {
  editingEmail = item;
  $('#email-to').value = item.to.join(', ');
  $('#email-cc').value = item.cc.join(', ');
  $('#email-subject').value = item.subject;
  $('#email-body').value = item.body;
  $('#email-follow').checked = item.follow;
  notice('#email-edit-error');
  $('#email-editor').showModal();
}

$('#close-email-editor').addEventListener('click', () => $('#email-editor').close());
$('#email-editor').addEventListener('close', () => { editingEmail = undefined; });
$('#email-edit-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (!editingEmail) return;
  event.submitter.disabled = true;
  try {
    await api('actions', { id: editingEmail.id, revision: editingEmail.revision, action: 'edit', draft: {
      to: $('#email-to').value, cc: $('#email-cc').value, subject: $('#email-subject').value,
      body: $('#email-body').value, follow: $('#email-follow').checked
    } });
    $('#email-editor').close();
    await refreshMessages();
  } catch (error) { notice('#email-edit-error', error.message, true); }
  finally { event.submitter.disabled = false; }
});

function actionCard(item) {
  const card = node('div', '', 'action-card');
  const controls = node('div', '', 'button-row update-actions');
  if (item.kind === 'email') {
    const label = { pending: 'Email draft', sending: 'Sending…', sent: 'Email sent', cancelled: 'Left unsent',
      uncertain: 'Check Gmail Sent mail for this email' };
    card.append(node('strong', label[item.status]), node('small', 'From ' + item.from),
      node('small', 'To ' + item.to.join(', ')));
    if (item.cc.length) card.append(node('small', 'Cc ' + item.cc.join(', ')));
    card.append(node('strong', item.subject), node('div', item.body, 'email-body-preview'));
    if (item.status === 'sent') {
      const link = node('a', 'Open in Sent mail');
      link.href = item.sentURL;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      controls.append(link);
    }
    if (item.status === 'pending') {
      const edit = node('button', 'Edit', 'text-button');
      edit.type = 'button';
      edit.addEventListener('click', () => editEmail(item));
      controls.append(item.canSend ? actionButton(item, 'send', 'Send', 'primary') : connectionButton('Enable Gmail sending'),
        edit, actionButton(item, 'cancel', 'Leave unsent'));
    }
  } else {
    const when = item.kind === 'reminder' ? taskDate.format(item.due) : '';
    card.append(node('strong', item.title));
    if (when) card.append(node('small', when));
    if (item.status === 'scheduled') controls.append(actionButton(item, 'cancel', 'Cancel'));
    else if (item.status === 'cancelled') card.append(node('small', 'Cancelled'));
  }
  if (controls.childElementCount) card.append(controls);
  return card;
}

function updateWorking(value) {
  working = value;
  $('#send').disabled = value || sending;
  const inboxWorking = ['running', 'preparing'].includes(activity.phase);
  const label = value ? workLabel || 'Working on a reply' : activity.phase === 'running' ? 'Reviewing your inbox' :
    inboxWorking ? 'Preparing follow-up' : 'Ready to help';
  const dot = $('#dot-status');
  dot.dataset.working = String(value || inboxWorking);
  if (dot.textContent !== label) dot.textContent = label;
}

const previewUrl = id => './api/activity/preview?id=' + encodeURIComponent(id);

function openPreview(step) {
  const dialog = $('#activity-preview');
  $('#preview-title').textContent = step.title;
  $('#preview-detail').textContent = step.detail;
  notice('#preview-error');
  const image = $('#preview-image');
  image.alt = 'Server browser view for ' + step.title;
  image.hidden = false;
  image.src = previewUrl(step.id);
  dialog.showModal();
}

function workCard(step, handoff) {
  const card = node('div', '', 'work-card');
  const line = node('div', '', 'work-heading');
  const icon = node('span', { page: '↗', search: '⌕', app: '⊞' }[step.kind], 'work-icon');
  icon.setAttribute('aria-hidden', 'true');
  const label = node('div', '', 'work-label');
  label.append(node('strong', step.title), node('small', step.detail));
  const state = node('span', {
    running: 'In progress', done: 'Done',
    waiting: handoff === 'returned' ? 'Handed off' : handoff === 'cancelled' ? 'Cancelled' : 'Needs you',
    error: 'Couldn’t finish'
  }[step.status], 'work-state');
  state.dataset.state = step.status;
  line.append(icon, label, state);
  card.append(line);
  if (step.has_preview) {
    const button = node('button', '', 'work-preview');
    button.type = 'button';
    button.setAttribute('aria-label', 'Enlarge preview for ' + step.title);
    const image = node('img');
    image.alt = '';
    image.loading = 'lazy';
    image.src = previewUrl(step.id);
    image.addEventListener('error', () => button.remove(), { once: true });
    button.append(image, node('span', '↗', 'preview-expand'));
    button.addEventListener('click', () => openPreview(step));
    card.append(button);
  }
  return card;
}

$('#preview-image').addEventListener('error', () => {
  if (!$('#activity-preview').open) return;
  $('#preview-image').hidden = true;
  notice('#preview-error', 'This browser screenshot is unavailable.');
});

function renderMessage(message) {
  const { work = [], ...replyMessage } = message;
  let entry = renderedMessages.get(message.id);
  if (!entry) {
    const article = node('article');
    const cards = node('div', '', 'work-steps');
    cards.setAttribute('role', 'group');
    cards.setAttribute('aria-label', 'Beacon activity');
    const element = node('div');
    article.append(cards, element);
    entry = { article, cards, element };
    renderedMessages.set(message.id, entry);
  }
  const steps = JSON.stringify(work) + '|' + message.handoff_status;
  if (steps !== entry.steps) {
    entry.steps = steps;
    entry.cards.replaceChildren(...work.map(step => workCard(step, message.handoff_status)));
  }
  const signature = JSON.stringify([replyMessage, work.length > 0, workspace.name]);
  if (signature !== entry.signature) {
    entry.signature = signature;
    const { article, element } = entry;
    article.className = 'message ' + message.role + ' ' + message.status + (message.update_kind ? ' chat-update' : '');
    element.replaceChildren();
    const pending = message.status === 'queued' || message.status === 'running';
    element.hidden = !message.body && pending && work.length > 0;
    if (message.role === 'assistant') {
      const header = node('header', '✦ ' + workspace.name);
      if (message.update_kind) {
        const label = { suggestion: 'Gmail follow-up', draft: 'Gmail draft', plan: 'Action plan', status: 'Gmail update',
          savings: 'Potential savings', reminder: 'Reminder', 'reply-watch': 'Gmail reply', 'mock-service': 'Mock service update' };
        const time = new Date(message.created).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });
        header.append(node('span', (label[message.update_kind] || 'Update') + ' · ' + time, 'update-label'));
      }
      element.append(header);
    }
    const reply = node('div', message.body || (pending ? 'Working on it…' : ''), 'reply');
    if (message.role === 'assistant' && message.body && message.status !== 'error') {
      reply.classList.add('markdown');
      reply.innerHTML = renderMessageMarkdown(message.body);
    }
    if (pending) reply.setAttribute('aria-busy', 'true');
    element.append(reply);
    if (message.handoff_id) element.append(handoffCard(message));
    for (const item of message.actions || []) element.append(actionCard(item));
    if (message.mock_choices?.length) {
      const choices = node('div', '', 'button-row update-actions');
      for (const text of message.mock_choices) choices.append(mockPrompt(text));
      element.append(choices);
    }
    const links = node('div', '', 'sources');
    for (const item of message.sources) {
      try {
        const url = new URL(item.url);
        if (url.protocol !== 'https:' && !(workspace.mock && url.origin === location.origin && url.pathname.startsWith('/mock/source/'))) continue;
        const link = node('a', (workspace.mock && item.title === 'Open in Gmail' ? 'Open mock email' : item.title) + ' ↗');
        link.href = url.href;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        links.append(link);
      } catch {}
    }
    if (links.childElementCount) element.append(links);
    if (message.update_kind === 'suggestion') {
      element.append(taskControls(message));
    }
  }
  return entry.article;
}

function mockPrompt(text) {
  const button = node('button', text, 'primary secondary');
  button.type = 'button';
  button.addEventListener('click', () => {
    if ($('#chat').hidden) openThread(workspace.mainThread);
    $('#prompt').value = text;
    $('#prompt').focus();
  });
  return button;
}

async function refreshMock(payload) {
  const request = ++mockRequest;
  notice('#mock-status');
  try {
    const panel = await api('mock', payload);
    if (request !== mockRequest) return;
    $('#mock-scenarios').replaceChildren(...panel.scenarios.map(item => {
      const card = node('div', '', 'app-card mock-event');
      const label = node('div');
      label.append(node('strong', item.label), node('small', item.current));
      if (!item.available) label.append(node('small', 'Available after a mock order is submitted'));
      const next = node('button', item.next || 'Completed', 'primary secondary');
      next.type = 'button';
      next.disabled = !item.available || !item.next;
      next.setAttribute('aria-label', item.next ? item.label + ' · ' + item.next : item.label + ' completed');
      next.addEventListener('click', async () => {
        next.disabled = true;
        await refreshMock({ scenario: item.id });
        if (next.isConnected) next.disabled = false;
      });
      card.append(label, next);
      return card;
    }));
    $('#mock-mailboxes').replaceChildren(...panel.mailboxes.map(mailbox => {
      const column = node('div', '', 'mock-mailbox');
      const list = node('ul');
      for (const item of mailbox.messages) {
        const row = node('li');
        const link = node('a', item.title, 'inline-link');
        link.href = item.url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        row.append(link);
        list.append(row);
      }
      column.append(node('h3', mailbox.name), list);
      return column;
    }));
    $('#mock-outbox').replaceChildren(...(panel.outbox.length ? panel.outbox.map(mail => {
      const details = node('details', '', 'mock-mail');
      details.append(node('summary', mail.subject + ' · ' + mail.to),
        node('p', 'From ' + mail.from + (mail.cc.length ? ' · Cc ' + mail.cc.join(', ') : '')),
        node('p', mail.body));
      return details;
    }) : [node('p', 'No mock messages sent.')]));
    $('#mock-order').textContent = panel.order ? panel.order.id + ' · ' + panel.order.status : 'No mock order submitted.';
    if (payload) notice('#mock-status', payload.scenario ? 'Mock service advanced.' : 'Mock inbox check queued.');
  } catch (error) {
    if (request === mockRequest) notice('#mock-status', error.message, true);
  }
}

for (const text of ['Find a Ms Rachel-style entertainer', 'Any PS5 in stock?', 'Contact Virgin support', 'Draft a gas safety follow-up']) {
  $('#mock-prompts').append(mockPrompt(text));
}

$('#mock-scan').addEventListener('click', () => void refreshMock({}));
for (const [selector, action] of [['#mock-verify', 'verify'], ['#mock-return', 'return']]) {
  $(selector).addEventListener('click', async () => {
    $(selector).disabled = true;
    try {
      await api('browser/handoff', { id: mockHandoff, action });
      if (action === 'verify') {
        notice('#mock-handoff-status', 'Mock account verified.');
        $('#mock-return').disabled = false;
      } else {
        $('#mock-handoff').close();
        await refreshMessages();
      }
    } catch (error) {
      notice('#mock-handoff-status', error.message, true);
      $(selector).disabled = false;
    }
  });
}

function showMessages(messages) {
  const signature = JSON.stringify(messages);
  if (signature === messageSignature) return;
  messageSignature = signature;
  const scroll = $('#chat-scroll');
  const follow = scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < 100 || !$('#messages').firstChild;
  $('#welcome').hidden = Boolean(messages.length);
  const list = $('#messages');
  let next = list.firstChild;
  const currentIds = new Set();
  for (const message of messages) {
    currentIds.add(message.id);
    const rendered = renderMessage(message);
    if (rendered === next) next = next.nextSibling;
    else list.insertBefore(rendered, next);
  }
  for (const [id, entry] of renderedMessages) {
    if (currentIds.has(id)) continue;
    entry.article.remove();
    renderedMessages.delete(id);
  }
  workLabel = messages.flatMap(item => item.work || []).find(step => step.status === 'running')?.title || '';
  updateWorking(messages.some(item => ['queued', 'running'].includes(item.status)));
  if (follow) scroll.scrollTop = scroll.scrollHeight;
}

async function refreshMessages() {
  const current = thread;
  if (!workspace || !current) return;
  const result = await api('messages?thread=' + encodeURIComponent(current));
  if (workspace && current === thread) {
    activity = result.activity;
    showMessages(result.messages);
    updateWorking(working);
    renderActivity();
    updateSource();
  }
}

const taskKinds = { reply: 'Chat reply', 'gmail-reply': 'Gmail draft', 'gmail-plan': 'Gmail follow-up', 'gmail-update': 'Gmail update',
  'gmail-savings': 'Potential savings', reminder: 'Reminder', 'reply-watch': 'Gmail watch',
  'public-watch': 'Web watch', browser: 'Browser handoff' };
const taskStates = { queued: 'Queued', running: 'Running', retry: 'Retry scheduled', waiting: 'Continue in chat',
  done: 'Completed', error: 'Couldn’t finish', returned: 'Control returned', cancelled: 'Cancelled' };
const taskDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function taskRow(title, detail, status, label, threadId) {
  const row = node('div', '', 'task-row');
  const information = node('div', '', 'task-description');
  information.append(node('strong', title), node('small', detail));
  if (threadId) {
    const open = node('button', '', 'task-link');
    open.type = 'button';
    open.setAttribute('aria-label', 'Open chat for ' + title);
    open.append(information);
    open.addEventListener('click', () => openThread(threadId));
    row.append(open);
  } else row.append(information);
  const badge = node('span', label, 'task-state');
  badge.dataset.state = status;
  row.append(badge);
  return row;
}

function renderTasks({ schedule, scheduled = [], active, recent }) {
  const renderRows = (target, entries, empty) => $(target).replaceChildren(...(entries.length ?
    entries.map(task => {
      const retry = task.status === 'queued' && task.retry_at > Date.now();
      const status = retry ? 'retry' : task.status;
      const detail = taskKinds[task.kind] + ' · ' + (retry ? 'Next attempt ' + taskDate.format(task.retry_at) : taskDate.format(task.created));
      return taskRow(task.title, detail, status, taskStates[status], task.thread);
    }) : [node('p', empty, 'task-empty')]));
  renderRows('#tasks-active', active, 'No tasks in progress.');
  renderRows('#tasks-recent', recent, 'Finished tasks will appear here.');
  const phases = { running: 'Checking now', preparing: 'Preparing follow-up', queued: 'Queued', error: 'Retry scheduled' };
  const times = schedule.connected
    ? [
        'Every ' + schedule.intervalMinutes + ' minutes',
        schedule.lastAt && 'Last checked ' + taskDate.format(schedule.lastAt),
        schedule.nextAt && !['running', 'queued'].includes(schedule.phase) && 'Next check ' + taskDate.format(schedule.nextAt)
      ].filter(Boolean).join(' · ')
    : 'Connect Gmail to schedule inbox reviews.';
  $('#tasks-schedule').replaceChildren(taskRow('Gmail inbox review', times,
    schedule.connected ? schedule.phase : 'inactive', schedule.connected ? phases[schedule.phase] || 'Scheduled' : 'Disconnected'),
  ...scheduled.map(item => taskRow(item.title, item.kind === 'public-watch' ? 'Next check ' + taskDate.format(item.created) :
    item.kind === 'reminder' ? taskDate.format(item.created) : 'Until ' + taskDate.format(item.created),
  'scheduled', 'Scheduled', item.thread)));
}

async function refreshTasks() {
  if (!workspace || $('#tasks').hidden) return;
  try {
    const result = await api('tasks');
    if (!workspace || $('#tasks').hidden) return;
    const signature = JSON.stringify(result);
    if (signature !== taskSignature) {
      renderTasks(result);
      taskSignature = signature;
    }
    notice('#tasks-status');
  } catch (error) {
    if (workspace && !$('#tasks').hidden) notice('#tasks-status', error.message, true);
  }
}

function openThread(id) {
  $('#activity-preview').close();
  thread = id;
  messageSignature = '';
  draftId = undefined;
  $('#allow-cloud').checked = false;
  updateSource();
  notice('#chat-error');
  showMessages([]);
  updateThreads();
  setView('chat');
  refreshMessages().catch(error => notice('#chat-error', error.message, true));
}

async function load() {
  if (managed) workspaceSession = await api('me');
  const state = await api('state');
  const [view, requested] = location.hash.slice(1).split('/');
  thread = state.threads.find(item => item.id === requested)?.id || state.mainThread;
  updateWorkspace(state);
  $('#workspace').hidden = false;
  $('#lock').hidden = true;
  const query = new URLSearchParams(location.search);
  if (query.get('connected')) notice('#apps-status', query.get('connected') + ' connected.');
  if (query.get('connection_error')) notice('#apps-status', query.get('connection_error'), true);
  setView(view);
  if (state.needsName) naming.showModal();
  await refreshMessages();
  if (!poll) poll = setInterval(async () => {
    if (polling) return;
    polling = true;
    try {
      if ($('#tasks').hidden) await refreshMessages();
      else await refreshTasks();
    } catch {} finally { polling = false; }
  }, 1200);
}

$('#unlock').addEventListener('submit', async event => {
  event.preventDefault();
  const button = event.submitter;
  button.disabled = true;
  notice('#unlock-error');
  try {
    const joining = authMode === 'join';
    const details = authMode === 'owner' ? { key: $('#workspace-key').value } :
      { username: $('#member-username').value, password: $('#member-password').value, ...(joining ? { invite:inviteToken } : {}) };
    await api(joining ? 'join' : 'login', details);
    $('#workspace-key').value = '';
    $('#member-password').value = '';
    if (joining) {
      inviteToken = '';
      authMode = 'member';
      history.replaceState({}, '', '#chat');
    }
    await load();
  } catch (error) {
    notice('#unlock-error', error.message, true);
  } finally {
    button.disabled = false;
  }
});
for (const button of all('[data-auth-mode]')) button.addEventListener('click', () => {
  $('#workspace-key').value = '';
  $('#member-password').value = '';
  notice('#unlock-error');
  authForm(button.dataset.authMode);
});

$('#logout').addEventListener('click', async () => {
  try { await api('logout', {}, managed ? 'auth/' : 'api/'); showLock(); }
  catch (error) { notice('#chat-error', error.message, true); }
});

for (const button of all('[data-view]')) button.addEventListener('click', () => {
  if (button.dataset.view === 'chat') openThread(workspace.mainThread);
  else setView(button.dataset.view);
});
for (const button of all('[data-prompt]')) button.addEventListener('click', () => {
  $('#prompt').value = button.dataset.prompt;
  $('#prompt').focus();
});
menu.addEventListener('click', () => {
  setDrawer(!sidebar.classList.contains('open'));
  menu.focus();
});
$('#nav-scrim').addEventListener('click', () => {
  setDrawer(false);
  menu.focus();
});
document.addEventListener('focusin', event => {
  if (sidebar.classList.contains('open') && event.target !== menu && !sidebar.contains(event.target)) setDrawer(false);
});
document.addEventListener('keydown', event => {
  if (!sidebar.classList.contains('open')) return;
  if (event.key === 'Escape') {
    setDrawer(false);
    menu.focus();
  } else if (event.key === 'Tab' && event.shiftKey && event.target === menu) setDrawer(false);
});
mobile.addEventListener('change', () => setDrawer(false));
$('#new').addEventListener('click', () => {
  openThread(crypto.randomUUID());
  $('#prompt').value = '';
  $('#prompt').focus();
});
$('#source').addEventListener('change', () => {
  $('#allow-cloud').checked = false;
  updateSource();
});
$('#allow-cloud').addEventListener('change', updateSource);
$('#prompt').addEventListener('keydown', event => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    if (!working && !sending) $('#message-form').requestSubmit();
  }
});
$('#message-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (working || sending) return;
  const prompt = $('#prompt').value.trim();
  if (!prompt) return;
  notice('#chat-error');
  const current = thread;
  const payload = { thread: current, prompt, app: $('#source').value, query: $('#query').hidden ? '' : $('#query').value,
    provider: workspace.models.active, allowCloud: !$('#model-consent').hidden && $('#allow-cloud').checked,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone };
  const signature = JSON.stringify(payload);
  if (signature !== draftText || !draftId) draftId = crypto.randomUUID();
  draftText = signature;
  sending = true;
  $('#send').disabled = true;
  try {
    await api('message', { ...payload, id: draftId });
    if (current === thread) {
      $('#prompt').value = '';
      $('#source').value = '';
      $('#query').value = '';
      $('#allow-cloud').checked = false;
      updateSource();
      draftId = undefined;
    }
    updateWorkspace(await api('state'));
    await refreshMessages();
  } catch (error) {
    notice('#chat-error', error.message, true);
  } finally {
    sending = false;
    $('#send').disabled = working;
  }
});

$('#model-provider').addEventListener('change', () => {
  notice('#model-status');
  $('#model-key').value = '';
  renderModelSettings();
});
$('#model-settings').addEventListener('submit', event => {
  event.preventDefault();
  void changeModel('save');
});
$('#use-model').addEventListener('click', () => void changeModel('use'));
$('#remove-model-key').addEventListener('click', () => void changeModel('remove'));

naming.addEventListener('cancel', event => event.preventDefault());
$('#name-form').addEventListener('submit', async event => {
  event.preventDefault();
  const button = event.submitter;
  button.disabled = true;
  notice('#name-status');
  try {
    updateWorkspace(await api('preferences', { name: $('#first-name').value }));
    naming.close();
    if (!$('#chat').hidden) $('#prompt').focus();
    else {
      const panel = $('.content:not([hidden])');
      panel.tabIndex = -1;
      panel.focus({ preventScroll: true });
    }
  } catch (error) {
    notice('#name-status', error.message, true);
  } finally {
    button.disabled = false;
  }
});

$('#preferences').addEventListener('submit', async event => {
  event.preventDefault();
  try {
    const result = await api('preferences', { name: $('#dot-name').value, color: $('#dot-color').value, memory: $('#memory').value });
    updateWorkspace(result);
    messageSignature = '';
    notice('#settings-status', 'Preferences saved.');
  } catch (error) {
    notice('#settings-status', error.message, true);
  }
});

$('#create-invite').addEventListener('click', async event => {
  const button = event.currentTarget;
  button.disabled = true;
  notice('#member-status');
  try {
    const invite = await api('members', { action:'invite' });
    $('#invite-link').value = location.origin + '/#join/' + invite.token;
    $('#invite-output').hidden = false;
    notice('#member-status', 'Share this link with the person you want to invite.');
  } catch (error) {
    notice('#member-status', error.message, true);
  } finally {
    button.disabled = false;
  }
});
$('#copy-invite').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('#invite-link').value);
    notice('#member-status', 'Invite link copied.');
  } catch {
    $('#invite-link').select();
  }
});

$('#browser-form').addEventListener('submit', async event => {
  event.preventDefault();
  try {
    const value = $('#browser-url').value.trim();
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(value) ? value : 'https://' + value);
    if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Enter a valid HTTPS website URL.');
    await api('browser/request', { thread, url: url.href });
    setView('chat');
    await refreshMessages();
  } catch (error) {
    notice('#browser-status', error.message, true);
  }
});

if (inviteToken) showLock();
else load().catch(() => {
  if ($('#lock').hidden) showLock();
});
