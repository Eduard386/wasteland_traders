import { useEffect, useRef, type ReactNode } from 'react';
import './GameDialog.css';

interface Props {
  titleId: string;
  className?: string;
  onDismiss?: () => void;
  children: ReactNode;
}

// A native modal leaves the tabletop visible while preventing its controls
// from receiving pointer or keyboard input.
export default function GameDialog({ titleId, className, onDismiss, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    return () => { if (dialog.open) dialog.close(); };
  }, []);
  return (
    <dialog ref={ref} className={`game-dialog${className ? ` ${className}` : ''}`} aria-labelledby={titleId}
      onCancel={event => { event.preventDefault(); onDismiss?.(); }}>
      {onDismiss && <button type="button" className="dialog-close" aria-label="Close encounter" onClick={onDismiss}>×</button>}
      {children}
    </dialog>
  );
}
