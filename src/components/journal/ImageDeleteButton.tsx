"use client";

import type { MouseEvent } from "react";
import type { CSSProperties } from "react";

type ImageDeleteButtonProps = {
  ariaLabel: string;
  className: string;
  confirmMessage?: string;
  style?: CSSProperties;
};

export function ImageDeleteButton({
  ariaLabel,
  className,
  confirmMessage = "Delete this image?",
  style
}: ImageDeleteButtonProps) {
  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    event.stopPropagation();

    if (!window.confirm(confirmMessage)) {
      event.preventDefault();
    }
  }

  return (
    <button type="submit" className={className} style={style} aria-label={ariaLabel} onClick={handleClick}>
      ×
    </button>
  );
}
