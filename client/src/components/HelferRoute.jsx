import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import RechtlicheLinks from './RechtlicheLinks';
import './LoginDialog.css';

// Schützt die Helfer-Ansichten mit der Helfer-PIN. Ohne gesetzte PIN bleiben sie offen.
function HelferRoute({ children }) {
  const { authenticated, helfer, loading } = useAuth();
  if (loading) {
    return <div style={{ textAlign: 'center', padding: '40vh 20px 0', color: '#666' }}>Lade...</div>;
  }
  return authenticated || helfer ? children : <PinDialog />;
}

function PinDialog() {
  const { loginHelfer } = useAuth();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    const result = await loginHelfer(pin.trim());
    setLoading(false);
    if (!result.success) {
      setError(result.error);
      setPin('');
    }
  };

  return (
    <div className="login-dialog-overlay">
      <div className="login-dialog">
        <h2>Helfer-PIN</h2>
        <p>Bitte gib die PIN ein. Dieses Gerät merkt sie sich danach.</p>
        <form onSubmit={handleSubmit}>
          <div className="login-form-group">
            <label htmlFor="helfer-pin">PIN:</label>
            <input
              id="helfer-pin"
              type="password"
              inputMode="numeric"
              autoComplete="off"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              autoFocus
              disabled={loading}
              placeholder="PIN eingeben"
            />
          </div>
          {error && <div className="login-error">{error}</div>}
          <button type="submit" disabled={loading || !pin.trim()}>
            {loading ? 'Prüfe...' : 'Weiter'}
          </button>
        </form>
        <RechtlicheLinks style={{ color: '#666', marginTop: '1rem' }} />
      </div>
    </div>
  );
}

export default HelferRoute;
