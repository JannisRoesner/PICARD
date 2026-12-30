import React, { useEffect, useState } from 'react';
import axios from 'axios';
import './PasswordChangeDialog.css';

function HelferPinDialog({ onClose }) {
  const [savedPin, setSavedPin] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    axios.get('/api/auth/helfer-pin')
      .then(({ data }) => {
        setSavedPin(data.pin || '');
        setPin(data.pin || '');
      })
      .catch(() => setError('Die PIN konnte nicht geladen werden.'))
      .finally(() => setLoading(false));
  }, []);

  const save = async (nextPin) => {
    setError('');
    setSuccess('');
    setLoading(true);
    try {
      await axios.put('/api/auth/helfer-pin', { pin: nextPin });
      setSavedPin(nextPin);
      setPin(nextPin);
      setSuccess(nextPin
        ? 'PIN gespeichert. Alle Helfer-Geräte müssen sie einmal eingeben.'
        : 'PIN entfernt. Der Chat ist jetzt ohne PIN erreichbar.');
    } catch (err) {
      setError(err.response?.data?.error || 'Die PIN konnte nicht gespeichert werden.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    save(pin.trim());
  };

  return (
    <div className="password-dialog-overlay" onClick={onClose}>
      <div className="password-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="password-dialog-header">
          <h2>Helfer-PIN</h2>
          <button className="password-dialog-close" type="button" aria-label="Schließen" onClick={onClose}>✕</button>
        </div>
        <form onSubmit={handleSubmit}>
          <p>
            Schützt den Zettel-Chat sowie die Ansichten Elferrat, Kulissen und Sitzungsablauf.
            Jedes Gerät braucht sie nur einmal. Trage dieselbe PIN auch in SPOCK2 ein.
            {!loading && !savedPin && <strong> Aktuell ist keine PIN gesetzt, der Chat ist offen.</strong>}
          </p>
          <div className="password-form-group">
            <label htmlFor="helferPin">PIN (6 bis 12 Ziffern):</label>
            <input
              id="helferPin"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              pattern="[0-9]{6,12}"
              title="6 bis 12 Ziffern"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              disabled={loading}
              required
            />
          </div>
          {error && <div className="password-error">{error}</div>}
          {success && <div className="password-success">{success}</div>}
          <div className="password-dialog-buttons">
            {savedPin && (
              <button type="button" onClick={() => save('')} disabled={loading}>PIN entfernen</button>
            )}
            <button type="submit" disabled={loading || !pin.trim() || pin.trim() === savedPin}>
              Speichern
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default HelferPinDialog;
