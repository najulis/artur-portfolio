import React from "react";
import { findMedia, mediaField } from "./media";

const number = (label, min = 0, max = 200) => ({
  type: "number",
  label,
  min,
  max
});

const select = (label, values) => ({
  type: "select",
  label,
  options: values.map(value => ({
    label: String(value),
    value
  }))
});

const text = (label, editable = false) => ({
  type: "text",
  label,
  contentEditable: editable
});

const color = label => ({
  type: "custom",
  label,
  render: ({ value, onChange }) => (
    <div className="studio-color-field">
      <input
        type="color"
        value={/^#[0-9a-f]{6}$/i.test(value || "")
          ? value
          : "#faf7f3"}
        onChange={e => onChange(e.target.value)}
      />
      <span>{value}</span>
    </div>
  )
});

const slot = { type: "slot" };

const gapFields = {
  gap: number("Gap", 0, 160),
  padding: number("Padding", 0, 160)
};

const mediaFields = {
  width: number("Width (%)", 10, 100),
  radius: number("Corner radius", 0, 100),
  ratio: select("Aspect ratio", [
    "auto", "1/1", "4/3", "3/4", "16/9", "9/16"
  ]),
  fit: select("Image fit", ["cover", "contain"]),
  align: select("Alignment", ["left", "center", "right"])
};

function bounded(value, min, max, fallback = min) {
  const parsed = Number(value);

  return Number.isFinite(parsed)
    ? Math.max(min, Math.min(max, parsed))
    : fallback;
}

function safeColor(value, fallback) {
  return /^#[0-9a-f]{6}$/i.test(value || "")
    ? value
    : fallback;
}

function safeRatio(value) {
  return ["auto", "1/1", "4/3", "3/4", "16/9", "9/16"]
    .includes(value) ? value : "auto";
}

function safeLink(value) {
  try {
    const url = new URL(value, window.location.origin);

    return ["http:", "https:", "mailto:"].includes(url.protocol)
      ? url.href
      : "#";
  } catch {
    return "#";
  }
}

function alignment(value) {
  return {
    left: "flex-start",
    center: "center",
    right: "flex-end"
  }[value] || "flex-start";
}

function MediaPlaceholder({ label }) {
  return (
    <div className="portfolio-placeholder">
      <span>+</span>
      <small>{label}</small>
    </div>
  );
}

function Artwork({
  media, alt, width, radius, ratio, fit, align
}) {
  const item = findMedia(media);

  return (
    <div style={{
      display: "flex",
      justifyContent: alignment(align),
      width: "100%"
    }}>
      <div style={{
        width: `${bounded(width, 10, 100, 100)}%`,
        minWidth: 0
      }}>
        {item?.type === "image" ? (
          <img
            className="portfolio-artwork"
            src={item.url}
            alt={alt || item.name}
            draggable={false}
            style={{
              borderRadius: bounded(radius, 0, 100),
              aspectRatio: safeRatio(ratio),
              objectFit: fit === "contain" ? "contain" : "cover"
            }}
          />
        ) : (
          <MediaPlaceholder label="Choose artwork" />
        )}
      </div>
    </div>
  );
}

function Video({
  media, width, radius, ratio, align,
  autoplay, loop, puck
}) {
  const item = findMedia(media);

  return (
    <div style={{
      display: "flex",
      justifyContent: alignment(align)
    }}>
      <div style={{
        width: `${bounded(width, 10, 100, 100)}%`,
        minWidth: 0
      }}>
        {item?.type === "video" ? (
          <video
            className="portfolio-artwork"
            src={item.url}
            controls
            playsInline
            preload="metadata"
            autoPlay={!puck?.isEditing && autoplay === "yes"}
            muted={autoplay === "yes"}
            loop={loop === "yes"}
            style={{
              borderRadius: bounded(radius, 0, 100),
              aspectRatio: safeRatio(ratio)
            }}
          />
        ) : (
          <MediaPlaceholder label="Choose video" />
        )}
      </div>
    </div>
  );
}

let publishedProjects = [];

