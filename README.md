[![build](https://github.com/servy-win/servy-win.github.io/actions/workflows/build.yml/badge.svg?branch=main)](https://github.com/servy-win/servy-win.github.io/actions/workflows/build.yml)
[![test](https://github.com/servy-win/servy-win.github.io/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/servy-win/servy-win.github.io/actions/workflows/test.yml)
[![codecov](https://img.shields.io/codecov/c/github/servy-win/servy-win.github.io/main?label=coverage&t=0)](https://codecov.io/gh/servy-win/servy-win.github.io)

<!--
[![codecov](https://img.shields.io/codecov/c/github/servy-win/servy-win.github.io/main?label=coverage&t=0)](https://codecov.io/gh/servy-win/servy-win.github.io)
[![codecov](https://codecov.io/gh/servy-win/servy-win.github.io/graph/badge.svg?token=JSYV3I7SQH)](https://codecov.io/gh/servy-win/servy-win.github.io)

[![security](https://github.com/servy-win/servy-win.github.io/actions/workflows/security.yml/badge.svg?branch=main)](https://github.com/servy-win/servy-win.github.io/actions/workflows/security.yml)
[![lighthouse](https://github.com/servy-win/servy-win.github.io/actions/workflows/lighthouse.yml/badge.svg?branch=main)](https://github.com/servy-win/servy-win.github.io/actions/workflows/lighthouse.yml)
[![deploy](https://github.com/servy-win/servy-win.github.io/actions/workflows/deploy.yml/badge.svg?branch=main)](https://github.com/servy-win/servy-win.github.io/actions/workflows/deploy.yml)
-->

# Servy Website Source

This repository contains the source code for the official Servy website. The site is a high-performance static application built with modern web standards and a focus on Core Web Vitals.

## Overview

The website serves as the primary documentation and distribution hub for Servy, a Windows service wrapper. It is designed to be lightweight, accessible, and fast, utilizing vanilla JavaScript and optimized build processes.

## Technical Architecture

The project employs several advanced front-end techniques to ensure optimal performance:

* **Build Tooling:** Powered by Vite for fast development and optimized Rollup-based production builds.
* **Lazy-Loaded Analytics:** Google Analytics scripts are deferred until the first user interaction (scroll, mouse move, or touch) to prevent main-thread blocking during initial load.
* **Conditional Fetching:** The statistics page utilizes GitHub API ETags and LocalStorage caching to minimize API calls and respect rate limits.
* **Performance Throttling:** Scroll-based UI updates (such as the back to top button) are throttled using `requestAnimationFrame` to avoid layout thrashing.
* **Resource Preloading:** A custom injection script handles CSS preloading to prevent render-blocking delays.

## Project Structure

```text
servy-win.github.io/
├── __tests__/            # Unit tests for various page logic (e.g., privacy policy, contact form)
├── contact/
│   └── index.html        # Contact page HTML markup, SEO tags, and JSON-LD schema
├── downloads/
│   └── index.html        # Downloads page HTML markup, SEO tags, and JSON-LD schema
├── privacy/
│   └── index.html        # Privacy policy page HTML markup, third-party disclosures, and JSON-LD schema
├── public/
│   ├── assets/           # Static assets (images, favicons, self-hosted fonts)
│   ├── locales/          # i18n translation JSON files (en, fr, de, es, pt-br, pt-pt, it, zh, zh-tw, ja, ko)
│   ├── privacy.json      # Privacy policy metadata (last-updated date)
│   ├── site.webmanifest  # Web app manifest
│   └── sitemap.xml       # Multilingual XML sitemap
├── scripts/              # Build post-processing scripts
├── src/
│   ├── css/
│   │   ├── base.css      # Shared layout, theme variables, header, and footer styles
│   │   ├── home.css      # Home page specific styles
│   │   ├── contact.css   # Contact page form styles
│   │   └── privacy.css   # Privacy policy page styles
│   └── js/
│       ├── contact.js    # Contact page form handling and validation logic
│       ├── ga.js         # Google Analytics initialization and event tracking
│       ├── i18n.js       # Internationalization loader and DOM translation engine
│       ├── main.js       # Core application initialization for standard pages
│       ├── privacy.js    # Privacy policy page logic and localized last-updated date rendering
│       ├── stats.js      # GitHub API release & download statistics fetching and caching
│       └── utils.js      # Shared UI utilities (theme toggle, mobile navigation, cookie notice)
├── index.html            # Main landing page HTML markup, SEO tags, and JSON-LD schema
├── vite.config.js        # Vite multi-page build & asset optimization settings
└── package.json          # Project metadata and script definitions
```

## Privacy & Third-Party Disclosures

The `privacy/index.html` page documents data handling across all 11 supported locales (`en`, `fr`, `de`, `es`, `pt-br`, `pt-pt`, `it`, `zh`, `zh-tw`, `ja`, `ko`). The page dynamically renders a localized last-updated date from `public/privacy.json` via `src/js/privacy.js` and covers:

* **Analytics:** Aggregated traffic metrics via Google Analytics with opt-out details.
* **Browser Storage:** Essential `localStorage` usage for theme, language preferences, and cached GitHub statistics.
* **Contact Form:** Form submission processing via Formspree.
* **Hosting, Scope & Retention:** Static hosting and release statistics on GitHub, policy scope, data retention, and updates.

## Development

### Prerequisites

* Node.js (Latest LTS recommended)
* npm

### Installation

```bash
npm install
```

### Local Development

To start the development server with Hot Module Replacement:

```bash
npm run dev
```

### Production Build

To generate the optimized static files in the dist directory:

```bash
npm run build
```

The build process includes:

* Minification.
* CSS minification and hashed asset filenames via Vite.
* CSS preload injection for generated pages.

Run `npm run validate:html` and `npm run lint` separately to validate HTML and JavaScript.

## Code Quality

The codebase enforces strict standards through the following tools:

* **ESLint:** Standardizes JavaScript style and catches potential errors.
* **HTML-Validate:** Ensures semantic and accessible HTML structures.
* **Husky:** Manages git hooks to run linters before commits.

## Deployment

The site is automatically deployed to GitHub Pages via GitHub Actions upon merging to the main branch. The workflow handles the build process and pushes the resulting artifacts to the deployment environment.

## License

This website source code is released under the MIT License. Details can be found in the [LICENSE.txt](https://github.com/servy-win/servy-win.github.io/blob/main/LICENSE.txt) file.
