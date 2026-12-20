# Contributing to CompressIt

Thanks for helping improve CompressIt.

## Report a bug

Open an issue with the file type you used, what you expected, what happened, and any error message shown on the page. Do not attach private files. Use a small test file or describe the file instead.

## Propose a feature

Open an issue first and explain the problem it solves. Keep suggestions focused on browser-based file compression and privacy.

## Run locally

The app is static HTML, CSS, and JavaScript. Run it with the included zero-dependency Node server:

```bash
PORT=8080 npm start
```

Or serve the static files with Python:

```bash
python3 -m http.server 8080
```

Open `http://localhost:8080`.

Run the server tests and syntax checks before opening a pull request:

```bash
npm test
npm run check
```

## Make a change

1. Fork the repository and create a branch from `main`.
2. Keep the change small and focused on one problem.
3. Keep files processed in the browser. Do not add uploads or server-side file storage without prior discussion.
4. Test every file type affected by your change. Check both light and dark themes when changing UI, and check a narrow mobile width.
5. Do not commit secrets, private files, or personal data.
6. Open a pull request with a short summary and the checks you ran.

## Code style

- Use plain JavaScript and CSS that match the existing files.
- Avoid new dependencies unless they are necessary. This project loads compression libraries from CDN, so document any new CDN dependency clearly.
- Keep accessibility intact: labels, button text, keyboard use, and readable contrast.

## License

By contributing, you agree that your contributions are licensed under the MIT License. See [LICENSE](LICENSE).
