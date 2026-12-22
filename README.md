# CompressIt

CompressIt is a browser-based file compressor for images, PDFs, Office documents, spreadsheets, and text files. Files are processed on the device and are not uploaded to a server.

Live demo: [https://compress.srosthai.me/](https://compress.srosthai.me/)

![CompressIt demo: drop an image, compare before and after sizes, adjust quality](assets/demo.gif)

![CompressIt home page](assets/screenshot.png)

## Features

- Compress images in formats including JPG, PNG, WebP, GIF, and BMP.
- Choose compression quality with a simple slider.
- Compare original and compressed file sizes before downloading.
- Rebuild PDFs at a chosen quality, up to 30 pages per file.
- Repack XLSX, DOCX, and PPTX files, or pack older Office documents and text files into ZIP archives.
- Process files up to 90 MB locally in the browser.
- Light and dark theme support.
- No account required.

## Privacy

Files stay in the browser during compression. The app does not upload selected files. Compression libraries and fonts are loaded from public CDNs, so the page needs an internet connection to load those assets.

## Supported files

- Images: JPG, JPEG, PNG, WebP, GIF, BMP
- PDF: `.pdf` up to 30 pages per file
- Office: XLSX, XLS, DOCX, PPTX, CSV
- Text and markup: TXT, JSON, XML, SVG, HTML, Markdown

PDF pages are rendered as images at the selected quality. Password-protected PDFs are not supported. Older Office and text files are packed into a ZIP archive. Office packages that expand beyond 256 MB or contain more than 10,000 parts are rejected to keep browser memory bounded.

## Run locally

CompressIt has no runtime dependencies. Run the included Node server directly:

```bash
npm start
```

Open `http://localhost:1024`. Set `PORT` or `HOST` when needed:

```bash
PORT=8080 npm start
```

The Node server binds to `127.0.0.1` by default. Set `HOST=0.0.0.0` to expose it on your local network.

You can also serve the static files with Python:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080`.

## Tests

Run the tests with Node's built-in test runner:

```bash
npm test
```

The browser flow test uses an installed Chrome or Chromium and is skipped when none is available. Set `CHROME_PATH` to point at a browser executable when Chrome is installed in a non-standard location.

Check JavaScript syntax:

```bash
npm run check
```

## Project structure

- `index.html` — main page and compressor interface
- `css/style.css` — page styles and themes
- `js/script.js` — upload flow, quality control, download handling, and theme behavior
- `js/formats.js` — PDF, Office, and text compression helpers
- `server.js` — zero-dependency static server for local development
- `test/server.test.js` — server routing, header, and safety tests
- `assets/` — icons, images, and sample files
- `legal.html` — legal and privacy information

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening an issue or pull request. Keep changes focused and test the affected file types in a browser.

## Releases

See [CHANGELOG.md](CHANGELOG.md) for release notes and changes.

## License

CompressIt is released under the [MIT License](LICENSE).
