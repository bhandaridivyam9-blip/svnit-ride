# SVNIT Ride

An independent, browser-based 3D cycling explorer for the SVNIT Surat campus. Not affiliated with SVNIT.

## Features
- Campus buildings, roads and grounds from OpenStreetMap, at metric scale
- Bicycle with pedalling rider, speed-sensitive steering, lean, sprint and brake
- Students walking and cycling, bell, short chats
- Destination search, tap-on-map routing (A*), turn prompts, distance and ETA
- Rotating minimap, discoverable places, day/evening, high/low graphics
- Keyboard and touch controls
- First-person handlebar view (C switches camera)
- Music: an original garba beat, plus official Gujarati uploads through YouTube's embedded player

## Run
    python3 -m http.server 5173

## Rebuild map data
Export the campus area from Overpass as JSON, then:

    python3 tools/build-campus.py overpass.json

## Accuracy
Footprints and road lines come from OpenStreetMap (snapshot of September 2026) and have not been checked against an official SVNIT plan.
The Central Library follows the description on svnit.ac.in (louvres, dome, solar panels). Other building designs, heights, gates, statue, trees, lamps and people are illustrative.
Where mapped roads have small gaps, the router joins them.

## Licence and credits
Code: MIT. Map data (`data/campus.json`): © OpenStreetMap contributors, ODbL — https://www.openstreetmap.org/copyright.
Three.js (MIT) is loaded from jsDelivr.
