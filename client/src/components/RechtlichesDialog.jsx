import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { setRechtliches } from './RechtlicheLinks';
import './PasswordChangeDialog.css';

function RechtlichesDialog({ onClose }) {
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    axios.get('/api/rechtliches')
      .then(({ data }) => setForm(data))
      .catch(() => setError('Die Angaben konnten nicht geladen werden.'));
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSaving(true);
    try {
      const { data } = await axios.put('/api/rechtliches', form);
      setForm(data);
      setRechtliches(data);
      setSuccess('Gespeichert.');
    } catch (err) {
      setError(err.response?.data?.error || 'Die Angaben konnten nicht gespeichert werden.');
    } finally {
      setSaving(false);
    }
  };

  const field = (name) => ({
    id: `rechtliches-${name}`,
    value: form[name],
    disabled: saving,
    onChange: (e) => setForm((prev) => ({ ...prev, [name]: e.target.value }))
  });

  return (
    <div className="password-dialog-overlay" onClick={onClose}>
      <div className="password-dialog" style={{ maxWidth: 560, maxHeight: '92vh', overflowY: 'auto' }} onClick={(e) => e.stopPropagation()}>
        <div className="password-dialog-header">
          <h2>Impressum und Datenschutz</h2>
          <button className="password-dialog-close" onClick={onClose}>✕</button>
        </div>
        <p>
          Diese Angaben sind öffentlich. Sie stehen auf der{' '}
          <a href="/datenschutz" target="_blank" rel="noopener noreferrer" style={{ color: '#fbbf24' }}>Datenschutzseite</a>,
          der Impressum-Link zusätzlich auf der Login-Seite, im Menü und auf den öffentlichen Seiten.
          Ohne Link wird kein Impressum angezeigt.
        </p>
        {form && (
          <form onSubmit={handleSubmit}>
            <div className="password-form-group">
              <label htmlFor="rechtliches-impressumUrl">Link zum Impressum:</label>
              <input type="url" autoComplete="off" maxLength={500} placeholder="https://" {...field('impressumUrl')} />
            </div>
            <div className="password-form-group">
              <label htmlFor="rechtliches-verantwortlicher">Verantwortlicher (Name, Anschrift, E-Mail):</label>
              <textarea rows={4} maxLength={1000} placeholder={'Musterverein e.V.\nMusterstraße 1, 12345 Musterstadt\nvorstand@example.de'} {...field('verantwortlicher')} />
            </div>
            <div className="password-form-group">
              <label htmlFor="rechtliches-hosting">Hosting und Server-Protokolle:</label>
              <textarea rows={3} maxLength={1000} placeholder="Wer betreibt den Server, und wie lange speichert der Webserver IP-Adressen?" {...field('hosting')} />
            </div>
            <div className="password-form-group">
              <label htmlFor="rechtliches-speicherdauer">Speicherdauer und Backups:</label>
              <textarea rows={3} maxLength={1000} placeholder="Wann werden Sitzungen gelöscht, und wie lange gibt es Backups?" {...field('speicherdauer')} />
            </div>
            {error && <div className="password-error">{error}</div>}
            {success && <div className="password-success">{success}</div>}
            <div className="password-dialog-buttons">
              <button type="submit" disabled={saving}>Speichern</button>
            </div>
          </form>
        )}
        {!form && error && <div className="password-error">{error}</div>}
      </div>
    </div>
  );
}

export default RechtlichesDialog;
