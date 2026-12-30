# Ivaylo Zlatarev website

A plain website: HTML, CSS and JavaScript, no framework and no build step.
Double-click `start-local.bat` to see it at http://localhost:8123. Opening `index.html` directly does not work,
because browsers only load JavaScript modules from a server.

## Where things are

| Folder or file | What it does |
| --- | --- |
| `index.html` | The structure of the page and all fixed texts |
| `works.js` | The list of paintings: the only place where they are described |
| `images/`, `fonts/` | Made by `tools/prepare.py`; the typeface Sofia Sans |
| `css/base.css` | Colours, fonts and shared things. The other css files each belong to one part of the page |
| `js/main.js` | Starts every part |
| `js/opening.js`, `js/contact.js` | The first and the last screen |
| `js/living-painting/` | The canvases that paint themselves: `palettes.js` (colours), `brush.js` (inventing and drawing strokes), `living-painting.js` (time, visitors painting) |
| `js/gallery/` | `walk.js` with `trail.js` and `swipe.js` (touch screens), `wheel.js` (mouse and touchpad), `columns.js` and `viewer.js` (full view). `gallery.js` connects them, `paintings.js` reads the list |
| `js/scroll-effects/` | What happens on the way from one section to the next |
| `js/browser.js` | Small helpers shared by all |
| `tools/` | Only for your own computer, not part of the website |

## Changing things

| To change | Edit |
| --- | --- |
| Texts, phone numbers, email | `index.html` (the "Ask about this painting" buttons take the email address from there) |
| Painting titles, years, sizes, wall colours, order | `works.js` |
| Site colours | top of `css/base.css` |
| Colours of the living paintings | `js/living-painting/palettes.js` |
| Their number of strokes | `STROKES` in `js/opening.js` and `js/contact.js` |
| Their speed | `PACE` in `js/living-painting/living-painting.js` |
| How far to scroll between two chosen paintings, with the keyboard or the scrollbar | the number 42 at `.walk` in `css/gallery.css` |
| How the change between them looks | `.work` in `css/gallery.css` |
| Speed of the columns | `SPEED` in `js/gallery/columns.js` |

The code is formatted with Prettier (settings in `.prettierrc`).

## Adding the paintings

1. Put the photos in `originals/`. A zip straight from Google Drive works too, no need to unpack it.
   Titles and sizes are read from the names, for example `Fairy tale 70-100cm.JPG`.
2. Once only: `pip install pillow`
3. `python tools/prepare.py`

This makes web copies of each photo in `images/`, picks a wall colour from the painting and
lists it in `works.js`. The page loads each picture only when a visitor comes near it. The originals stay on
your computer: git ignores them. Keep all of them in `originals/`: a painting whose photo is gone leaves the list.

**The walk** (the chosen works at the start of the gallery): set the list `FEATURED` in `tools/prepare.py` before
the first run, or later put `"featured": 1`, `2`, `3` ... on the paintings you want in `works.js`.

## Going live

After any change to a css or js file, or to `works.js`, first run `python tools/stamp.py`. It gives changed files a new
address, so that nobody gets the new page with old scripts from the memory of their browser.

The site is hosted with GitHub Pages: every push to `main` updates https://mutsami1.github.io/zlatarevPaintings/
after a minute or two.

## Before launch

- [ ] All paintings in, not only the first 27
- [ ] Delete the `noindex` line near the top of `index.html`, or Google will not list the site
- [ ] Artist has approved texts, phone numbers and email
