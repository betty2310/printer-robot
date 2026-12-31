# Printer robot

A 3D DocuCentre-IV 2060 on its shoe cabinet that unfolds into a robot.

- `npm run dev` starts it locally. `npm run build` writes one self-contained `dist/index.html` that also works offline.
- `src/model.js` holds every part in real printer coordinates (millimetres).
- `src/rig.js` holds the fold sequence, leg kinematics and balance. Parts only turn on hinges or slide on rails; nothing is scaled.
- `src/walker.js` plans steps, `src/paper.js` simulates flying A4 sheets.
- In the browser console, `robot.overlaps()` lists parts that cut into each other in the current pose.

The outer size (596 × 640 mm) and 65.1 kg weight come from the printer's spec sheet. Heights, cabinet size, and how the weight is split between parts are estimates from the video.
