import React from 'react';
import ReactDOM from 'react-dom/client';
// Schriften liegen auf dem eigenen Server, damit keine Besucherdaten an Google gehen.
import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import './index.css';
import App from './App';
import GastPinnwand from './components/GastPinnwand';
import Datenschutz from './components/Datenschutz';

// Links für Mitwirkende (/pinnwand/<schlüssel>) und die Datenschutzseite laufen ohne Login, Menü und
// Live-Verbindung der restlichen App.
const isGastPinnwand = window.location.pathname.startsWith('/pinnwand/');

const isDatenschutz = /^\/datenschutz\/?$/.test(window.location.pathname);

const getPage = () => {
  if (isGastPinnwand) return <GastPinnwand />;
  if (isDatenschutz) return <Datenschutz />;
  return <App />;
};

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    {getPage()}
  </React.StrictMode>
);