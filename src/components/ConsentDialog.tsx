"use client";

import { useEffect, useRef } from "react";
import styles from "./ConsentDialog.module.css";

// Shown once per visit, before the mic opens. A phone in a family room
// hears the child too, so the parent should know where that audio goes.
export default function ConsentDialog({ open, onAccept, onCancel }: { open: boolean; onAccept(): void; onCancel(): void }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog ref={ref} className={styles.dialog} onCancel={onCancel} aria-labelledby="consent-title">
      <h2 id="consent-title" className={styles.title}>
        Before Tinu listens
      </h2>
      <ul className={styles.points}>
        <li>Tinu hears everything near your phone, including your child.</li>
        <li>Your voice goes to Google&rsquo;s Gemini service to make Tinu&rsquo;s replies. This prototype doesn&rsquo;t save recordings.</li>
        <li>The transcript stays in this browser tab and is gone when you close it.</li>
        <li>It runs on a free Gemini key, and Google may use free-tier conversations to improve its products. Skip surnames, health details and anything private.</li>
      </ul>
      <div className={styles.actions}>
        <button type="button" className={styles.secondary} onClick={onCancel}>
          Not now
        </button>
        <button type="button" className={styles.primary} onClick={onAccept} autoFocus>
          Turn on the microphone
        </button>
      </div>
    </dialog>
  );
}
