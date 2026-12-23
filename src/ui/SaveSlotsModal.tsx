import { getLocationDef } from '../sim/contentRegistry';
import { useCallback, useEffect, useState } from 'react';
import { FolderOpen, RotateCcw, Save, Trash2, X } from 'lucide-react';
import strings from '../../content/i18n/strings.json';
import { formatPiasters, formatShortDate, toArabicDigits } from '../sim/clock';
import type { SaveSlotId } from '../sim/types';
import { starterJobsCatalog, useGameStore } from '../store/gameStore';
import {
  deleteSaveSlot,
  listSaveSlots,
  readSaveSlot,
  type SaveSlotSummary,
  writeSaveSlot,
} from '../store/saveDb';

type PendingConfirm =
  | { type: 'overwrite'; slotId: SaveSlotId }
  | { type: 'delete'; slotId: SaveSlotId }
  | null;

export function SaveSlotsModal() {
  const {
    savesOpen,
    language,
    closeSaves,
    getSimulationSnapshot,
    restoreSimulationState,
    startNewGame,
    pushNotice,
  } = useGameStore();

  const [slots, setSlots] = useState<SaveSlotSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm>(null);

  const t = strings[language];
  const isAr = language === 'ar';

  const refreshSlots = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await listSaveSlots();
      setSlots(list);
    } catch {
      setErrorMsg(strings[useGameStore.getState().language].saves.errorRead);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!savesOpen) {
      setPendingConfirm(null);
      return;
    }
    void refreshSlots();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeSaves();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [savesOpen, refreshSlots, closeSaves]);

  if (!savesOpen) return null;

  const formatSlotNumber = (id: SaveSlotId) =>
    isAr ? toArabicDigits(id) : String(id);

  const formatSavedTimestamp = (iso?: string) => {
    if (!iso) return '';
    try {
      const d = new Date(iso);
      return d.toLocaleString(isAr ? 'ar-EG' : 'en-GB', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  async function handleSave(slotId: SaveSlotId, bypassConfirm = false) {
    const existing = slots.find((s) => s.slotId === slotId);
    if (!bypassConfirm && existing?.status === 'valid') {
      setPendingConfirm({ type: 'overwrite', slotId });
      return;
    }

    setPendingConfirm(null);
    setErrorMsg(null);
    try {
      const snapshot = getSimulationSnapshot();
      await writeSaveSlot(slotId, snapshot);
      await refreshSlots();
      pushNotice(`${t.saves.savedOk} ${formatSlotNumber(slotId)}`, 'success');
    } catch {
      setErrorMsg(t.saves.errorWrite);
    }
  }

  async function handleLoad(slotId: SaveSlotId) {
    setPendingConfirm(null);
    setErrorMsg(null);
    try {
      const snapshot = await readSaveSlot(slotId);
      if (!snapshot) {
        setErrorMsg(t.saves.errorCorrupt);
        await refreshSlots();
        return;
      }
      restoreSimulationState(snapshot.state);
      pushNotice(`${t.saves.loadedOk} ${formatSlotNumber(slotId)}`, 'info');
    } catch {
      setErrorMsg(t.saves.errorRead);
    }
  }

  async function handleDelete(slotId: SaveSlotId, bypassConfirm = false) {
    if (!bypassConfirm) {
      setPendingConfirm({ type: 'delete', slotId });
      return;
    }
    setPendingConfirm(null);
    setErrorMsg(null);
    try {
      await deleteSaveSlot(slotId);
      await refreshSlots();
      pushNotice(`${t.saves.deletedOk} ${formatSlotNumber(slotId)}`, 'info');
    } catch {
      setErrorMsg(t.saves.errorWrite);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={t.saves.title}
      onClick={(e) => {
        if (e.target === e.currentTarget) closeSaves();
      }}
    >
      <section className="saves-panel" dir={isAr ? 'rtl' : 'ltr'}>
        <header className="saves-header">
          <div>
            <h2 className="saves-title">{t.saves.title}</h2>
            <p className="saves-subtitle">{t.saves.subtitle}</p>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="btn-chip btn-chip-active"
              onClick={() => startNewGame(true)}
            >
              <RotateCcw size={15} />
              <span>{isAr ? 'رحلة جديدة' : 'New Game'}</span>
            </button>
            <button
              type="button"
              className="btn-chip"
              onClick={closeSaves}
              aria-label={t.actions.close}
            >
              <X size={16} />
              <span>{t.actions.close}</span>
            </button>
          </div>
        </header>

        {errorMsg && (
          <div className="saves-error" role="alert">
            {errorMsg}
          </div>
        )}

        {loading ? (
          <p className="saves-loading">{t.saves.loading}</p>
        ) : (
          <div className="saves-list">
            {slots.map((slot) => {
              const s = slot.state;
              const job = s?.activeJobId
                ? starterJobsCatalog.find((j) => j.id === s.activeJobId)
                : undefined;
              const isOverwriteConfirm =
                pendingConfirm?.type === 'overwrite' &&
                pendingConfirm.slotId === slot.slotId;
              const isDeleteConfirm =
                pendingConfirm?.type === 'delete' &&
                pendingConfirm.slotId === slot.slotId;

              return (
                <div key={slot.slotId} className="save-slot-row">
                  <div className="save-slot-info">
                    <div className="save-slot-heading">
                      <strong>
                        {t.saves.slotPrefix} {formatSlotNumber(slot.slotId)}
                      </strong>
                      {slot.status === 'valid' && s && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {t.saves.dayShort}{' '}
                            {isAr ? toArabicDigits(s.day) : s.day} (
                            {formatShortDate(s.day, language)})
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{t.timeSlots[s.timeSlot]}</span>
                        </>
                      )}
                    </div>

                    {slot.status === 'empty' && (
                      <p className="save-slot-meta">{t.saves.empty}</p>
                    )}

                    {slot.status === 'corrupt' && (
                      <p className="save-slot-corrupt">{t.saves.errorCorrupt}</p>
                    )}

                    {slot.status === 'valid' && s && (
                      <>
                        <p className="save-slot-meta tabular-nums">
                          <span>{((t.locations as Record<string, string | undefined>)[s.location] ?? getLocationDef(s.location)?.name[language] ?? s.location)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatPiasters(s.piasters, language)}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {job ? job.title[language] : t.hud.unemployedLabel}
                          </span>
                        </p>
                        <p className="save-slot-time tabular-nums">
                          {t.saves.lastSaved} {formatSavedTimestamp(slot.savedAt)}
                        </p>
                      </>
                    )}
                  </div>

                  <div className="save-slot-actions">
                    {isOverwriteConfirm ? (
                      <>
                        <span className="confirm-prompt">
                          {t.actions.confirmOverwrite}
                        </span>
                        <button
                          type="button"
                          className="btn-primary"
                          onClick={() => void handleSave(slot.slotId, true)}
                        >
                          {t.actions.confirm}
                        </button>
                        <button
                          type="button"
                          className="btn-chip"
                          onClick={() => setPendingConfirm(null)}
                        >
                          {t.actions.cancel}
                        </button>
                      </>
                    ) : isDeleteConfirm ? (
                      <>
                        <span className="confirm-prompt">
                          {t.actions.confirmDelete}
                        </span>
                        <button
                          type="button"
                          className="btn-primary"
                          onClick={() => void handleDelete(slot.slotId, true)}
                        >
                          {t.actions.confirm}
                        </button>
                        <button
                          type="button"
                          className="btn-chip"
                          onClick={() => setPendingConfirm(null)}
                        >
                          {t.actions.cancel}
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="btn-primary"
                          onClick={() => void handleSave(slot.slotId)}
                        >
                          <Save size={14} />
                          <span>{t.actions.saveSlot}</span>
                        </button>
                        {slot.status === 'valid' && (
                          <button
                            type="button"
                            className="btn-chip"
                            onClick={() => void handleLoad(slot.slotId)}
                          >
                            <FolderOpen size={14} />
                            <span>{t.actions.loadSlot}</span>
                          </button>
                        )}
                        {slot.status !== 'empty' && (
                          <button
                            type="button"
                            className="btn-chip"
                            onClick={() => void handleDelete(slot.slotId)}
                            aria-label={t.actions.deleteSlot}
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
