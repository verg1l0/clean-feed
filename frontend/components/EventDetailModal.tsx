import React, { useEffect, useMemo, useRef } from "react";
import { DialogButton, DialogButtonPrimary } from "@steambrew/client";
import { formatEventDate, getEventDisplayLabel, type Messages } from "../i18n";
import { openInSteamNewsHub } from "../steam/context";
import { decodeHtmlEntities, resolveBodyMediaUrls } from "../steam/eventsApi";
import type { OfficialEvent } from "../types";

interface EventDetailModalProps {
  events: OfficialEvent[];
  currentIndex: number;
  steamLanguage: string;
  messages: Messages;
  ownerDoc: Document;
  onSelectIndex: (index: number) => void;
  onClose: () => void;
}

type ArticleBlock =
  | { type: "h1" | "h2" | "h3"; text: string }
  | { type: "p"; content: string }
  | { type: "img"; src: string }
  | { type: "list"; items: string[] }
  | { type: "quote"; text: string }
  | { type: "code"; text: string };

function cleanInlineBbcode(text: string): string {
  return decodeHtmlEntities(text)
    .replace(/\[b\]([\s\S]*?)\[\/b\]/gi, "$1")
    .replace(/\[i\]([\s\S]*?)\[\/i\]/gi, "$1")
    .replace(/\[u\]([\s\S]*?)\[\/u\]/gi, "$1")
    .replace(/\[strike\]([\s\S]*?)\[\/strike\]/gi, "$1")
    .replace(/\[spoiler\]([\s\S]*?)\[\/spoiler\]/gi, "$1")
    .replace(/\[noparse\]([\s\S]*?)\[\/noparse\]/gi, "$1")
    .replace(/\[url=([^\]]+)\]([\s\S]*?)\[\/url\]/gi, "$2 ($1)")
    .replace(/\[previewyoutube=([^;\]]+)[^\]]*\]\[\/previewyoutube\]/gi, "https://youtu.be/$1")
    .replace(/\[\/?(?:h[1-3]|p|list|olist|\*|quote|code|table|tr|th|td|hr|img|url)[^\]]*\]/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

function parseArticleBlocks(rawBody: string): ArticleBlock[] {
  const normalized = resolveBodyMediaUrls(rawBody).replace(/\r\n/g, "\n");
  const blocks: ArticleBlock[] = [];

  // Split by major structural BBCode tags while preserving their order.
  const tokenRe =
    /\[(h1|h2|h3)\]([\s\S]*?)\[\/\1\]|\[img\](https?:\/\/[^\[]+?)\[\/img\]|\[(?:list|olist)\]([\s\S]*?)\[\/(?:list|olist)\]|\[quote(?:=[^\]]+)?\]([\s\S]*?)\[\/quote\]|\[code\]([\s\S]*?)\[\/code\]/gi;

  let lastIndex = 0;
  let match: RegExpExecArray | null;

  const pushParagraphs = (chunk: string) => {
    const parts = chunk
      .split(/\n{2,}/)
      .map((part) => cleanInlineBbcode(part))
      .filter(Boolean);
    for (const part of parts) {
      blocks.push({ type: "p", content: part });
    }
  };

  while ((match = tokenRe.exec(normalized)) !== null) {
    if (match.index > lastIndex) {
      pushParagraphs(normalized.slice(lastIndex, match.index));
    }

    if (match[1] && match[2] !== undefined) {
      const level = match[1].toLowerCase() as "h1" | "h2" | "h3";
      const text = cleanInlineBbcode(match[2]);
      if (text) blocks.push({ type: level, text });
    } else if (match[3]) {
      blocks.push({ type: "img", src: match[3].trim() });
    } else if (match[4] !== undefined) {
      const items = match[4]
        .split(/\[\*\]/i)
        .map((item) => cleanInlineBbcode(item))
        .filter(Boolean);
      if (items.length > 0) blocks.push({ type: "list", items });
    } else if (match[5] !== undefined) {
      const text = cleanInlineBbcode(match[5]);
      if (text) blocks.push({ type: "quote", text });
    } else if (match[6] !== undefined) {
      const text = match[6].trim();
      if (text) blocks.push({ type: "code", text });
    }

    lastIndex = tokenRe.lastIndex;
  }

  if (lastIndex < normalized.length) {
    pushParagraphs(normalized.slice(lastIndex));
  }

  return blocks;
}

