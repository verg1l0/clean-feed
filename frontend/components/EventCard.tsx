import React, { useEffect, useMemo, useState } from "react";
import { formatEventDate, getEventDisplayLabel, type Messages } from "../i18n";
import { buildContextualSnippet, splitSearchTerms } from "../steam/eventsApi";
import type { OfficialEvent } from "../types";

interface EventCardProps {
  event: OfficialEvent;
  searchQuery: string;
  steamLanguage: string;
  messages: Messages;
  onOpen: (event: OfficialEvent) => void;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function renderHighlighted(text: string, terms: string[]): React.ReactNode {
  if (terms.length === 0 || !text) return text;

  const pattern = terms
    .slice()
    .sort((a, b) => b.length - a.length)
    .map(escapeRegExp)
    .join("|");
  if (!pattern) return text;

  const regex = new RegExp(`(${pattern})`, "gi");
  const parts = text.split(regex);
  if (parts.length <= 1) return text;

  return parts.map((part, idx) =>
    idx % 2 === 1 ? (
      <mark key={idx} className="oac-highlight">
        {part}
      </mark>
    ) : (
      part
    )
  );
}

export function EventCard({
  event,
  searchQuery,
  steamLanguage,
  messages,
  onOpen,
}: EventCardProps): React.ReactElement {
  const [imageBroken, setImageBroken] = useState(false);

  useEffect(() => {
    setImageBroken(false);
  }, [event.imageUrl]);

  const showThumb = Boolean(event.imageUrl) && !imageBroken;
  const typeLabel = getEventDisplayLabel(event, messages);
  const dateText = formatEventDate(event.postTime, steamLanguage);

  const terms = useMemo(() => splitSearchTerms(searchQuery), [searchQuery]);
  const snippetText = useMemo(
    () => buildContextualSnippet(event, searchQuery) || messages.emptySnippet,
    [event, searchQuery, messages.emptySnippet]
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onOpen(event);
    }
  };

  return (
    <div
      className={`oac-card${showThumb ? "" : " oac-card-no-thumb"}`}
      role="button"
      tabIndex={0}
      onClick={() => onOpen(event)}
      onKeyDown={handleKeyDown}
    >
      {showThumb && (
        <div className="oac-card-thumb">
          <img
            src={event.imageUrl}
            alt=""
            loading="lazy"
            onError={() => setImageBroken(true)}
          />
        </div>
      )}

      <div className="oac-card-body">
        <div className="oac-card-meta">
          <span className={`oac-type-tag oac-type-${event.category}`}>
            {typeLabel}
          </span>
          {dateText && <span>{dateText}</span>}
        </div>
        <div className="oac-card-title">{renderHighlighted(event.title, terms)}</div>
        <div className="oac-card-snippet">{renderHighlighted(snippetText, terms)}</div>
      </div>
    </div>
  );
}
