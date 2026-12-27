import React, { createContext, useContext, useState, useEffect } from 'react';
import axios from 'axios';
import { useLiveSync } from '../hooks/useLiveSync';

const AuthContext = createContext();

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth muss innerhalb von AuthProvider verwendet werden');
  }
  return context;
}

export function AuthProvider({ children }) {
  const [authenticated, setAuthenticated] = useState(false);
  const [helfer, setHelfer] = useState(false);
  const [loading, setLoading] = useState(true);

  // Ist der Server nicht erreichbar, bleibt der bisherige Stand erhalten, damit ein
  // Netzaussetzer niemanden auf den Login wirft.
  const checkAuth = async () => {
    try {
      const response = await axios.get('/api/auth/status');
      setAuthenticated(response.data.authenticated);
      setHelfer(response.data.helfer);
      setLoading(false);
      return true;
    } catch (error) {
      console.error('Auth-Status-Check fehlgeschlagen:', error);
      return false;
    }
  };

  useEffect(() => {
    let retry;
    let stopped = false;
    const start = async () => {
      if (!(await checkAuth()) && !stopped) retry = setTimeout(start, 3000);
    };
    start();
    return () => {
      stopped = true;
      clearTimeout(retry);
    };
  }, []);

  useLiveSync(checkAuth);

  // Läuft die Anmeldung ab, antwortet der Server mit 401. Dann wieder den
  // Login-Dialog zeigen, statt dass Speichern still fehlschlägt.
  useEffect(() => {
    const interceptor = axios.interceptors.response.use(
      (response) => response,
      (error) => {
        const url = error?.config?.url || '';
        if (error?.response?.data?.pinErforderlich) {
          setHelfer(false);
          setAuthenticated(false);
        } else if (error?.response?.status === 401 && !url.startsWith('/api/auth/')) {
          setAuthenticated(false);
        }
        return Promise.reject(error);
      }
    );
    return () => axios.interceptors.response.eject(interceptor);
  }, []);

  // Die Live-Verbindung neu aufbauen, damit der Server sie als angemeldet erkennt
  // (z.B. für den Timer der Moderation).
  const reconnectSocket = () => {
    const socket = window.socket;
    if (socket) {
      socket.disconnect();
      socket.connect();
    }
  };

  const login = async (password) => {
    try {
      await axios.post('/api/auth/login', { password });
      setAuthenticated(true);
      reconnectSocket();
      return { success: true };
    } catch (error) {
      return { 
        success: false, 
        error: error.response?.data?.error || 'Login fehlgeschlagen' 
      };
    }
  };

  const loginHelfer = async (pin) => {
    try {
      await axios.post('/api/auth/helfer', { pin });
      setHelfer(true);
      reconnectSocket();
      return { success: true };
    } catch (error) {
      return {
        success: false,
        error: error.response?.data?.error || 'Der Server ist gerade nicht erreichbar.'
      };
    }
  };

  const logout = async () => {
    try {
      await axios.post('/api/auth/logout');
      setAuthenticated(false);
      reconnectSocket();
      return { success: true };
    } catch (error) {
      console.error('Logout fehlgeschlagen:', error);
      return { success: false };
    }
  };

  const changePassword = async (currentPassword, newPassword) => {
    try {
      await axios.post('/api/auth/change-password', { currentPassword, newPassword });
      return { success: true };
    } catch (error) {
      return {
        success: false,
        error: error.response?.data?.error || 'Passwort-Änderung fehlgeschlagen'
      };
    }
  };

  const value = {
    authenticated,
    helfer,
    loading,
    login,
    loginHelfer,
    logout,
    changePassword,
    checkAuth
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
