# Rythm

Rythm is a rhythm-game mini-app for Deskelio. It analyses an audio file locally in the browser and generates a playable chart from it.

The marketplace metadata lives in [mini-app.json](mini-app.json). The app ID is `rythm` and the npm package name is `@deskelio/mini-app-rythm`.

## Build

Once `@deskelio/ui` and `@deskelio/mini-app-sdk` are available on npm:

```sh
pnpm install
pnpm build
pnpm pack
```

Until then, the Deskelio app workspace can build Rythm against the local UI and SDK packages with `pnpm --filter @deskelio/mini-app-rythm... build`.

The package exports the React entry, manifest, and translation loader. The host provides React, the i18next instance and the Deskelio theme. A Tailwind host should scan the package's `dist` directory for Rythm's utility classes.

## Deskelio Marketplace

Run `pnpm build:marketplace` to regenerate the self-contained `marketplace.html` runtime. Commit it together with the source changes. Deskelio reads `mini-app.json` and loads the HTML from the same commit in a sandboxed iframe. The repository needs the public GitHub topic `mini-app` to appear in the catalog.