export function EventDetailModal({
  events,
  currentIndex,
  steamLanguage,
  messages,
  ownerDoc,
  onSelectIndex,
  onClose,
}: EventDetailModalProps): React.ReactElement | null {
  const event = events[currentIndex];
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [currentIndex]);

  useEffect(() => {
    const win = ownerDoc.defaultView ?? window;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowLeft" && currentIndex > 0) {
        e.preventDefault();
        onSelectIndex(currentIndex - 1);
      } else if (e.key === "ArrowRight" && currentIndex < events.length - 1) {
        e.preventDefault();
        onSelectIndex(currentIndex + 1);
      }
    };
    win.addEventListener("keydown", onKeyDown, true);
    return () => win.removeEventListener("keydown", onKeyDown, true);
  }, [ownerDoc, currentIndex, events.length, onSelectIndex, onClose]);

  const blocks = useMemo(
    () => (event ? parseArticleBlocks(event.bodyRaw) : []),
    [event]
  );

  if (!event) return null;

  const typeLabel = getEventDisplayLabel(event, messages);
  const dateText = formatEventDate(event.postTime, steamLanguage);

  return (
    <div
      className="oac-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="oac-modal" role="dialog" aria-modal="true">
        <div className="oac-modal-bar">
          <div className="oac-modal-nav">
            <DialogButton className="oac-dialog-btn" onClick={onClose}>
              ← {messages.backToFeed}
            </DialogButton>
            <DialogButton
              className="oac-dialog-btn"
              disabled={currentIndex <= 0}
              onClick={() => onSelectIndex(currentIndex - 1)}
            >
              {messages.prevEvent}
            </DialogButton>
            <DialogButton
              className="oac-dialog-btn"
              disabled={currentIndex >= events.length - 1}
              onClick={() => onSelectIndex(currentIndex + 1)}
            >
              {messages.nextEvent}
            </DialogButton>
            <span className="oac-modal-index">
              {currentIndex + 1} / {events.length}
            </span>
          </div>

          <div className="oac-modal-nav">
            <DialogButtonPrimary
              className="oac-dialog-btn"
              onClick={() => openInSteamNewsHub(event, ownerDoc)}
            >
              {messages.openInNewsHub} ↗
            </DialogButtonPrimary>
            <DialogButton
              className="oac-dialog-btn"
              onClick={onClose}
              aria-label={messages.backToFeed}
            >
              ×
            </DialogButton>
          </div>
        </div>

        <div className="oac-modal-scroll" ref={scrollRef}>
          {event.imageUrl && (
            <img className="oac-modal-hero" src={event.imageUrl} alt="" />
          )}

          <div className="oac-card-meta">
            <span className={`oac-type-tag oac-type-${event.category}`}>
              {typeLabel}
            </span>
            {dateText && <span>{dateText}</span>}
          </div>

          <h1 className="oac-modal-title">{event.title}</h1>

          <div className="oac-article">
            {blocks.length === 0 ? (
              <p>{event.snippet || messages.emptySnippet}</p>
            ) : (
              blocks.map((block, index) => {
                if (block.type === "h1") return <h1 key={index}>{block.text}</h1>;
                if (block.type === "h2") return <h2 key={index}>{block.text}</h2>;
                if (block.type === "h3") return <h3 key={index}>{block.text}</h3>;
                if (block.type === "img") {
                  return <img key={index} src={block.src} alt="" loading="lazy" />;
                }
                if (block.type === "list") {
                  return (
                    <ul key={index}>
                      {block.items.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  );
                }
                if (block.type === "quote") {
                  return <blockquote key={index}>{block.text}</blockquote>;
                }
                if (block.type === "code") {
                  return (
                    <pre key={index}>
                      <code>{block.text}</code>
                    </pre>
                  );
                }
                if (block.type === "p") {
                  return <p key={index}>{block.content}</p>;
                }
                return null;
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
