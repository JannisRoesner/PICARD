import { useContext, useEffect, useRef } from 'react';
import { SocketContext } from '../context/SocketContext';

// Hält eine Ansicht aktuell, auch nach WLAN-Aussetzern, Standby oder Server-Neustart.
// Ruft onSync nach jedem (Wieder-)Verbinden auf und, falls intervalMs gesetzt ist,
// zusätzlich regelmäßig als Sicherheitsnetz.
export function useLiveSync(onSync, intervalMs = 0) {
  const socket = useContext(SocketContext);
  const callbackRef = useRef(onSync);
  callbackRef.current = onSync;

  useEffect(() => {
    if (!socket) return undefined;
    const run = () => callbackRef.current();
    socket.on('connect', run);
    const interval = intervalMs ? setInterval(run, intervalMs) : null;
    return () => {
      socket.off('connect', run);
      if (interval) clearInterval(interval);
    };
  }, [socket, intervalMs]);
}
