# poppler/ — bundled `pdftotext` for AI report generation

The report PDF pipeline (`backend/report/render.js`) shells out to **`pdftotext`**
(from Poppler) to read back rendered pages and compute the table-of-contents page
numbers. On the build/server this comes from the system `poppler-utils`; the
Windows desktop build must **bundle it**.

## How to populate this folder

1. Download **Poppler for Windows** (e.g. the `Release-*` build from
   https://github.com/oschwartz10612/poppler-windows/releases).
2. Copy its `bin/` (which contains `pdftotext.exe` and the DLLs it needs) so you
   end up with:

   ```
   poppler/
     bin/
       pdftotext.exe
       *.dll            (freetype, jpeg, etc. — whatever ships alongside)
   ```

This whole folder is copied into the installer as `resources/poppler/` (see
`package.json` → `build.extraResources`). At runtime `main.js` sets
`PDFTOTEXT_PATH` to `resources/poppler/bin/pdftotext.exe`, which
`backend/report/render.js` uses.

If this folder has no `pdftotext.exe`, charts and everything else still work;
only AI report generation fails at the render step. Keeping this placeholder
`README.md` here ensures the base build succeeds even when no binary is bundled.

> `poppler/bin/` binaries are intentionally **not committed** (see `.gitignore`)
> — download them per the steps above for a release build.
