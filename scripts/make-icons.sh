#!/bin/sh
# Rebuilds the icons and the link-preview image in public/ from scripts/art/*.svg.
# Needs rsvg-convert and ImageMagick (brew install librsvg imagemagick). The outputs are committed.
set -e
cd "$(dirname "$0")/.."
cp scripts/art/icon.svg public/favicon.svg
# iOS rounds the corners itself, so the home-screen icon is a full square.
sed 's/rx="14"/rx="0"/' scripts/art/icon.svg | rsvg-convert -w 180 -h 180 -o public/apple-touch-icon.png
rsvg-convert -w 32 -h 32 scripts/art/icon.svg -o /tmp/spawn-32.png
rsvg-convert -w 16 -h 16 scripts/art/icon.svg -o /tmp/spawn-16.png
magick /tmp/spawn-16.png /tmp/spawn-32.png public/favicon.ico
rm /tmp/spawn-16.png /tmp/spawn-32.png
rsvg-convert -w 1200 -h 630 scripts/art/og-image.svg -o public/og-image.png
magick public/og-image.png -strip -define png:compression-level=9 public/og-image.png
