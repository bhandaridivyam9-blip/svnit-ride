#!/usr/bin/env python3
"""Turn an Overpass JSON export (OpenStreetMap, ODbL) into data/campus.json.
Usage: python3 tools/build-campus.py overpass.json
Units are metres; +x east, +z south."""
import json, math, sys

LAT0, LON0 = 21.1627572, 72.7851054
K = 111320.0
def xy(g):
    return [round((g['lon'] - LON0) * K * math.cos(math.radians(LAT0)), 1),
            round((LAT0 - g['lat']) * K, 1)]

def inside(p, poly):
    c = False
    for (ax, az), (bx, bz) in zip(poly, poly[1:] + poly[:1]):
        if (az > p[1]) != (bz > p[1]) and p[0] < (bx - ax) * (p[1] - az) / (bz - az) + ax:
            c = not c
    return c

els = json.load(open(sys.argv[1]))['elements']
boundary = next([xy(g) for g in e['geometry']] for e in els
                if e['type'] == 'way' and e['id'] == 150694694)

def near_campus(p, margin=25):
    if inside(p, boundary):
        return True
    for (ax, az), (bx, bz) in zip(boundary, boundary[1:]):
        dx, dz = bx - ax, bz - az
        t = max(0, min(1, ((p[0]-ax)*dx + (p[1]-az)*dz) / (dx*dx + dz*dz or 1)))
        if math.hypot(p[0]-ax-dx*t, p[1]-az-dz*t) < margin:
            return True
    return False

out = {'boundary': boundary, 'buildings': [], 'roads': [], 'areas': [], 'places': []}
for e in els:
    t = e.get('tags', {})
    name = t.get('name')
    if e['type'] == 'node':
        p = xy(e)
        if name and inside(p, boundary):
            out['places'].append({'n': name, 'p': p})
        continue
    rings = []
    if e['type'] == 'way':
        rings = [[xy(g) for g in e.get('geometry', [])]]
    elif e['type'] == 'relation':
        rings = [[xy(g) for g in m['geometry']] for m in e.get('members', [])
                 if m.get('role') == 'outer' and m.get('geometry')]
    for pts in rings:
        if len(pts) < 2:
            continue
        cx = sum(p[0] for p in pts)/len(pts); cz = sum(p[1] for p in pts)/len(pts)
        if 'highway' in t:
            # keep runs of consecutive on-campus points
            run = []
            for p in pts + [None]:
                if p and near_campus(p):
                    run.append(p)
                else:
                    if len(run) > 1:
                        h = t['highway']
                        w = 4 if h in ('footway', 'path') else 5 if h in ('service', 'living_street') else 7
                        out['roads'].append({'w': w, 'p': run})
                    run = []
        elif name == 'Lake View lake':  # just outside the wall, but part of the view
            out['areas'].append({'k': 'water', 'p': pts[:-1]})
        elif not inside([cx, cz], boundary) or e['id'] == 150694694:
            continue
        elif 'building' in t and len(pts) > 3 and pts[0] == pts[-1]:
            b = {'p': pts[:-1]}
            if name: b['n'] = name
            lv = t.get('building:levels', '')
            if lv.isdigit() and int(lv) > 0: b['l'] = int(lv)
            out['buildings'].append(b)
        elif t.get('leisure') or t.get('landuse') == 'grass' or t.get('natural') in ('water', 'wood', 'shrub'):
            kind = 'water' if t.get('natural') == 'water' else 'wood' if t.get('natural') in ('wood', 'shrub') else 'pitch' if t.get('leisure') == 'pitch' else 'green'
            a = {'k': kind, 'p': pts[:-1]}
            if name: a['n'] = name
            out['areas'].append(a)

json.dump(out, open('data/campus.json', 'w'), separators=(',', ':'), ensure_ascii=False)
print({k: len(v) for k, v in out.items()})
