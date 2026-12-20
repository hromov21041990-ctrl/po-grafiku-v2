import React, { useEffect, useRef, useState } from 'react';

export function PasswordInput({ id, ...attributes }) {
  const [visible, setVisible] = useState(false);
  const inputRef = useRef(null);
  const label = visible ? 'Скрыть пароль' : 'Показать пароль';

  useEffect(() => {
    const dialog = inputRef.current.closest('dialog');
    if (!dialog) return;
    const hidePassword = () => setVisible(false);
    dialog.addEventListener('close', hidePassword);
    return () => dialog.removeEventListener('close', hidePassword);
  }, []);

  return (
    <div className="pass-wrap">
      <input {...attributes} ref={inputRef} id={id} type={visible ? 'text' : 'password'} />
      <button
        type="button"
        className="password-toggle"
        aria-label={label}
        aria-controls={id}
        title={label}
        onClick={() => setVisible(value => !value)}
      >
        <svg aria-hidden="true" focusable="false" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          {visible ? (
            <path d="M3 3l18 18M10.6 6.1c.5-.1.9-.1 1.4-.1 6.5 0 10 6 10 6a20 20 0 0 1-3.8 4.1M6.1 8.1A20 20 0 0 0 2 12s3.5 6 10 6c1 0 2-.1 2.8-.4" />
          ) : (
            <>
              <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z" />
              <circle cx="12" cy="12" r="2.5" />
            </>
          )}
        </svg>
      </button>
    </div>
  );
}
