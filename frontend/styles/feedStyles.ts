const STYLE_ELEMENT_ID = "oac-plugin-styles";

const FEED_CSS = `
[data-oac-hidden="true"],
[data-oac-friends-hidden="true"],
[data-oac-friends-days-list="true"] > :not([data-oac-friends-visible="true"]),
[data-oac-friends-cards-list="true"] > :not([data-oac-friends-visible="true"]) {
  display: none !important;
}

.oac-mount-host {
  width: 100%;
  box-sizing: border-box;
  margin-bottom: 24px;
  font-family: "Motiva Sans", "Segoe UI", "Microsoft YaHei", sans-serif;
  color: #dfe3e6;
}

.oac-mount-host[data-oac-mode="friends"] {
  margin-bottom: 10px;
}

.oac-root,
.oac-root *,
.oac-modal-backdrop,
.oac-modal-backdrop * {
  box-sizing: border-box;
}

.oac-header {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
}

.oac-header-title {
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #dfe3e6;
  white-space: nowrap;
}

.oac-mode-tabs {
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
  gap: 2px;
  padding: 2px;
  border-radius: 4px;
  background: rgba(14, 20, 27, 0.58);
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.oac-mode-tab {
  display: inline-flex;
  align-items: center;
  height: 24px;
  padding: 0 10px;
  border: 1px solid transparent;
  border-radius: 3px;
  background: transparent;
  color: #8f98a0;
  font-size: 12.5px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease;
}

.oac-mode-tab:hover {
  color: #dfe3e6;
  background: rgba(255, 255, 255, 0.05);
}

.oac-mode-tab-active {
  background: rgba(26, 159, 255, 0.24);
  border-color: rgba(102, 192, 244, 0.52);
  color: #ffffff;
}

.oac-mode-tab-active:hover {
  background: rgba(26, 159, 255, 0.3);
  color: #ffffff;
}

.oac-friends-toolbar {
  margin-bottom: 8px;
}

.oac-header-loading {
  font-size: 12px;
  color: #66c0f4;
  white-space: nowrap;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.oac-header-count {
  font-size: 12px;
  color: #8f98a0;
  background: rgba(255, 255, 255, 0.06);
  padding: 2px 8px;
  border-radius: 999px;
  white-space: nowrap;
  flex-shrink: 0;
}

.oac-header-rule {
  flex: 1;
  min-width: 12px;
  height: 1px;
  background: linear-gradient(90deg, rgba(255, 255, 255, 0.14), rgba(255, 255, 255, 0.02));
}

.oac-header-actions {
  display: flex;
  align-items: center;
  flex-shrink: 0;
  gap: 6px;
}

.oac-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  height: 26px;
  padding: 0 9px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 3px;
  background: rgba(103, 112, 123, 0.16);
  color: #b8c4d0;
  font-size: 12px;
  white-space: nowrap;
  flex-shrink: 0;
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease;
}

.oac-icon-btn:hover:not(:disabled) {
  background: rgba(102, 192, 244, 0.18);
  border-color: rgba(102, 192, 244, 0.35);
  color: #ffffff;
}

.oac-icon-btn:disabled {
  opacity: 0.45;
  cursor: default;
}

.oac-toolbar {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px 14px;
  margin-bottom: 12px;
  background: rgba(14, 20, 27, 0.48);
  border: 1px solid rgba(255, 255, 255, 0.07);
  border-radius: 4px;
}

.oac-toolbar-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.oac-search-wrap {
  position: relative;
  flex: 1 1 220px;
  min-width: 180px;
  display: flex;
  align-items: center;
}

.oac-search-icon {
  position: absolute;
  left: 10px;
  width: 14px;
  height: 14px;
  color: #7c8996;
  pointer-events: none;
}

.oac-search-input {
  width: 100%;
  height: 32px;
  padding: 0 30px 0 31px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 3px;
  background: rgba(12, 17, 23, 0.72);
  color: #eef2f5;
  font-size: 13px;
  font-family: inherit;
  outline: none;
  transition: border-color 0.15s ease, background 0.15s ease;
}

.oac-search-input::placeholder {
  color: #73808c;
}

.oac-search-input:focus {
  border-color: rgba(102, 192, 244, 0.65);
  background: rgba(12, 17, 23, 0.92);
}

.oac-search-clear {
  position: absolute;
  right: 6px;
  width: 20px;
  height: 20px;
  border: 0;
  border-radius: 2px;
  background: transparent;
  color: #8f98a0;
  font-size: 15px;
  line-height: 1;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.oac-search-clear:hover {
  color: #ffffff;
  background: rgba(255, 255, 255, 0.1);
}

.oac-select {
  height: 32px;
  padding: 0 26px 0 10px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 3px;
  background-color: rgba(12, 17, 23, 0.72);
  color: #dce4eb;
  font-size: 12.5px;
  font-family: inherit;
  cursor: pointer;
  outline: none;
  color-scheme: dark;
  transition: border-color 0.15s ease;
}

.oac-select:focus,
.oac-select:hover {
  border-color: rgba(102, 192, 244, 0.55);
}

.oac-pills {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.oac-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding: 0 10px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 3px;
  background: rgba(255, 255, 255, 0.04);
  color: #a9b4be;
  font-size: 12px;
  white-space: nowrap;
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease;
}

.oac-pill:hover {
  background: rgba(255, 255, 255, 0.09);
  color: #ffffff;
}

.oac-pill-active {
  background: rgba(102, 192, 244, 0.2);
  border-color: rgba(102, 192, 244, 0.52);
  color: #ffffff;
  font-weight: 500;
}

.oac-pill-count {
  font-size: 11px;
  color: #7d8a97;
}

.oac-pill-active .oac-pill-count {
  color: #b7e2fc;
}

.oac-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.oac-card {
  display: grid;
  grid-template-columns: 184px minmax(0, 1fr);
  gap: 16px;
  padding: 13px 14px;
  border-radius: 4px;
  background: rgba(14, 20, 27, 0.54);
  border: 1px solid rgba(255, 255, 255, 0.06);
  cursor: pointer;
  text-align: left;
  transition: background 0.16s ease, border-color 0.16s ease, transform 0.16s ease;
}

.oac-card-no-thumb {
  grid-template-columns: minmax(0, 1fr);
}

.oac-card:hover {
  background: rgba(34, 54, 72, 0.56);
  border-color: rgba(102, 192, 244, 0.34);
  transform: translateY(-1px);
}

.oac-card:focus-visible {
  outline: 2px solid #66c0f4;
  outline-offset: 1px;
}

.oac-card-thumb {
  width: 184px;
  height: 88px;
  border-radius: 3px;
  overflow: hidden;
  background: rgba(0, 0, 0, 0.28);
  flex-shrink: 0;
}

.oac-card-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.oac-card-body {
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 5px;
}

.oac-card-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 12px;
  color: #8f98a0;
}

.oac-type-tag {
  display: inline-flex;
  align-items: center;
  padding: 1px 7px;
  border-radius: 2px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.02em;
}

.oac-type-major {
  background: rgba(102, 192, 244, 0.2);
  color: #8dd2fa;
}

.oac-type-update {
  background: rgba(94, 211, 168, 0.16);
  color: #7ee3be;
}

.oac-type-news {
  background: rgba(155, 168, 182, 0.18);
  color: #c5d0db;
}

.oac-type-event {
  background: rgba(242, 186, 84, 0.17);
  color: #f4ca78;
}

.oac-type-promo {
  background: rgba(192, 148, 246, 0.18);
  color: #d6b6ff;
}

.oac-highlight {
  background: rgba(102, 192, 244, 0.24);
  color: #ffffff;
  border-radius: 2px;
  padding: 0 2px;
}

.oac-loading-inline {
  font-size: 12.5px;
  color: #8f98a0;
}

.oac-sentinel {
  width: 100%;
  height: 1px;
}

.oac-card-title {
  font-size: 15.5px;
  font-weight: 600;
  line-height: 1.32;
  color: #ffffff;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.oac-card-snippet {
  font-size: 13px;
  line-height: 1.48;
  color: #aab6c2;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.oac-state-box {
  padding: 26px 18px;
  border-radius: 4px;
  background: rgba(14, 20, 27, 0.42);
  border: 1px solid rgba(255, 255, 255, 0.06);
  text-align: center;
  color: #9ba6b2;
  font-size: 13.5px;
}

.oac-state-title {
  font-size: 15px;
  font-weight: 600;
  color: #eef2f5;
  margin-bottom: 6px;
}

.oac-state-hint {
  font-size: 12.5px;
  color: #8894a0;
  margin-top: 6px;
}

.oac-state-actions {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 14px;
}

.oac-btn {
  height: 32px;
  padding: 0 14px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 3px;
  background: rgba(103, 112, 123, 0.24);
  color: #e4eaef;
  font-size: 13px;
  font-family: inherit;
  white-space: nowrap;
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}

.oac-btn:hover:not(:disabled) {
  background: rgba(102, 192, 244, 0.26);
  border-color: rgba(102, 192, 244, 0.45);
  color: #ffffff;
}

.oac-btn-primary {
  background: rgba(102, 192, 244, 0.22);
  border-color: rgba(102, 192, 244, 0.42);
  color: #d8f0ff;
}

.oac-btn:disabled {
  opacity: 0.5;
  cursor: default;
}

.oac-footer {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 14px 0 4px;
}

.oac-end-line {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  font-size: 12px;
  color: #6f7c88;
}

.oac-end-line::before,
.oac-end-line::after {
  content: "";
  flex: 1;
  height: 1px;
  background: rgba(255, 255, 255, 0.08);
}

/* Built-in in-Library event reader modal */
.oac-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 99999;
  background: rgba(7, 11, 16, 0.72);
  backdrop-filter: blur(6px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 28px;
}

.oac-modal {
  width: min(920px, 100%);
  max-height: calc(100vh - 56px);
  display: flex;
  flex-direction: column;
  border-radius: 5px;
  background: linear-gradient(180deg, #212c39 0%, #161f29 100%);
  border: 1px solid rgba(102, 192, 244, 0.24);
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.65);
  overflow: hidden;
  font-family: "Motiva Sans", "Segoe UI", "Microsoft YaHei", sans-serif;
  color: #dfe3e6;
}

.oac-modal-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px 12px;
  padding: 12px 16px;
  background: rgba(10, 15, 21, 0.55);
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.oac-modal-nav {
  display: flex;
  align-items: center;
  gap: 8px;
}

.oac-modal-index {
  font-size: 12px;
  color: #8f98a0;
  padding: 0 4px;
}

.oac-modal-scroll {
  overflow-y: auto;
  padding: 20px 24px 28px;
  flex: 1;
}

.oac-modal-hero {
  width: 100%;
  max-height: 320px;
  object-fit: cover;
  border-radius: 4px;
  display: block;
  margin-bottom: 16px;
}

.oac-modal-title {
  font-size: 23px;
  font-weight: 600;
  line-height: 1.3;
  color: #ffffff;
  margin: 8px 0 16px;
}

.oac-article {
  font-size: 14.5px;
  line-height: 1.65;
  color: #d6dde4;
  word-break: break-word;
}

.oac-article h1,
.oac-article h2,
.oac-article h3 {
  color: #ffffff;
  margin: 20px 0 10px;
  line-height: 1.35;
}

.oac-article h1 { font-size: 20px; }
.oac-article h2 { font-size: 17.5px; }
.oac-article h3 { font-size: 15.5px; }

.oac-article p {
  margin: 0 0 12px;
}

.oac-article ul {
  margin: 0 0 14px 22px;
  padding: 0;
}

.oac-article li {
  margin: 5px 0;
}

.oac-article blockquote {
  margin: 12px 0;
  padding: 10px 14px;
  border-left: 3px solid #66c0f4;
  background: rgba(0, 0, 0, 0.22);
  color: #c2ccd6;
}

.oac-article pre {
  margin: 12px 0;
  padding: 12px 14px;
  border-radius: 3px;
  background: rgba(0, 0, 0, 0.35);
  overflow-x: auto;
  font-size: 13px;
}

.oac-article img {
  max-width: 100%;
  height: auto;
  border-radius: 3px;
  margin: 12px 0;
  display: block;
}

@media (max-width: 720px) {
  .oac-card {
    grid-template-columns: 1fr;
  }

  .oac-card-thumb {
    width: 100%;
    height: 150px;
  }
}
`;

export function ensureFeedStyles(doc: Document): void {
  if (!doc || !doc.head) return;
  if (doc.getElementById(STYLE_ELEMENT_ID)) return;

  const style = doc.createElement("style");
  style.id = STYLE_ELEMENT_ID;
  style.textContent = FEED_CSS;
  doc.head.appendChild(style);
}

export function removeFeedStyles(doc: Document): void {
  doc.getElementById(STYLE_ELEMENT_ID)?.remove();
}
