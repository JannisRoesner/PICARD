const CHECK_TIMEOUT_MS = 4000;
const CHECK_INTERVAL_MS = 30000;

// Handys und Tablets frieren Verbindungen im Standby ein, ohne dass der Browser es
// merkt. Beim Aufwachen, bei neuem Netz und alle 30 Sekunden wird die Verbindung
// deshalb geprüft und bei Bedarf neu aufgebaut.
export function keepSocketAlive(socket) {
  let checking = false;

  const reconnect = () => {
    socket.disconnect();
    socket.connect();
  };

  const check = () => {
    if (!socket.connected) {
      socket.connect();
      return;
    }
    if (checking) return;
    checking = true;
    socket.timeout(CHECK_TIMEOUT_MS).emit('lebenszeichen', (error) => {
      checking = false;
      if (error && socket.connected) reconnect();
    });
  };

  const handleVisible = () => { if (document.visibilityState === 'visible') check(); };
  // Trennt der Server aktiv, verbindet socket.io nicht von selbst neu.
  const handleDisconnect = (reason) => {
    if (reason === 'io server disconnect') setTimeout(() => socket.connect(), 1000);
  };

  document.addEventListener('visibilitychange', handleVisible);
  window.addEventListener('pageshow', check);
  window.addEventListener('online', check);
  socket.on('disconnect', handleDisconnect);
  const interval = setInterval(check, CHECK_INTERVAL_MS);

  return () => {
    document.removeEventListener('visibilitychange', handleVisible);
    window.removeEventListener('pageshow', check);
    window.removeEventListener('online', check);
    socket.off('disconnect', handleDisconnect);
    clearInterval(interval);
  };
}
