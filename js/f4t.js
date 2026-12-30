// Free4Talk External App bridge (window.postMessage).
// Protocol: https://github.com/daoquangphuong/app-store/blob/main/Integration-Protocol.md
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
// On localhost the bundled simulator (dev/) is the parent; everywhere else only Free4Talk is trusted.
export const PARENT_ORIGIN = LOCAL ? location.origin : 'https://www.free4talk.com';
export const EMBEDDED = window.parent !== window;
export const SIMULATED = LOCAL && EMBEDDED;

export function connect(handlers) {
  window.addEventListener('message', (event) => {
    if (event.source !== window.parent || event.origin !== PARENT_ORIGIN) return;
    const m = event.data;
    if (!m || typeof m !== 'object') return;
    if (m.cmd === 'ME') handlers.me(m.data);
    else if (m.cmd === 'PARTICIPANT_LIST') handlers.participants(m.data);
    else if (m.cmd === 'DISPLAY_MODE') handlers.displayMode(m.data);
    else if (m.cmd === 'READY') handlers.ready();
    else if (m.cmd === 'MESSAGE') handlers.message(m.from, m.data);
  });
  window.parent.postMessage({ cmd: 'READY' }, PARENT_ORIGIN);
}

export function sendTo(to, data) {
  window.parent.postMessage({ cmd: 'MESSAGE', protocol: 'TCP', to, data }, PARENT_ORIGIN);
}

// Names and avatars are only ever rendered by Free4Talk's own profile iframe.
export function profileURL(type, id, style = {}) {
  const query = new URLSearchParams({ type, id, ...style });
  return `https://www.free4talk.com/external-app-client.html?${query}`;
}
