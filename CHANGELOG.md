# Changelog

All notable changes to CompressIt are documented here. The project follows [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Node regression checks for local page links/assets, metadata, unique ids, sitemap entries, and README images.
- Browser-level regression coverage for image compression, preset reruns, reset, text/zip handling, invalid file errors, and PDF rebuilding using headless Chrome/Chromium when available.

### Changed

- Replaced the non-functional newsletter signup form in the footer with direct links to the project's GitHub releases, issues, and source code.
- Removed newsletter references from the privacy policy to match the current site behavior.

### Security

- Reject Office packages that expand beyond 256 MB or contain more than 10,000 parts before decompression, keeping browser memory bounded against archive bombs.

## [1.0.0] - 2026-12-21

### Added

- Browser-based compression for JPG, PNG, WebP, GIF, and BMP images with quality presets and a quality slider.
- Client-side PDF rebuilding, Office document repacking, and ZIP packing for supported text and markup files.
- Before/after preview and size comparison before download, up to 90 MB per file.
- Light and dark themes, responsive layout, and legal/privacy pages.
- Documentation for local setup, supported formats, security reporting, contribution guidelines, and code of conduct.
- Zero-dependency Node static server for local development with route allowlisting, traversal protection, and security headers.
- Server tests using Node's built-in test runner.

### Security

- Files are processed locally in the browser; the app does not upload selected files.
- Updated client-side error handling and resource cleanup for file previews and PDF/document processing.
- Removed wildcard server dependencies and restricted the development server to public project assets.

### Changed

- Repackaged the project metadata, repository topics, and contribution templates for public open-source collaboration.
- Documented `npm start` and `npm test` workflows in the README and contributing guide.

[1.0.0]: https://github.com/srosthai/image-compressor/releases/tag/v1.0.0