export async function loadPublishedProjects() {
  const response = await fetch("/portfolio-content.json", {cache: "no-store"});
  if (!response.ok) return;
  const data = await response.json();
  publishedProjects = (data.projects || []).filter(p => p.visible !== false);
}

const projectCategories = ["Illustration", "Motion & video", "Branding", "Social media"];

function CategoryField({value, onChange}) {
  const selected = Array.isArray(value) ? value : [];
  return <div style={{display:"grid",gap:10}}>
    {projectCategories.map(category => <label key={category} style={{display:"flex",alignItems:"center",gap:8,fontSize:13}}>
      <input type="checkbox" checked={selected.includes(category)}
        onChange={e => onChange(e.target.checked ? [...selected,category] : selected.filter(c=>c!==category))}/>
      {category}
    </label>)}
  </div>;
}

function MoreProjects({title, groups, puck}) {
  const selected = Array.isArray(groups) ? groups : [];
  const score = p => (p.groups || []).filter(g => selected.includes(g)).length;
  const projects = publishedProjects.filter(p =>
    p.title.trim().toLowerCase() !== String(title || "").trim().toLowerCase()
  ).sort((a,b) => score(b)-score(a)).slice(0, 3);
  if (!projects.length) return null;
  return <section className="portfolio-related">
    <h2>More projects</h2>
    <div className="portfolio-related-grid">
      {projects.map(p => <a key={p.id} href={"/?project=" + encodeURIComponent(p.id)}
        onClick={e => {if (puck?.isEditing) e.preventDefault();}}>
        <div className="portfolio-related-cover">
          <img src={"/assets/" + p.cover} alt={p.title} loading="lazy"
            style={p.crop ? {position:"absolute",width:p.crop[0]+"%",height:p.crop[1]+"%",left:p.crop[2]+"%",top:(p.crop[3] || 0)+"%",maxWidth:"none"} : {}}/>
        </div>
        <div className="portfolio-related-meta"><strong>{p.title}</strong><span>{p.type}</span></div>
      </a>)}
    </div>
    <a className="portfolio-related-button" href="/#work" onClick={e => {if (puck?.isEditing) e.preventDefault();}}>← Back to main page</a>
  </section>;
}

