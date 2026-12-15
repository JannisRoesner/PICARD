import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import GastPinnwand from './components/GastPinnwand';

// Links für Mitwirkende (/pinnwand/<schlüssel>) laufen ohne Login, Menü und
// Live-Verbindung der restlichen App.
const isGastPinnwand = window.location.pathname.startsWith('/pinnwand/');

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    {isGastPinnwand ? <GastPinnwand /> : <App />}
  </React.StrictMode>
);