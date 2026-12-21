import { useEffect, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import strings from '../../content/i18n/strings.json';
import {
  type ByokProvider,
  clearByokSettings,
} from '../narrative/byokRealizer';
import { useGameStore } from '../store/gameStore';

export function SettingsModal() {
  const {
    language,
    settingsOpen,
    byokSettings,
    closeSettings,
    updateByokSettings,
  } = useGameStore();

  const [enabled, setEnabled] = useState(byokSettings.enabled);
  const [provider, setProvider] = useState<ByokProvider>(byokSettings.provider);
  const [apiKey, setApiKey] = useState(byokSettings.apiKey);
  const [model, setModel] = useState(byokSettings.model);
  const [endpointUrl, setEndpointUrl] = useState(byokSettings.endpointUrl);

  useEffect(() => {
    if (settingsOpen) {
      setEnabled(byokSettings.enabled);
      setProvider(byokSettings.provider);
      setApiKey(byokSettings.apiKey);
      setModel(byokSettings.model);
      setEndpointUrl(byokSettings.endpointUrl);
    }
  }, [settingsOpen, byokSettings]);

  if (!settingsOpen) return null;

  const t = strings[language];

  const handleSave = () => {
    updateByokSettings({
      enabled,
      provider,
      apiKey: apiKey.trim(),
      model:
        model.trim() ||
        (provider === 'gemini' ? 'gemini-2.0-flash' : 'gpt-4o-mini'),
      endpointUrl: endpointUrl.trim(),
    });
    closeSettings();
  };

  const handleReset = () => {
    const defaults = clearByokSettings();
    updateByokSettings(defaults);
    setEnabled(defaults.enabled);
    setProvider(defaults.provider);
    setApiKey(defaults.apiKey);
    setModel(defaults.model);
    setEndpointUrl(defaults.endpointUrl);
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={t.settings.title}
    >
      <div className="modal-card">
        <header className="modal-header">
          <div>
            <h2 className="modal-title">
              <Sparkles size={18} style={{ display: 'inline', marginInlineEnd: 6 }} />
              {t.settings.title}
            </h2>
            <p className="modal-subtitle">{t.settings.subtitle}</p>
          </div>
          <button
            type="button"
            className="btn-secondary"
            onClick={closeSettings}
            aria-label={t.actions.close}
          >
            <X size={16} />
          </button>
        </header>

        <div className="settings-form" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', marginTop: '0.75rem' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
            />
            <span>{t.settings.enableByok}</span>
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            <span>{t.settings.providerLabel}</span>
            <select
              value={provider}
              onChange={(e) => {
                const next = e.target.value as ByokProvider;
                setProvider(next);
                if (!model || model === 'gemini-2.0-flash' || model === 'gpt-4o-mini') {
                  setModel(next === 'gemini' ? 'gemini-2.0-flash' : 'gpt-4o-mini');
                }
              }}
              style={{ padding: '0.45rem', borderRadius: 6 }}
            >
              <option value="gemini">Google Gemini API</option>
              <option value="openai_compatible">OpenAI-Compatible API</option>
            </select>
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            <span>{t.settings.apiKeyLabel}</span>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={t.settings.apiKeyPlaceholder}
              autoComplete="off"
              style={{ padding: '0.45rem', borderRadius: 6 }}
            />
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            <span>{t.settings.modelLabel}</span>
            <input
              type="text"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder={provider === 'gemini' ? 'gemini-2.0-flash' : 'gpt-4o-mini'}
              style={{ padding: '0.45rem', borderRadius: 6 }}
            />
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            <span>{t.settings.endpointLabel}</span>
            <input
              type="url"
              value={endpointUrl}
              onChange={(e) => setEndpointUrl(e.target.value)}
              placeholder={t.settings.endpointPlaceholder}
              style={{ padding: '0.45rem', borderRadius: 6 }}
            />
          </label>

          <p className="modal-subtitle" style={{ fontSize: '0.82rem', margin: 0 }}>
            {t.settings.privacyNote}
          </p>

          <div className="dialogue-actions" style={{ justifyContent: 'space-between', marginTop: '0.5rem' }}>
            <button type="button" className="btn-secondary" onClick={handleReset}>
              {t.settings.clearKey}
            </button>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button type="button" className="btn-secondary" onClick={closeSettings}>
                {t.actions.cancel}
              </button>
              <button type="button" className="btn-primary" onClick={handleSave}>
                {t.settings.saveSettings}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
