# Printer robot

A 3D DocuCentre-IV 2060 on its shoe cabinet that unfolds into a robot.

- `npm run dev` starts it locally. `npm run build` writes one self-contained `dist/index.html` that also works offline.
- `npm run check` samples the fold in both directions at 200 poses per second. It also tests walking, waving, shooting and dancing. It checks the projected balance point against the planted boots and flags overlaps deeper than 4 mm between collision boxes. The boxes approximate the parts. They omit trim and allow named contacts such as a hand inside its forearm.
- `src/model.js` holds every part in real printer coordinates (millimetres).
- `src/rig.js` holds the fold sequence, leg kinematics and balance. Parts only turn on hinges or slide on rails; nothing is scaled. The whole sequence is one table, `SEQUENCE`: the pose, the text on the LCD and the servo and latch sounds are all read from it.
- `src/walker.js` plans steps, `src/acts.js` holds wave, paper blast and dance, `src/springs.js` makes the body sink and the antenna fins quiver after a jolt, `src/paper.js` simulates flying A4 sheets.
- `src/materials.js` and `src/surface.js` describe the plastics, metal, rubber and glass. There are no image files: grain, smudges and labels are all generated.
- `src/post.js` and `src/ao.js` finish the picture: shading in corners and gaps, and a glow around the lamps.
- In the browser console, `robot.overlaps()` lists overlapping collision boxes by part pair in the current pose.

The outer size (596 × 640 mm) and 65.1 kg weight come from the printer's spec sheet. Heights, cabinet size, and how the weight is split between parts are estimates from the video.

## Mechanical inspector

Open **Mechanical inspector** in the development build. Click a part or choose it from the list. Orange outlines show its collision boxes. **Balance** shows the center of mass and the outline of the planted boots in green.

Drag the joint slider to pause the fold and move one hinge or rail within its stops. The inspector and animation use the same `JOINTS` definitions. Linked parts such as the knees follow the rig and are read only. Use the Printer to Robot slider to scrub the whole mechanism.

To test the warning, start with the printer folded. Select **Imaging drum** and move its rail to about 55 mm. The closed flaps and shelf should turn red. **Reset joint** restores the current pose. Changing parts, scrubbing, starting playback or closing the inspector also clears the override. The offline build omits the inspector.
