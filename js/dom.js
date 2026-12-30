// Patch a container to match an HTML string, keeping existing nodes where possible.
// Profile iframes reload if re-created or moved, so innerHTML is not an option.
const keyOf = (node) => (node.nodeType === 1 ? node.getAttribute('data-key') : null);

function syncAttributes(from, to) {
  for (const { name } of [...from.attributes]) {
    if (!to.hasAttribute(name)) from.removeAttribute(name);
  }
  for (const { name, value } of [...to.attributes]) {
    if (from.getAttribute(name) !== value) from.setAttribute(name, value);
  }
}

function patch(parent, next) {
  const wanted = [...next.childNodes];
  wanted.forEach((node, i) => {
    let old = parent.childNodes[i];
    const key = keyOf(node);
    if (old && keyOf(old) !== key) {
      let j = i;
      while (j < parent.childNodes.length && keyOf(parent.childNodes[j]) !== key) j++;
      if (key !== null && j < parent.childNodes.length) {
        while (parent.childNodes[i] !== parent.childNodes[j] && j > i) {
          parent.childNodes[i].remove();
          j--;
        }
        old = parent.childNodes[i];
      } else {
        parent.insertBefore(node, old);
        return;
      }
    }
    if (!old) parent.appendChild(node);
    else if (old.nodeType !== node.nodeType || old.nodeName !== node.nodeName) old.replaceWith(node);
    else if (node.nodeType === 1) {
      syncAttributes(old, node);
      patch(old, node);
    } else if (old.nodeValue !== node.nodeValue) old.nodeValue = node.nodeValue;
  });
  while (parent.childNodes.length > wanted.length) parent.lastChild.remove();
}

export function morph(container, html) {
  const template = document.createElement('template');
  template.innerHTML = html.trim();
  patch(container, template.content);
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
