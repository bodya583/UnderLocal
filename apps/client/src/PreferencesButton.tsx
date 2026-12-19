import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Settings, X } from 'lucide-react';
import { ActivityChoice } from './activity';
import { LanguageSetting, useCopy } from './prototype/locale';

// Standalone pages can open settings without leaving an unsaved form.
export function PreferencesButton() {
  const { t } = useCopy();
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  useLayoutEffect(() => {
    if (open) ref.current?.showModal();
  }, [open]);
  return (
    <>
      <button
        type="button"
        className="preferences-button"
        aria-label={t.settings}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <Settings />
      </button>
      {createPortal(
        <dialog
          className="preferences-dialog"
          aria-label={t.settings}
          ref={ref}
          onClose={() => setOpen(false)}
          onClick={(e) => {
            if (e.target === ref.current) ref.current?.close();
          }}
        >
          {open && (
            <div className="panel">
              <header className="panel-bar">
                <h2>{t.settings}</h2>
                <button
                  className="icon"
                  aria-label={t.close}
                  onClick={() => ref.current?.close()}
                >
                  <X />
                </button>
              </header>
              <div className="panel-body settings">
                <LanguageSetting />
                <ActivityChoice />
              </div>
            </div>
          )}
        </dialog>,
        document.body,
      )}
    </>
  );
}
