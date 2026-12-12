const get = id => document.getElementById(id);
export function browserPanel(api, refresh) {
  const dialog = get('browser-dialog');
  const preview = get('remote-preview');
  const text = get('remote-text');
  const address = get('remote-address');
  const site = get('remote-site');
  const status = get('remote-status');
  let active;
  let picture;
  let timer;
  let pointer;
  let sending = false;
  let ready = false;
  let width = 1024;
  let height = 768;

  function reset() {
    active = undefined;
    ready = false;
    clearTimeout(timer);
    if (picture) URL.revokeObjectURL(picture);
    picture = undefined;
    preview.removeAttribute('src');
    preview.hidden = true;
    text.value = '';
    address.value = '';
    get('share-page').checked = false;
    if (dialog.open) dialog.close();
  }

  async function frame(current) {
    if (active !== current || !ready) return;
    try {
      const response = await fetch('./api/browser/frame?id=' + encodeURIComponent(current.id), { cache: 'no-store' });
      if (!response.ok) throw new Error((await response.json()).error || 'The browser preview is unavailable.');
      const blob = await response.blob();
      if (active !== current) return;
      if (picture) URL.revokeObjectURL(picture);
      picture = URL.createObjectURL(blob);
      preview.src = picture;
      preview.hidden = false;
      current.site = response.headers.get('X-Beacon-Browser-Site') || '';
      site.textContent = current.site || 'Page loading…';
      timer = setTimeout(() => void frame(current), 650);
    } catch (error) {
      if (active !== current) return;
      ready = false;
      status.textContent = error.message;
    }
  }

  async function open(id) {
    if (active) return;
    const current = { id, site: '' };
    active = current;
    site.textContent = 'Connecting…';
    status.textContent = 'Opening your server browser…';
    dialog.showModal();
    try {
      const { viewport } = await api('browser/handoff', {
        id, action:'open', compact:matchMedia('(max-width: 620px)').matches
      });
      if (active !== current) {
        await api('browser/handoff', { id, action: 'pause' }).catch(() => {});
        return;
      }
      width = viewport.width;
      height = viewport.height;
      preview.width = width;
      preview.height = height;
      ready = true;
      status.textContent = '';
      void frame(current);
    } catch (error) {
      if (active === current) status.textContent = error.message;
    }
  }

  async function send(type, input) {
    if (!active || !ready || sending) return;
    const current = active;
    if (type === 'text' && !current.site) {
      status.textContent = 'Wait for the website address before typing.';
      return;
    }
    sending = true;
    status.textContent = '';
    try {
      await api('browser/handoff', { id: current.id, action: 'input', event: {
        type, ...input, ...(type === 'text' ? { expectedSite:current.site } : {})
      } });
    } catch (error) {
      if (active === current) status.textContent = error.message;
    } finally {
      sending = false;
    }
  }

  async function finish(action) {
    if (!active || sending) return;
    if (action === 'return' && !ready) {
      status.textContent = 'Open the browser again before returning control.';
      return;
    }
    const current = active;
    if (action === 'pause') reset();
    sending = true;
    try {
      await api('browser/handoff', { id: current.id, action, share: action === 'return' && get('share-page').checked });
      if (active === current) reset();
      await refresh();
    } catch (error) {
      if (active === current) status.textContent = error.message;
    } finally {
      sending = false;
    }
  }

  function point(event) {
    const rect = preview.getBoundingClientRect();
    return {
      x: Math.min(width - 1, Math.max(0, (event.clientX - rect.left) * width / rect.width)),
      y: Math.min(height - 1, Math.max(0, (event.clientY - rect.top) * height / rect.height))
    };
  }
  preview.addEventListener('pointerdown', event => {
    pointer = point(event);
    preview.setPointerCapture(event.pointerId);
  });
  preview.addEventListener('pointerup', event => {
    if (!pointer) return;
    const end = point(event);
    const delta = pointer.y - end.y;
    pointer = undefined;
    if (Math.abs(delta) > 30) void send('scroll', { ...end, delta });
    else void send('click', end);
  });
  preview.addEventListener('pointercancel', () => { pointer = undefined; });
  preview.addEventListener('wheel', event => {
    event.preventDefault();
    const delta = Math.max(-1500, Math.min(1500, event.deltaY));
    void send('scroll', { ...point(event), delta });
  }, { passive: false });
  const keys = new Set(['Enter', 'Tab', 'Escape', 'Backspace', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown']);
  preview.addEventListener('keydown', event => {
    if (keys.has(event.key) && event.key !== 'Tab' && event.key !== 'Escape') {
      event.preventDefault();
      void send('key', { key: event.key, shift: event.shiftKey });
    }
  });
  for (const button of document.querySelectorAll('[data-browser-key]')) {
    button.addEventListener('click', () => void send('key', { key: button.dataset.browserKey }));
  }
  for (const button of document.querySelectorAll('[data-browser-scroll]')) {
    button.addEventListener('click', () => void send('scroll', { x: width / 2, y: height / 2, delta: Number(button.dataset.browserScroll) }));
  }
  get('remote-address-form').addEventListener('submit', event => {
    event.preventDefault();
    if (active) active.site = '';
    void send('navigate', { url: address.value.trim() });
  });
  get('remote-text-form').addEventListener('submit', event => {
    event.preventDefault();
    const value = text.value;
    text.value = '';
    void send('text', { text: value });
  });
  get('pause-browser').addEventListener('click', () => void finish('pause'));
  get('return-browser').addEventListener('click', () => void finish('return'));
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    void finish('pause');
  });
  return { open, reset };
}
