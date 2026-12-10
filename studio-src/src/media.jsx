import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { api } from "./api";

let library = [];
let groups = [];

export function findMedia(id) {
  return library.find(item => item.id === id);
}

export async function refreshLibrary() {
  const result = await api("media");

  library = result.media || [];
  groups = Array.isArray(result.groups)
    ? result.groups
    : Object.values(result.groups || {});

  return library;
}

export function mediaField(kind = "all") {
  return {
    type: "custom",
    render: ({ value, onChange }) => (
      <MediaField
        value={value}
        onChange={onChange}
        kind={kind}
      />
    )
  };
}

function Thumbnail({ item }) {
  if (!item) return null;

  if (item.type === "video") {
    return (
      <div className="studio-video-thumbnail">
        <span>▶</span>
        <small>Video</small>
      </div>
    );
  }

  return (
    <img
      src={item.url}
      alt={item.name}
      loading="lazy"
      draggable={false}
    />
  );
}

function MediaField({ value, onChange, kind }) {
  const [open, setOpen] = useState(false);
  const selected = findMedia(value);

  return (
    <div className="studio-media-field">
      {selected && (
        <div className="studio-selected-media">
          <Thumbnail item={selected} />
          <small>{selected.name}</small>
        </div>
      )}

      <button
        type="button"
        className="studio-button"
        onClick={() => setOpen(true)}
      >
        {selected ? "Replace media" : "Choose media"}
      </button>

      {selected && (
        <button
          type="button"
          className="studio-button"
          onClick={() => onChange("")}
        >
          Remove
        </button>
      )}

      {open && createPortal(
        <MediaPicker
          kind={kind}
          onClose={() => setOpen(false)}
          onSelect={item => {
            onChange(item.id);
            setOpen(false);
          }}
        />,
        document.body
      )}
    </div>
  );
}

function MediaPicker({ kind, onClose, onSelect }) {
  const [items, setItems] = useState(library);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [group, setGroup] = useState("all");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function refresh() {
    setLoading(true);

    try {
      setItems(await refreshLibrary());
      setError("");
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const listener = event => {
      if (event.key === "Escape") onClose();
    };

    window.addEventListener("keydown", listener);

    return () => {
      window.removeEventListener("keydown", listener);
    };
  }, [onClose]);

  const selectedGroup = groups.find(
    (entry, index) => String(index) === group
  );

  const groupIds = selectedGroup
    ? new Set(
        (selectedGroup.items || []).map(
          item => item.id || item.media?.id
        )
      )
    : null;

  const filtered = items.filter(item => {
    if (kind !== "all" && item.type !== kind) return false;
    if (status !== "all" && item.status !== status) return false;
    if (groupIds && !groupIds.has(item.id)) return false;

    return item.name.toLowerCase().includes(
      query.toLowerCase()
    );
  });

  return (
    <div className="studio-modal-backdrop" onClick={onClose}>
      <section
        className="studio-media-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Media library"
        onClick={event => event.stopPropagation()}
      >
        <header className="studio-modal-header">
          <div>
            <small>PORTFOLIO STUDIO</small>
            <h2>Media library</h2>
          </div>

          <button
            className="studio-icon-button"
            onClick={onClose}
            aria-label="Close"
          >
            ×
          </button>
        </header>

        <div className="studio-media-toolbar">
          <input
            autoFocus
            placeholder="Search artwork..."
            value={query}
            onChange={e => setQuery(e.target.value)}
          />

          <select
            value={group}
            onChange={e => setGroup(e.target.value)}
          >
            <option value="all">All pages</option>

            {groups.map((entry, index) => (
              <option key={index} value={index}>
                {entry.title || entry.name || `Group ${index + 1}`}
              </option>
            ))}
          </select>

          <select
            value={status}
            onChange={e => setStatus(e.target.value)}
          >
            <option value="all">All files</option>
            <option value="published">Published</option>
            <option value="private">Private uploads</option>
          </select>

          <a
            href="/admin/media.php"
            target="_blank"
            rel="noopener noreferrer"
            className="studio-button"
          >
            Upload ↗
          </a>

          <button
            className="studio-button"
            onClick={refresh}
            disabled={loading}
          >
            {loading ? "Loading..." : "Refresh"}
          </button>
        </div>

        {error && <p className="studio-error">{error}</p>}

        <div className="studio-media-count">
          {filtered.length} files
        </div>

        <div className="studio-media-grid">
          {filtered.map(item => (
            <button
              type="button"
              className="studio-media-card"
              key={item.id}
              onClick={() => onSelect(item)}
            >
              <Thumbnail item={item} />
              <div>
                <strong>{item.name}</strong>
                <small>{item.status}</small>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
