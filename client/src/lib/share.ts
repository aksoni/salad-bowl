// Phones reach the game over plain http on the home network, where browsers switch off both the
// share sheet and the clipboard API (they need https). These fall back so the buttons still work.

export function canShare(): boolean {
  return typeof navigator.share === 'function';
}

// Resolves false if the player closed the share sheet without sharing
export async function shareLink(url: string, text: string): Promise<boolean> {
  try {
    await navigator.share({ title: 'Salad Bowl', text, url });
    return true;
  } catch {
    return false;
  }
}

export async function copyText(text: string): Promise<boolean> {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fall back below
    }
  }
  // Older way that still works over http: select the text in a hidden box and copy it
  const box = document.createElement('textarea');
  box.value = text;
  box.setAttribute('readonly', '');
  box.style.position = 'fixed';
  box.style.opacity = '0';
  document.body.appendChild(box);
  box.select();
  box.setSelectionRange(0, text.length);
  let copied = false;
  try {
    copied = document.execCommand('copy');
  } catch {
    copied = false;
  }
  box.remove();
  return copied;
}

// A link made on localhost only opens on this computer, never on a friend's phone
export function isLocalOnlyAddress(): boolean {
  return ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
}
