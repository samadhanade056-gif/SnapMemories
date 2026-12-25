const $ = (id) => document.getElementById(id);

function formatSpeed(bps = 0) {
  if (bps <= 0) return '0 KB/s';
  if (bps >= 1024 * 1024) return `${(bps / (1024 * 1024)).toFixed(1)} MB/s`;
  return `${Math.round(bps / 1024)} KB/s`;
}

function render(state) {
  const pill = $('status-pill');
  pill.className = 'status-pill';
  if (state.paused) {
    pill.textContent = 'Paused';
  } else if (state.connectionStatus === 'online') {
    pill.textContent = 'Connected';
    pill.classList.add('online');
  } else if (state.connectionStatus === 'error') {
    pill.textContent = 'Retry Pending';
    pill.classList.add('error');
  } else {
    pill.textContent = 'Disconnected';
  }

  $('event-label').textContent = state.hasToken
    ? `${state.eventLabel} · ${state.shooterLabel}`
    : 'Paste a desktop token to connect';

  $('connect-card').classList.toggle('hidden', state.hasToken);
  $('controls-card').classList.toggle('hidden', !state.hasToken);

  $('folder-path').textContent = state.watchFolder || 'No folder selected';
  $('resize-toggle').checked = Boolean(state.resizeEnabled);
  $('stat-sent').textContent = (state.totalSent || 0).toLocaleString();
  $('stat-speed').textContent = formatSpeed(state.speedBytesPerSec);
  $('stat-errors').textContent = String(state.counts?.failed || 0);
  $('pause-btn').textContent = state.paused ? 'Resume' : 'Pause';

  const queue = state.queue || [];
  $('queue-count').textContent = String(queue.length);

  const listEl = $('queue-list');
  if (queue.length === 0) {
    listEl.innerHTML =
      '<p class="empty-msg">Select a tethered folder to start watching for new JPEG files.</p>';
    return;
  }

  listEl.innerHTML = queue
    .map(
      (item) => `
      <div class="queue-item">
        <div style="min-width:0;flex:1;">
          <div class="queue-item-name" title="${item.filename}">${item.filename}</div>
          ${item.error ? `<div class="queue-item-err">${item.error}</div>` : ''}
        </div>
        <span class="badge ${item.status}">${item.status}</span>
      </div>
    `
    )
    .join('');
}

$('connect-btn').addEventListener('click', async () => {
  const errEl = $('connect-error');
  errEl.classList.add('hidden');
  try {
    const state = await window.uploader.connectToken({
      serverUrl: $('server-url').value,
      rawToken: $('token-input').value,
    });
    render(state);
  } catch (err) {
    errEl.textContent = err.message || 'Could not connect token.';
    errEl.classList.remove('hidden');
  }
});

$('pick-folder-btn').addEventListener('click', async () => {
  render(await window.uploader.pickFolder());
});

$('resize-toggle').addEventListener('change', async (e) => {
  render(await window.uploader.setResize({ enabled: e.target.checked, maxEdge: 2500 }));
});

$('pause-btn').addEventListener('click', async () => {
  const current = await window.uploader.getState();
  render(await window.uploader.setPaused(!current.paused));
});

$('retry-btn').addEventListener('click', async () => {
  render(await window.uploader.retryAll());
});

$('clear-btn').addEventListener('click', async () => {
  render(await window.uploader.clearCompleted());
});

$('disconnect-btn').addEventListener('click', async () => {
  render(await window.uploader.disconnect());
});

window.uploader.onStateUpdate(render);
window.uploader.getState().then(render);
