# SVNIT Ride

An independent, browser-based 3D cycling prototype for exploring the SVNIT campus.

## Current prototype
- Three.js 3D campus scene with named academic buildings, hostels, roads, trees and landmarks.
- Third-person bicycle follow camera and a free orbit camera.
- Keyboard and mobile touch controls, acceleration, braking and sprinting.
- Live distance, speed and ride-time indicators.
- Destination selector, basic campus-road route guidance and minimap.
- Responsive layout for desktop and mobile browsers.

## Run locally
This is a static ES-module site. From the project directory, run a local web server, for example:

```bash
python -m http.server 5173
```

Then open `http://localhost:5173`.

## Accuracy note
The current campus scene is an illustrative first-pass model. Building positions, footprints and road geometry need validation against an authoritative campus GIS/site plan or properly licensed OpenStreetMap data before being treated as a precise navigation map. The project is not affiliated with SVNIT.

## Credits and licensing
Three.js is loaded from jsDelivr. Campus geometry in this prototype is hand-authored and approximate. If OpenStreetMap data is added, provide the required attribution and comply with the Open Database License (ODbL). See https://www.openstreetmap.org/copyright.

The source code in this repository is available under the MIT License; see `LICENSE`.
