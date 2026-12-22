# Vandaag

What to do on each day in seven Dutch cities: Amsterdam, Rotterdam, The Hague, Utrecht, Groningen, Eindhoven and Maastricht.

**Live:** https://petvicrec.github.io/vandaag/

Every canal house is a day. Every lit window is something on: yellow is free, white is ticketed.

- Events: loaded from [petvicRec/vandaag-events](https://github.com/petvicRec/vandaag-events), so the list can be updated without touching the site
- `app.js`: city, day and filter controls, and the event list
- `canal.js`: the street (2D canvas) and its reflection (WebGL)

No libraries and no build step. To run it locally:

```
python3 -m http.server
```

Times and prices change, so check each event's source before you go.
