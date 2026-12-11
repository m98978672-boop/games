# DFF Reader

`Reader.js` and `ChunkType.js` are adapted from `dff-loader` 1.0.1,
https://github.com/Jackal1337/DFF-Loader (MIT; see LICENSE.txt). The npm
package retains the original copyright notice for andrewixz. Added bounds and
allocation checks and suppressed diagnostic logs; only the parser is used.
No original game model is bundled. Vehicle conversion code in `dff-car.js`
is separate and currently imports geometry and material colors, not textures.