export const config = {
  root: {
    fields: {
      title: text("Project title"),
      subtitle: text("Project type / card subtitle"),
      groups: {type:"custom", label:"Portfolio categories", render: CategoryField},
      section: {type:"select",label:"Homepage section",options:[{label:"Selected work",value:"selected"},{label:"Other work",value:"other"}]},
      description: {
        type: "textarea",
        label: "Project description"
      },
      cover: mediaField("image"),
      background: color("Background"),
      textColor: color("Text colour"),
      maxWidth: number("Maximum width", 600, 1920)
    },

    defaultProps: {
      title: "Untitled project",
      subtitle: "",
      groups: [],
      section: "selected",
      description: "",
      cover: "",
      background: "#faf7f3",
      textColor: "#2b2926",
      maxWidth: 1312
    },

    render: ({
      children, title, subtitle, description, groups,
      background, textColor, maxWidth, puck
    }) => (
      <div
        className="portfolio-page"
        style={{
          background: safeColor(background, "#faf7f3"),
          color: safeColor(textColor, "#2b2926")
        }}
      >
        <header className="portfolio-navigation">
          <strong>Artur Mironiuk</strong><nav><span>Work</span><span>About</span><span>Contact</span></nav>
        </header>

        <main
          className="portfolio-content"
          style={{
            maxWidth: bounded(maxWidth, 600, 1920, 1312)
          }}
        >
          <header className="portfolio-hero">
            <span className="portfolio-back">←</span><h1>{title}</h1>
            {subtitle && <p>{subtitle}</p>}

            {description && (
              <div className="portfolio-description">
                {description}
              </div>
            )}
          </header>

          {children}
        </main>
        <MoreProjects title={title} groups={groups} puck={puck} />
        <footer className="portfolio-contact"><h2>Let’s create something</h2><div>+370 607 65775 <span>arturmironiuk27@gmail.com</span></div><small>© 2026 Artur Mironiuk</small></footer>
      </div>
    )
  },

  categories: {
    typography: {
      title: "Typography",
      components: ["Heading", "Paragraph", "Link"]
    },
    media: {
      title: "Media",
      components: ["Artwork", "Video"]
    },
    layout: {
      title: "Layout",
      components: [
        "Gallery", "Columns", "Container", "Spacer"
      ]
    }
  },

  components: {
    Heading: {
      label: "Heading",

      fields: {
        content: text("Heading", true),
        size: number("Font size", 16, 120),
        mobileSize: number("Mobile font size", 14, 80),
        weight: select("Weight", [400, 500, 600, 700]),
        align: select("Alignment", [
          "left", "center", "right"
        ]),
        bottom: number("Bottom spacing", 0, 160)
      },

      defaultProps: {
        content: "Section heading",
        size: 48,
        mobileSize: 30,
        weight: 600,
        align: "left",
        bottom: 24
      },

      render: ({
        content, size, mobileSize, weight, align, bottom
      }) => (
        <h2
          className="portfolio-heading"
          style={{
            "--desktop-size": `${bounded(size, 16, 120, 48)}px`,
            "--mobile-size": `${bounded(mobileSize, 14, 80, 30)}px`,
            fontWeight: bounded(weight, 400, 700, 600),
            textAlign: align,
            marginBottom: bounded(bottom, 0, 160)
          }}
        >
          {content}
        </h2>
      )
    },

    Paragraph: {
      label: "Text",

      fields: {
        content: {
          type: "textarea",
          label: "Text",
          contentEditable: true
        },
        size: number("Font size", 12, 48),
        width: number("Maximum width (%)", 20, 100),
        align: select("Alignment", [
          "left", "center", "right"
        ]),
        bottom: number("Bottom spacing", 0, 160)
      },

      defaultProps: {
        content: "Write your project description here.",
        size: 18,
        width: 75,
        align: "left",
        bottom: 24
      },

      render: ({ content, size, width, align, bottom }) => (
        <div
          className="portfolio-paragraph"
          style={{
            fontSize: bounded(size, 12, 48, 18),
            maxWidth: `${bounded(width, 20, 100, 75)}%`,
            textAlign: align,
            marginBottom: bounded(bottom, 0, 160),
            marginLeft: align === "right" || align === "center"
              ? "auto" : 0,
            marginRight: align === "left" || align === "center"
              ? "auto" : 0
          }}
        >
          {content}
        </div>
      )
    },

    Artwork: {
      label: "Image",

      fields: {
        media: mediaField("image"),
        alt: text("Alternative text"),
        ...mediaFields
      },

      defaultProps: {
        media: "",
        alt: "",
        width: 100,
        radius: 0,
        ratio: "auto",
        fit: "cover",
        align: "center"
      },

      render: props => <Artwork {...props} />
    },

    Video: {
      label: "Video",

      fields: {
        media: mediaField("video"),
        ...mediaFields,
        autoplay: select("Autoplay", ["no", "yes"]),
        loop: select("Loop", ["no", "yes"])
      },

      defaultProps: {
        media: "",
        width: 100,
        radius: 0,
        ratio: "auto",
        fit: "contain",
        align: "center",
        autoplay: "no",
        loop: "yes"
      },

      render: props => <Video {...props} />
    },

    Gallery: {
      label: "Image grid",

      fields: {
        items: {
          type: "slot",
          allow: ["Artwork", "Video"]
        },
        columns: number("Desktop columns", 1, 6),
        tabletColumns: number("Tablet columns", 1, 4),
        mobileColumns: number("Mobile columns", 1, 3),
        ...gapFields
      },

      defaultProps: {
        items: [],
        columns: 2,
        tabletColumns: 2,
        mobileColumns: 1,
        gap: 20,
        padding: 0
      },

      render: ({
        items: Items, columns, tabletColumns,
        mobileColumns, gap, padding
      }) => (
        <div style={{
          padding: bounded(padding, 0, 160),
          "--desktop-columns": bounded(columns, 1, 6, 2),
          "--tablet-columns": bounded(tabletColumns, 1, 4, 2),
          "--mobile-columns": bounded(mobileColumns, 1, 3, 1)
        }}>
          <Items
            className="portfolio-grid"
            minEmptyHeight={180}
            style={{
              gap: bounded(gap, 0, 160, 20)
            }}
          />
        </div>
      )
    },

    Columns: {
      label: "Asymmetric columns",

      fields: {
        left: slot,
        right: slot,
        split: select("Column ratio", [
          "50/50", "33/67", "67/33",
          "25/75", "75/25", "40/60", "60/40"
        ]),
        ...gapFields,
        mobileOrder: select("Mobile order", [
          "left first", "right first"
        ])
      },

      defaultProps: {
        left: [],
        right: [],
        split: "50/50",
        gap: 24,
        padding: 0,
        mobileOrder: "left first"
      },

      render: ({
        left: Left, right: Right,
        split, gap, padding, mobileOrder
      }) => {
        const [a, b] = String(split)
          .split("/")
          .map(Number);

        return (
          <div
            className={
              "portfolio-columns " +
              (mobileOrder === "right first"
                ? "portfolio-columns-reverse" : "")
            }
            style={{
              "--left-width": `${bounded(a, 10, 90, 50)}fr`,
              "--right-width": `${bounded(b, 10, 90, 50)}fr`,
              gap: bounded(gap, 0, 160, 24),
              padding: bounded(padding, 0, 160)
            }}
          >
            <Left minEmptyHeight={160} />
            <Right minEmptyHeight={160} />
          </div>
        );
      }
    },

    Container: {
      label: "Section",

      fields: {
        content: slot,
        ...gapFields,
        background: color("Background"),
        radius: number("Corner radius", 0, 100),
        width: number("Width (%)", 20, 100)
      },

      defaultProps: {
        content: [],
        gap: 24,
        padding: 24,
        background: "#f5f5f5",
        radius: 0,
        width: 100
      },

      render: ({
        content: Content, gap, padding,
        background, radius, width
      }) => (
        <div style={{
          background: safeColor(background, "#faf7f3"),
          borderRadius: bounded(radius, 0, 100),
          padding: bounded(padding, 0, 160, 24),
          width: `${bounded(width, 20, 100, 100)}%`,
          margin: "0 auto"
        }}>
          <Content
            minEmptyHeight={160}
            style={{
              display: "flex",
              flexDirection: "column",
              gap: bounded(gap, 0, 160, 24)
            }}
          />
        </div>
      )
    },

    Spacer: {
      label: "Spacer",

      fields: {
        height: number("Desktop height", 0, 300),
        mobileHeight: number("Mobile height", 0, 200)
      },

      defaultProps: {
        height: 48,
        mobileHeight: 24
      },

      render: ({ height, mobileHeight, puck }) => (
        <div
          className={
            "portfolio-spacer " +
            (puck?.isEditing ? "portfolio-spacer-editing" : "")
          }
          style={{
            "--desktop-height": `${bounded(height, 0, 300, 48)}px`,
            "--mobile-height": `${bounded(mobileHeight, 0, 200, 24)}px`
          }}
        />
      )
    },

    Link: {
      label: "Button",

      fields: {
        label: text("Button label", true),
        href: text("Destination URL"),
        background: color("Background"),
        foreground: color("Text colour"),
        radius: number("Corner radius", 0, 80)
      },

      defaultProps: {
        label: "View project →",
        href: "",
        background: "#2b2926",
        foreground: "#faf7f3",
        radius: 0
      },

      render: ({
        label, href, background,
        foreground, radius, puck
      }) => (
        <a
          className="portfolio-link"
          href={safeLink(href)}
          target="_blank"
          rel="noopener noreferrer"
          onClick={event => {
            if (puck?.isEditing) event.preventDefault();
          }}
          style={{
            background: safeColor(background, "#2b2926"),
            color: safeColor(foreground, "#faf7f3"),
            borderRadius: bounded(radius, 0, 80)
          }}
        >
          {label}
        </a>
      )
    }
  }
};
