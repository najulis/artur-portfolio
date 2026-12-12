# Design Studio

## Audit and implementation

The original canvas wrote experimentalDesign into the shared draft. The static renderer and standalone preview read project metadata but ignored those visual changes. Project rendering also assumed a prebuilt gallery, layer addresses relied on sibling positions, and the Figma integration only checked account connectivity. Private image URLs required an administrator session.

The site, private preview and editor now replay the same siteDesign document through design-runtime.js. The server validates projects and layer addresses, retains the version check, lock, CSRF check and revision history, and builds a public copy separately. The live shortcut checks the admin session only after a visit launched through the admin panel. Visitors can read the site without PHP or a database.

Existing experimental canvas edits open in the editor with their original positional addresses. Review them before saving. Saving a changed site draft migrates them to siteDesign. New pages use named section, gallery layout and project identifiers. The older block editor stores independent private drafts. It does not publish to the live canvas.

## Editing workflow

1. Open **Admin → Edit site** or use **Edit this page** on the private preview or a live-site visit launched from Admin.
2. Select a page or use **+** to create a project. Project details control the title, cover, section, categories and visibility in listings. A direct text or image override on a specific card takes precedence on that page.
3. Double-click text, select a layer to change its styles or link, or choose **Add element**. Drag layers to reorder and hold Shift when dropping to nest. Alt-drag moves an element. Shift-click selects siblings for grouping. Use Preview to follow links and exercise filters.
4. Desktop edits use the base style. Tablet and mobile select their own style scopes. Text, links, structure and media sources stay shared between sizes. Original case studies have separate desktop and mobile artwork layouts. The inspector labels shared navigation and contact edits.
5. The handles track the visible image frame. On first resize the source stretches to the edges, so a change in aspect ratio can distort it. Shift keeps the current proportions. **Use original proportions** restores the source ratio. **Fit entire image** preserves the whole picture inside the frame. **Fill and crop** fills the box proportionally. **Original layout** clears sizing edits for the active scope. Untouched images keep their existing crops.
6. Save explicitly or wait for autosave. **Review & publish** saves first and opens the review. Check the private preview and the new files, then use **Publish website** to commit. A save conflict leaves the local changes visible and blocks publication. Coordinate with the other editor before reloading. Revision restore replaces the private draft only.

## Design tools

- **Add section** inserts a responsive project feature, artwork triptych or contact banner. Choose the end of the current content or a selected container. The examples use existing portfolio artwork and copy. Each layer can be changed independently.
- **Crop focal point** shows the full source image. Click or drag the marker, or enter horizontal and vertical percentages, to switch to Fill and crop and control which part stays visible. Choose a ratio to change the frame. Resizing keeps the chosen focus. Use **Fit entire image** to avoid cropping.
- **Arrange & align** aligns a single layer to its parent or a group of selected layers to their combined bounds. Shift-click on the canvas or in Layers. Use **Space X** or **Space Y** with three or more layers. Arrow keys move the selection by one pixel, or ten with Shift.
- **Layout guides** overlays 4, 6 or 12 columns using the site margins. Press G to toggle the default for the current screen. Resize with Snap to align to the guides. They disappear in Preview and are never saved.
- **Copy style** and **Paste style** use the editor clipboard. Use Cmd/Ctrl + Alt + C or V. Choose Type for text properties, Surface for fills, borders, shadows and opacity, or Both. **Saved styles** keeps named copies in the private draft. Applying a style copies its current values to the chosen layers and active screen scope. Changes to a saved style do not propagate to previous uses. Publishing includes the applied properties only.

## Figma

Choose **Import Figma**. Paste a design link to browse top-level frames or copy a link to a selected frame, group or component. Alternatively choose a Figma REST file or nodes JSON export, such as [the sample](tests/figma-frame.json). Inspect the selected frame, then append it, insert it into a selected container, replace the page body or create a project. Replacing the body keeps navigation and contact. Review the result at all three widths and use Undo if necessary.

The converter builds HTML text, links, shapes, nested boxes and flex layouts. Freeform positions scale relative to the frame. Image fills use the original bitmap when available. Vectors, masks and compound artwork can become individual raster layers. Font availability, mixed text runs, effects, crop transforms and rotated layers can affect fidelity. Check external destinations, captions and alt text. Unsupported prototype interactions, animation timelines, application logic and binary .fig archives are outside this importer. JSON without artwork bytes provides replaceable placeholders. Imports are snapshots, with no background sync.

Link imports use the existing server-only figma.token setting in /home/arturmir/portfolio-private/config.php. The account needs access to the file and file_content:read. The Integrations account check uses the separate /me endpoint. See the [Figma file and image endpoints](https://developers.figma.com/docs/rest-api/file-endpoints/). No token belongs in the site JSON or browser. Limits are 8 MiB per Figma response, 700 visible layers, 32 nesting levels and 30 downloaded artwork references per import. Choose a smaller selection or placeholders if needed. Artwork is saved to the private library when added. Undoing a canvas operation leaves library files available for reuse.

## Publishing and deployment

The existing PHP host needs PDO MySQL, cURL, fileinfo, mbstring, HTTPS, the private configuration and writable private media storage. The existing GitHub token needs repository contents read and write access on the configured branch. Publish uses the existing Contents API for content-only changes. When new media is needed, it creates blobs, a [tree](https://docs.github.com/en/rest/git/trees) and a commit, then updates the [branch reference](https://docs.github.com/en/rest/git/refs) without force. The deployment workflow ships design-runtime.js alongside the portfolio. A push to main triggers production deployment.

Hidden projects, old experimental data and separate private block drafts are omitted from the public snapshot. Referenced private assets are copied to content-addressed assets/cms paths. Explicit publication makes those files part of repository history. Hiding a previously published image cannot erase its history. The site draft is capped at 970 KB, with up to 20 MiB per new published file. Avoid reloading published content into a draft that contains unpublished work unless you intend to replace it.

## Regression checks

Run these from the repository root. The browser test requires Playwright with Chromium available to Node. It serves the checkout and draft through local request interception. No live credentials are required.

```sh
node --test tests/design.test.cjs
php tests/publication.php
node tests/canvas.browser.cjs
```
