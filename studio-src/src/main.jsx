import React, {
  useEffect,
  useRef,
  useState
} from "react";

import { createRoot } from "react-dom/client";
import { Puck, Render } from "@puckeditor/core";

import "@puckeditor/core/puck.css";

import { api } from "./api";
import { refreshLibrary, findMedia } from "./media";
import { config, loadPublishedProjects } from "./config";

import "./styles.css";
import Homepage from "./homepage";

const params = new URLSearchParams(location.search);
const projectId = params.get("project");
const previewId = params.get("preview");

function Loading() {
  return (
    <div className="studio-loading">
      <div className="studio-spinner" />
      <p>Loading Portfolio Studio...</p>
    </div>
  );
}

function ErrorPage({ message }) {
  return (
    <div className="studio-loading">
      <h2>Unable to load Studio</h2>
      <p>{message}</p>
      <a href="/admin/projects.php">Return to projects</a>
    </div>
  );
}

function ProjectCard({ project, onRefresh }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function perform(action) {
    if (busy) return;

    if (
      action === "archive" &&
      !confirm(`Archive "${project.title}"?`)
    ) return;

    setBusy(true);

    try {
      const result = await api(action, {
        id: project.id,
        version: Number(project.version)
      });

      if (action === "duplicate") {
        location.href = `?project=${result.id}`;
      } else {
        await onRefresh();
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="studio-project-card">
      <a
        className="studio-project-cover"
        href={project.archived == 1
          ? `?preview=${project.id}`
          : `?project=${project.id}`}
      >
        <span>{project.title}</span>
        <small>AM / CASE STUDY</small>
      </a>

      <div className="studio-project-info">
        <div>
          <h3>{project.title}</h3>
          <small>
            {project.archived == 1 ? "Archived" : "Private draft"}
            {" · "}
            Version {project.version}
          </small>
        </div>

        <details className="studio-project-menu">
          <summary aria-label="Project actions">•••</summary>

          <div>
            <a href={`?preview=${project.id}`}>Preview</a>

            <button
              disabled={busy}
              onClick={() => perform("duplicate")}
            >
              Duplicate
            </button>

            <button
              disabled={busy}
              onClick={() => perform(
                project.archived == 1 ? "restore" : "archive"
              )}
            >
              {project.archived == 1 ? "Restore" : "Archive"}
            </button>
          </div>
        </details>
      </div>

      {error && <p className="studio-error">{error}</p>}
    </article>
  );
}

function Dashboard() {
  const [projects, setProjects] = useState(null);
  const [query, setQuery] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function refresh() {
    const result = await api("list");
    setProjects(result.projects);
  }

  useEffect(() => {
    refresh().catch(e => setError(e.message));
    if (params.get("new") === "1") create();
  }, []);

  async function create() {
    const title = prompt("Project name", "Untitled project");

    if (title === null || busy) return;

    setBusy(true);

    try {
      const result = await api("create", { title });

      location.href = `?project=${result.id}`;
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  const filtered = (projects || []).filter(project => {
    if (!showArchived && project.archived == 1) return false;

    return project.title.toLowerCase().includes(
      query.toLowerCase()
    );
  });

  return (
    <div className="studio-dashboard">
      <header className="studio-dashboard-nav">
        <a href="/admin/projects.php" className="studio-wordmark">
          AM<span>.</span> Studio
        </a>

        <nav>
          <a href="/admin/media.php">Media</a>
          <a href="/admin/projects.php">Published projects</a>
          <a href="/admin/">Admin dashboard</a>
        </nav>
      </header>

      <main className="studio-dashboard-content">
        <div className="studio-dashboard-heading">
          <div>
            <span className="studio-eyebrow">YOUR WORKSPACE</span>
            <h1>Projects</h1>
            <p>Create and design your portfolio case studies.</p>
          </div>

          <button
            className="studio-button studio-button-primary"
            onClick={create}
            disabled={busy}
          >
            + New project
          </button>
        </div>

        <div className="studio-dashboard-toolbar">
          <input
            placeholder="Search projects..."
            value={query}
            onChange={e => setQuery(e.target.value)}
          />

          <label>
            <input
              type="checkbox"
              checked={showArchived}
              onChange={e => setShowArchived(e.target.checked)}
            />
            Show archived
          </label>
        </div>

        {error && <p className="studio-error">{error}</p>}

        {projects === null && !error ? (
          <Loading />
        ) : (
          <div className="studio-project-grid">
            {filtered.map(project => (
              <ProjectCard
                key={project.id}
                project={project}
                onRefresh={refresh}
              />
            ))}

            <button
              className="studio-new-project"
              onClick={create}
              disabled={busy}
            >
              <span>+</span>
              <strong>Create project</strong>
              <small>Start with a blank canvas</small>
            </button>
          </div>
        )}
      </main>
    </div>
  );
}

function Editor({ initialProject }) {
  const project = useRef(initialProject);
  const latest = useRef(initialProject.data);
  const saving = useRef(false);

  const [data, setData] = useState(initialProject.data);
  const [dirty, setDirty] = useState(false);
  const [status, setStatus] = useState("Private draft");
  const [error, setError] = useState("");
  const [history, setHistory] = useState(null);
  const [editorKey, setEditorKey] = useState(0);

  const savedDocument = useRef(
    JSON.stringify(initialProject.data)
  );

  async function save(nextData = latest.current) {
    if (saving.current) return false;

    saving.current = true;
    setStatus("Saving...");
    setError("");

    try {
      const snapshot = JSON.stringify(nextData);

      const result = await api("save", {
        id: project.current.id,
        version: project.current.version,
        data: nextData
      });

      project.current = result;
      savedDocument.current = snapshot;

      const stillDirty =
        JSON.stringify(latest.current) !== snapshot;

      setDirty(stillDirty);

      setStatus(
        stillDirty ? "Unsaved changes" : "Draft saved"
      );

      return true;
    } catch (e) {
      setError(e.message);
      setStatus("Save failed");

      return false;
    } finally {
      saving.current = false;
    }
  }

  useEffect(() => {
    const handler = event => {
      if (!dirty) return;

      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handler);

    return () => {
      window.removeEventListener("beforeunload", handler);
    };
  }, [dirty]);

  useEffect(() => {
    const handler = event => {
      if (
        (event.metaKey || event.ctrlKey) &&
        event.key.toLowerCase() === "s"
      ) {
        event.preventDefault();
        save();
      }
    };

    window.addEventListener("keydown", handler);

    return () => {
      window.removeEventListener("keydown", handler);
    };
  }, []);

  async function preview() {
    const tab = window.open("about:blank", "_blank");

    if (!tab) {
      setError("Allow popups to open the preview.");
      return;
    }

    tab.opener = null;

    if (dirty && !await save()) {
      tab.close();
      return;
    }

    tab.location.href =
      `/admin/studio/?preview=${project.current.id}`;
  }

  async function showHistory() {
    try {
      const result = await api(
        "history",
        null,
        { id: project.current.id }
      );

      setHistory(result.history);
    } catch (e) {
      setError(e.message);
    }
  }

  async function restoreRevision(revision) {
    if (saving.current) return;

    if (!confirm(
      "Restore this revision? Unsaved changes will be discarded."
    )) return;

    saving.current = true;

    try {
      const result = await api("restoreRevision", {
        id: project.current.id,
        version: project.current.version,
        revision
      });

      project.current = result;
      latest.current = result.data;
      savedDocument.current = JSON.stringify(result.data);

      setData(result.data);
      setDirty(false);
      setStatus("Revision restored");
      setEditorKey(key => key + 1);
      setHistory(null);
    } catch (e) {
      setError(e.message);
    } finally {
      saving.current = false;
    }
  }

  return (
    <div className="studio-editor-shell">
      <header className="studio-editor-topbar">
        <a
          href="/admin/projects.php"
          onClick={event => {
            if (dirty && !confirm("Discard unsaved changes?")) {
              event.preventDefault();
            }
          }}
        >
          ← Projects
        </a>

        <span className="studio-private-label">
          Private workspace
        </span>

        <span className="studio-save-status">{status}</span>

        <div className="studio-editor-actions">
          <button
            className="studio-button"
            onClick={showHistory}
          >
            History
          </button>

          <button
            className="studio-button"
            onClick={preview}
          >
            Preview ↗
          </button>

          <button
            className="studio-button studio-button-primary"
            onClick={() => save()}
          >
            Save draft
          </button>
        </div>
      </header>

      {error && (
        <div className="studio-error-banner">
          {error}
          <button onClick={() => setError("")}>×</button>
        </div>
      )}

      <div className="studio-puck">
        <Puck
          key={editorKey}
          config={config}
          data={data}
          headerTitle={project.current.title}
          headerPath="/admin/studio/"
          height="100%"
          viewports={[
            { width: 1440, height: "auto", label: "Desktop" },
            { width: 768, height: "auto", label: "Tablet" },
            { width: 390, height: "auto", label: "Mobile" }
          ]}
          dictionary={{
            "header-publish": "Save draft"
          }}
          onChange={nextData => {
            latest.current = nextData;

            const changed =
              JSON.stringify(nextData) !== savedDocument.current;

            setDirty(changed);
            setStatus(changed ? "Unsaved changes" : "Draft saved");
          }}
          onPublish={save}
        />
      </div>

      {history !== null && (
        <div
          className="studio-modal-backdrop"
          onClick={() => setHistory(null)}
        >
          <section
            className="studio-history-modal"
            onClick={event => event.stopPropagation()}
          >
            <header className="studio-modal-header">
              <h2>Revision history</h2>

              <button
                className="studio-icon-button"
                onClick={() => setHistory(null)}
              >
                ×
              </button>
            </header>

            {!history.length && <p>No previous revisions.</p>}

            {history.map(revision => (
              <div
                className="studio-history-row"
                key={revision.id}
              >
                <div>
                  <strong>Revision {revision.id}</strong>
                  <small>{revision.created_at}</small>
                </div>

                <button
                  className="studio-button"
                  onClick={() => restoreRevision(revision.id)}
                >
                  Restore
                </button>
              </div>
            ))}
          </section>
        </div>
      )}
    </div>
  );
}

function Preview({ project }) {
  return (
    <>
      <Render config={config} data={project.data} />

      <footer className="studio-preview-toolbar">
        <span>Private draft — not published</span>

        <a href={`?project=${project.id}`}>
          Return to editor ↗
        </a>
      </footer>
    </>
  );
}

function App() {
  const [project, setProject] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!projectId && !previewId) return;

    Promise.all([
      refreshLibrary(),
      loadPublishedProjects().catch(() => {}),
      api("get", null, {
        id: projectId || previewId
      })
    ])
      .then(([, , result]) => setProject(result))
      .catch(e => setError(e.message));
  }, []);

  if (error) return <ErrorPage message={error} />;

  if (!projectId && !previewId) {
    return <Dashboard />;
  }

  if (!project) return <Loading />;

  if (previewId || project.archived) {
    return <Preview project={project} />;
  }

  return <Editor initialProject={project} />;
}

createRoot(document.getElementById("root")).render(params.has("homepage") ? <Homepage /> : <App />);
