# CompressIt

CompressIt is a browser-based file compressor for images, PDFs, Office documents, spreadsheets, and text files. Files are processed on the device and are not uploaded to a server.

Live demo: [https://compress.srosthai.me/](https://compress.srosthai.me/)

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

PDF pages are rendered as images at the selected quality. Password-protected PDFs are not supported. Older Office and text files are packed into a ZIP archive.

## Run locally

You can serve the project with the included Node server:

```bash
npm install
PORT=8080 npm start
```

Or use Python:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080`.

## Project structure

- `index.html` — main page and compressor interface
- `css/style.css` — page styles and themes
- `js/script.js` — upload flow, quality control, download handling, and theme behavior
- `js/formats.js` — PDF, Office, and text compression helpers
- `server.js` — minimal Express static server
- `assets/` — icons, images, and sample files
- `legal.html` — legal and privacy information

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening an issue or pull request. Keep changes focused and test the affected file types in a browser.

## License

CompressIt is released under the [MIT License](LICENSE).
