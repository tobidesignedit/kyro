"use client";

import React, { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { clsx } from "clsx";

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  maxWidthClass?: string;
  id?: string;
}

/**
 * Accessible native <dialog> modal following Modern Web Guidance:
 * - Always opened via showModal() (inert page, top-layer, native focus trap, Esc dismissal).
 * - Uses closedby="any" for light dismiss, with pointer-position fallback for browsers lacking closedby.
 * - Never adds role="dialog", aria-modal, or locks html/body overflow.
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  maxWidthClass = "w-[min(520px,calc(100vw-24px))]",
  id,
}: DialogProps) {
  const ref = useRef<HTMLDialogElement | null>(null);
  const titleId = useRef(`kyro-dialog-title-${id ?? Math.random().toString(36).slice(2, 8)}`);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;

    const handleClose = () => {
      // Clear stale returnValue per Modern Web Guidance
      dialog.returnValue = "";
      onClose();
    };

    dialog.addEventListener("close", handleClose);

    // Fallback for browsers without closedby support (Safari)
    let cleanupFallback: (() => void) | undefined;
    if (typeof HTMLDialogElement !== "undefined" && !("closedBy" in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const isOutside = (e: PointerEvent) => {
        const r = dialog.getBoundingClientRect();
        return (
          e.clientX < r.left ||
          e.clientX > r.right ||
          e.clientY < r.top ||
          e.clientY > r.bottom
        );
      };
      const onPointerDown = (e: PointerEvent) => {
        pressedOutside = isOutside(e);
      };
      const onPointerUp = (e: PointerEvent) => {
        if (pressedOutside && isOutside(e)) {
          dialog.close();
        }
        pressedOutside = false;
      };
      dialog.addEventListener("pointerdown", onPointerDown);
      dialog.addEventListener("pointerup", onPointerUp);
      cleanupFallback = () => {
        dialog.removeEventListener("pointerdown", onPointerDown);
        dialog.removeEventListener("pointerup", onPointerUp);
      };
    }

    return () => {
      dialog.removeEventListener("close", handleClose);
      cleanupFallback?.();
    };
  }, [onClose]);

  return (
    <dialog
      ref={ref}
      id={id}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby={titleId.current}
      className={clsx(
        "m-auto overflow-hidden rounded-[14px] border border-[rgba(255,255,255,0.14)] bg-[#0F1318] p-0 text-[#F3F6F9]",
        maxWidthClass
      )}
    >
      <div className="flex items-start justify-between gap-4 border-b border-[rgba(255,255,255,0.08)] px-5 py-4">
        <div className="min-w-0">
          <h1
            id={titleId.current}
            className="text-lg font-semibold leading-snug tracking-[-0.01em] text-[#F3F6F9]"
          >
            {title}
          </h1>
          {description ? (
            <p className="mt-1 text-[13px] leading-relaxed text-[#A5B4C8]">
              {description}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={() => ref.current?.close()}
          aria-label="Close dialog"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#151B22] text-[#A5B4C8] transition-colors hover:border-[rgba(255,255,255,0.14)] hover:bg-[#1B222C] hover:text-[#F3F6F9] focus-visible:outline-2 focus-visible:outline-[#E2E8F0]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <div className="overflow-y-auto px-5 py-4">{children}</div>
    </dialog>
  );
}
