import { useEffect } from 'react';
import { useGameStore } from '../store/gameStore';

export function StatusNoticeBar() {
  const notice = useGameStore((s) => s.statusNotice);
  const clearNotice = useGameStore((s) => s.clearNotice);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => {
      clearNotice();
    }, 3600);
    return () => window.clearTimeout(timer);
  }, [notice, clearNotice]);

  if (!notice) return null;

  return (
    <div
      className={`status-notice notice-${notice.tone}`}
      role="status"
      aria-live="polite"
    >
      <span>{notice.text}</span>
    </div>
  );
}
