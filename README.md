# Printer robot

A 3D DocuCentre-IV 2060 on its shoe cabinet that unfolds into a robot.

- `npm run dev` starts it locally. `npm run build` writes one self-contained `dist/index.html` that also works offline.
- `npm run check` tests the mechanism without a browser: at every moment of the transformation, and while the robot walks, waves, shoots and dances, no part may cut into another and the balance point must stay inside the boots.
- `src/model.js` holds every part in real printer coordinates (millimetres).
- `src/rig.js` holds the fold sequence, leg kinematics and balance. Parts only turn on hinges or slide on rails; nothing is scaled. The whole sequence is one table, `SEQUENCE`: the pose, the text on the LCD and the servo and latch sounds are all read from it.
- `src/walker.js` plans steps, `src/acts.js` holds wave, paper blast and dance, `src/springs.js` makes the body sink and the antenna fins quiver after a jolt, `src/paper.js` simulates flying A4 sheets.
- `src/materials.js` and `src/surface.js` describe the plastics, metal, rubber and glass. There are no image files: grain, smudges and labels are all generated.
- `src/post.js` and `src/ao.js` finish the picture: shading in corners and gaps, and a glow around the lamps.
- In the browser console, `robot.overlaps()` lists parts that cut into each other in the current pose.

The outer size (596 × 640 mm) and 65.1 kg weight come from the printer's spec sheet. Heights, cabinet size, and how the weight is split between parts are estimates from the video.
