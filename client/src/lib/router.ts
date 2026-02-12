export function getRoomCodeFromURL(): string | null {
  const match = window.location.pathname.match(/^\/join\/([A-Z]{4})$/i);
  return match ? match[1].toUpperCase() : null;
}

export function setRoomCodeInURL(code: string): void {
  const path = `/join/${code}`;
  if (window.location.pathname !== path) {
    window.history.replaceState(null, '', path);
  }
}

export function clearRoomCodeFromURL(): void {
  if (window.location.pathname !== '/') {
    window.history.replaceState(null, '', '/');
  }
}
