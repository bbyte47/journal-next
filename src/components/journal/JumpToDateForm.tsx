"use client";

import { useRouter } from "next/navigation";
import type { FormEvent } from "react";
import { useState } from "react";
import { parseDateParam } from "../../lib/journal-date";

type JumpToDateFormProps = {
  initialDate: string;
  formAction: string;
  activeSearchQuery?: string;
};

export function JumpToDateForm({ initialDate, formAction, activeSearchQuery = "" }: JumpToDateFormProps) {
  const router = useRouter();
  const [selectedDate, setSelectedDate] = useState(initialDate);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const normalizedDate = selectedDate.trim();
    if (!parseDateParam(normalizedDate)) {
      return;
    }

    const normalizedSearch = activeSearchQuery.trim();
    if (!normalizedSearch) {
      router.push(`/journal/${normalizedDate}`);
      return;
    }

    const search = new URLSearchParams();
    search.set("search", normalizedSearch);
    router.push(`/journal/${normalizedDate}?${search.toString()}`);
  }

  return (
    <form className="jump-date-form" method="get" action={formAction} onSubmit={onSubmit}>
      <label htmlFor="jump-date-input" className="visually-hidden">
        Jump to date
      </label>
      <input
        id="jump-date-input"
        name="jumpDate"
        type="date"
        className="journal-date-input"
        value={selectedDate}
        onChange={(event) => setSelectedDate(event.target.value)}
      />
      {activeSearchQuery.trim().length > 0 ? <input type="hidden" name="search" value={activeSearchQuery.trim()} /> : null}
      <button type="submit" className="journal-button journal-button--compact">
        Go
      </button>
    </form>
  );
}
