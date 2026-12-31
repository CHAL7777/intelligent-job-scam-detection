# 3D pictures

`scene.js` describes every picture in `frontend/art/` (objects, colours, light). It is path traced in the browser and is not part of the website.

To change one, put these files next to `scene.js`, serve the folder, and open `scene.html?name=bait&size=880&samples=420`:

- from `three` 0.180: `three.module.min.js`, `three.core.min.js`, `RoundedBoxGeometry.js`, `RoomEnvironment.js`, `Pass.js`
- `three-gpu-pathtracer` 0.0.23 as `pathtracer.js`, and `three-mesh-bvh` 0.9.1 as `bvh.js`

Names: `bait`, `hook`, `lifering`, `bobber`, `magnifier`, `ad`, `fish-sun`, `fish-coral`, `fish-worried`, `waves`. When the canvas is finished, `png()` in the browser console returns the image.
