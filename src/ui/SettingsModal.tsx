import { type ChangeEvent, useEffect, useState } from 'react';
import { Download, PackagePlus, RotateCcw, Sparkles, Trash2, Upload, X } from 'lucide-react';
import strings from '../../content/i18n/strings.json';
import {
  type ByokProvider,
  clearByokSettings,
} from '../narrative/byokRealizer';
import { SAMPLE_ALEXANDRIA_1947_MOD_PATCH } from '../sim/rules';
import { useGameStore } from '../store/gameStore';

export function SettingsModal() {
  const {
    language,
    settingsOpen,
    byokSettings,
    activeRulePack,
    activeModPatches,
    closeSettings,
    updateByokSettings,
    importRulePackMod,
    loadSampleRulePackMod,
    removeRulePackMod,
    resetRulePackMods,
  } = useGameStore();

  const [enabled, setEnabled] = useState(byokSettings.enabled);
  const [provider, setProvider] = useState<ByokProvider>(byokSettings.provider);
  const [apiKey, setApiKey] = useState(byokSettings.apiKey);
  const [model, setModel] = useState(byokSettings.model);
  const [endpointUrl, setEndpointUrl] = useState(byokSettings.endpointUrl);

  const [modJsonInput, setModJsonInput] = useState('');
  const [modFeedback, setModFeedback] = useState<{
    kind: 'error' | 'success';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (settingsOpen) {
      setEnabled(byokSettings.enabled);
      setProvider(byokSettings.provider);
      setApiKey(byokSettings.apiKey);
      setModel(byokSettings.model);
      setEndpointUrl(byokSettings.endpointUrl);
      setModFeedback(null);
    }
  }, [settingsOpen, byokSettings]);

  if (!settingsOpen) return null;

  const t = strings[language];
  const isAr = language === 'ar';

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

  const handleImportModText = () => {
    if (!modJsonInput.trim()) {
      setModFeedback({
        kind: 'error',
        text: isAr
          ? 'الصق كود JSON لحزمة المود أولاً أو ارفع ملف .json.'
          : 'Paste a RulePackPatch JSON payload or upload a .json file first.',
      });
      return;
    }
    const res = importRulePackMod(modJsonInput);
    if (!res.ok) {
      setModFeedback({
        kind: 'error',
        text: res.error ?? (isAr ? 'تعذّر قراءة حزمة المود.' : 'Failed to parse mod pack.'),
      });
      return;
    }
    setModJsonInput('');
    setModFeedback({
      kind: 'success',
      text: isAr
        ? `تم تفعيل المود (${res.packId}) بنجاح — افتح تأسيس الشخصية أو الدرجة لمشاهدة الإضافات.`
        : `Mod (${res.packId}) activated — open Character Creator or Dossier to see new items.`,
    });
  };

  const handleUploadModFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const res = importRulePackMod(text);
      if (!res.ok) {
        setModJsonInput(text);
        setModFeedback({
          kind: 'error',
          text: res.error ?? (isAr ? 'ملف المود غير صالح.' : 'Invalid mod JSON file.'),
        });
      } else {
        setModJsonInput('');
        setModFeedback({
          kind: 'success',
          text: isAr
            ? `تم استيراد الملف وتفعيل (${res.packId}) بنجاح.`
            : `Imported file and activated (${res.packId}).`,
        });
      }
    } catch {
      setModFeedback({
        kind: 'error',
        text: isAr ? 'تعذّر قراءة الملف.' : 'Unable to read selected file.',
      });
    } finally {
      e.target.value = '';
    }
  };

  const handleLoadSample = () => {
    const ok = loadSampleRulePackMod();
    setModFeedback(
      ok
        ? {
            kind: 'success',
            text: isAr
              ? 'تم تفعيل «مود الإسكندرية ١٩٤٧» التجريبي (شهادة هندسة + روح إسكندرانية + نظارة أحادية نحاسية).'
              : 'Loaded Sample Alexandria 1947 Mod (Engineering Diploma + Cosmopolitan trait + Brass Monocle).',
          }
        : {
            kind: 'error',
            text: isAr ? 'تعذّر تحميل المود التجريبي.' : 'Could not load sample mod.',
          },
    );
  };

  const handleDownloadTemplate = () => {
    const blob = new Blob(
      [JSON.stringify(SAMPLE_ALEXANDRIA_1947_MOD_PATCH, null, 2)],
      { type: 'application/json' },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'tram47_mod_template.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={t.settings.title}
    >
      <div className="modal-card rules-modal-card">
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

        <div className="rules-scroll-body">
          {/* Section 1: RulePacks & Mods JSON Importer */}
          <section className="rules-section mods-panel">
            <h3 className="rules-section-title">
              <PackagePlus size={15} />
              <span>
                {isAr
                  ? 'حزم القواعد والمودات (RulePack JSON)'
                  : 'RulePacks & Mod Importer (JSON)'}
              </span>
            </h3>
            <p className="rules-option-desc">
              {isAr
                ? `الحزمة النشطة: ${activeRulePack.packId} · ${activeRulePack.credentials.length} شهادات · ${activeRulePack.traits.length} خصال · ${activeRulePack.appearanceUnlocks.length} عناصر مظهر`
                : `Active Pack: ${activeRulePack.packId} · ${activeRulePack.credentials.length} credentials · ${activeRulePack.traits.length} traits · ${activeRulePack.appearanceUnlocks.length} appearance items`}
            </p>

            {activeModPatches.length > 0 && (
              <div className="mods-active-list">
                {activeModPatches.map((patch) => (
                  <div key={patch.packId} className="mods-active-row">
                    <span>
                      <strong>{patch.packId}</strong> (v{patch.version})
                    </span>
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => removeRulePackMod(patch.packId)}
                    >
                      <Trash2 size={13} />
                      <span>{isAr ? 'إزالة' : 'Remove'}</span>
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="mods-quick-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={handleLoadSample}
              >
                <Sparkles size={14} />
                <span>
                  {isAr
                    ? 'تجربة مود الإسكندرية ١٩٤٧'
                    : 'Load Sample Mod (Alexandria 1947)'}
                </span>
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={handleDownloadTemplate}
              >
                <Download size={14} />
                <span>{isAr ? 'تنزيل قالب JSON' : 'Download JSON Template'}</span>
              </button>
              <label className="btn-secondary mods-upload-label">
                <Upload size={14} />
                <span>{isAr ? 'رفع ملف .json' : 'Upload .json'}</span>
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={handleUploadModFile}
                  style={{ display: 'none' }}
                />
              </label>
              {activeModPatches.length > 0 && (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={resetRulePackMods}
                >
                  <RotateCcw size={14} />
                  <span>{isAr ? 'استعادة الأصل' : 'Reset Core'}</span>
                </button>
              )}
            </div>

            <textarea
              className="mods-json-textarea"
              rows={4}
              value={modJsonInput}
              onChange={(e) => setModJsonInput(e.target.value)}
              placeholder={
                isAr
                  ? 'أو الصق هنا كود RulePackPatch بصيغة JSON...'
                  : 'Or paste a RulePackPatch JSON object here...'
              }
              dir="ltr"
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 6 }}>
              <button
                type="button"
                className="btn-primary"
                onClick={handleImportModText}
              >
                <PackagePlus size={14} />
                <span>{isAr ? 'استيراد وتفعيل المود' : 'Import & Activate Mod'}</span>
              </button>
            </div>

            {modFeedback && (
              <div
                className={
                  modFeedback.kind === 'error'
                    ? 'rules-error-box'
                    : 'mods-success-box'
                }
                role="status"
              >
                {modFeedback.text}
              </div>
            )}
          </section>

          {/* Section 2: BYOK Narrative Realizer Settings */}
          <section className="rules-section">
            <h3 className="rules-section-title">
              <Sparkles size={15} />
              <span>{t.settings.title} (BYOK)</span>
            </h3>
            <div className="settings-form" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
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
          </section>
        </div>
      </div>
    </div>
  );
}
