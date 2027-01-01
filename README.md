# Nyx — Personal Life Dashboard

Open `index.html` in a browser. No build step. Chart.js and the Manrope font load from a CDN, so the chart needs an internet connection.
For consistent saved data, always open it from the same place (same folder or same URL), or serve it: `python3 -m http.server`.

## Rules used
- Sleep: under 5h or 12h+ Poor (red), 5h to under 7h or over 8.5h to under 12h Moderate (yellow), 7h to 8.5h Good (green).
- A night belongs to its wake-up date. Several entries on one date are added together.
- Goal progress: milestones plus one-off tasks. Daily/weekly habits reset each day/week and do not change progress.
- Quarter progress averages three goal slots; year progress averages twelve.
- Data lives in LocalStorage under `nyx.v1`. Use Settings to export/import JSON.
