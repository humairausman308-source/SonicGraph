# SonicGraph

Hear the structure of code and flowcharts through stereo sound, earcons and speech.

## Features
- Parses JavaScript, TypeScript and a Mermaid flowchart subset
- Keyboard navigation, Radar Pulse, overview and audio tour
- Pitch shows depth; left/right panning shows branch order

## Run
```
npm install
npm run dev
```

## Keys
Click the structure tree first. Arrows: move. Space: radar pulse. S: speak node. O: overview. T: audio tour. Esc: stop.

## Limitations
- Stereo panning, not 3D audio
- Code graphs show structure and calls, not full control flow
- Image diagrams are not supported yet
- The Python parser needs the separate server in `api/`
- Not yet tested with blind users