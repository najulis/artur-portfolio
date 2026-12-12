# Artur Mironiuk — Portfolio

A responsive static portfolio reconstructed from the supplied Figma design. All 13 desktop and mobile case studies are included, using the original artwork and the 21 embedded videos (unaltered MP4s from the Figma export).

## Run locally

```sh
python3 -m http.server 8000
```

Open http://localhost:8000.

## GitHub Pages

In Settings → Pages → Build and deployment, choose Deploy from a branch, select `main` / `(root)` and Save.

## Structure

- `index.html`: entry point
- `app.js`: portfolio navigation, filters and gallery rendering
- `style.css`, `fonts.css`: responsive layouts and typography
- `project-data.js`: desktop and mobile gallery layouts
- `assets/`: original artwork, optimized for web, and local fonts
- `videos/`: the 21 Figma videos
- `video-sources.js`: mapping from Figma video names to MP4 URLs

See VIDEO-SOURCES.md for the source video filenames. The original Figma project archive itself is not included.

## Editing the site

The static server above runs the published portfolio. Administration uses PHP and MySQL on the existing host. See [Design Studio setup and audit](DESIGN-STUDIO.md) for deployment requirements, Figma import, privacy boundaries and regression checks.

Open **Admin → Edit site**, or follow **Live website** from the admin panel and choose **Edit this page**. Changes are saved privately. **Review & publish** shows the site and any new files before a separate confirmation publishes to GitHub.
