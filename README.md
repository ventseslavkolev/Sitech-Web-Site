# Sensor Network website

Website of Sitech Consulting Ltd., Sofia, for the Sensor Network wireless sensors: https://sitech.consulting/

The site is static: plain HTML, one stylesheet and a small script, no build step and no server-side code.

- English pages are in the root folder, Bulgarian pages in `bg/` under the same file names.
- `assets/` holds the stylesheets, scripts, fonts, images and videos used by both languages.
- To publish, upload the folder as it is to any static hosting.

## Editing

Every page is a single HTML file. The header and the footer are repeated in each page, so a change to the
menu or the footer is made in all pages of both languages. A change of text is made twice: in the English
file and in the file of the same name in `bg/`.

The contact form opens the visitor's mail program with a message to info@sitech.consulting. To use a form
service instead, set the `action` attribute of the form in `contact.html` and `bg/contact.html`.

## Prices

Prices are shown after the visitor enters an access code. The amounts are stored encrypted in the pages,
so a changed price or a new code means regenerating those values in both languages.

## Fonts

Barlow (English pages) and Sofia Sans (Bulgarian pages), both under the SIL Open Font License and served
from `assets/fonts/`.
