import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { inflateSync } from "node:zlib";
import { reflection, types } from "rbx-dom";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const assetRoot = path.resolve(scriptDirectory, "../../assets-vault/packs/kenney-polycity");
const parsedAssetCache = new Map();
const PART_THICKNESS_PER_STUD = 0.002;
const MIN_PART_THICKNESS = 0.012;
const MAX_PART_THICKNESS = 0.05;
const DEGENERATE_EPSILON = 1e-8;

const v3 = (x, y, z) => types.taggedVariant("Vector3", types.vector3(x, y, z));
const color3 = ([r, g, b]) => types.taggedVariant("Color3", types.color3(r, g, b));
const enumValue = (enumName, name) => types.taggedVariant(
  "EnumItem",
  types.enumItem(enumName, reflection.enumItems(enumName)[name]),
);

function frame(position, right, up, back) {
  const rounded = (value) => Math.round(value * 100000) / 100000;
  return types.taggedVariant(
    "CFrame",
    types.cframeFromMatrix(
      types.vector3(...position.map(rounded)),
      types.vector3(...right.map(rounded)),
      types.vector3(...up.map(rounded)),
      types.vector3(...back.map(rounded)),
    ),
  );
}

function readGlb(filePath) {
  const buffer = fs.readFileSync(filePath);
  if (buffer.length < 20 || buffer.toString("ascii", 0, 4) !== "glTF") {
    throw new Error(`Not a binary glTF asset: ${filePath}`);
  }
  if (buffer.readUInt32LE(4) !== 2 || buffer.readUInt32LE(8) !== buffer.length) {
    throw new Error(`Unsupported or malformed GLB header: ${filePath}`);
  }

  let offset = 12;
  let json = null;
  let binary = null;
  while (offset + 8 <= buffer.length) {
    const chunkLength = buffer.readUInt32LE(offset);
    const chunkType = buffer.readUInt32LE(offset + 4);
    offset += 8;
    if (offset + chunkLength > buffer.length) throw new Error(`Truncated GLB chunk: ${filePath}`);
    if (chunkType === 0x4e4f534a) json = JSON.parse(buffer.toString("utf8", offset, offset + chunkLength));
    if (chunkType === 0x004e4942) binary = buffer.subarray(offset, offset + chunkLength);
    offset += chunkLength;
  }
  if (!json || !binary || json.asset?.version !== "2.0") {
    throw new Error(`GLB is missing its JSON or binary chunk: ${filePath}`);
  }
  if (json.buffers?.length !== 1 || json.buffers[0].uri) {
    throw new Error(`Only self-contained GLB buffers are supported: ${filePath}`);
  }
  return { json, binary };
}

function readAccessor(json, binary, accessorIndex) {
  const accessor = json.accessors?.[accessorIndex];
  if (!accessor || accessor.sparse) throw new Error(`Unsupported glTF accessor ${accessorIndex}.`);
  const view = json.bufferViews?.[accessor.bufferView];
  if (!view || (view.buffer ?? 0) !== 0) throw new Error(`Invalid glTF bufferView for accessor ${accessorIndex}.`);

  const componentCounts = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
  const componentBytes = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
  const components = componentCounts[accessor.type];
  const bytes = componentBytes[accessor.componentType];
  if (!components || !bytes) throw new Error(`Unsupported glTF accessor type ${accessor.type}/${accessor.componentType}.`);

  const stride = view.byteStride ?? components * bytes;
  const baseOffset = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  if (baseOffset + (accessor.count - 1) * stride + components * bytes > binary.length) {
    throw new Error(`glTF accessor ${accessorIndex} exceeds its binary buffer.`);
  }

  const data = new DataView(binary.buffer, binary.byteOffset, binary.byteLength);
  const readers = {
    5120: (at) => data.getInt8(at),
    5121: (at) => data.getUint8(at),
    5122: (at) => data.getInt16(at, true),
    5123: (at) => data.getUint16(at, true),
    5125: (at) => data.getUint32(at, true),
    5126: (at) => data.getFloat32(at, true),
  };
  const read = readers[accessor.componentType];
  const values = new Array(accessor.count);
  for (let index = 0; index < accessor.count; index += 1) {
    const row = new Array(components);
    for (let component = 0; component < components; component += 1) {
      const at = baseOffset + index * stride + component * bytes;
      let value = read(at);
      if (accessor.normalized && accessor.componentType !== 5126) {
        if (accessor.componentType === 5120) value = Math.max(value / 127, -1);
        else if (accessor.componentType === 5121) value /= 255;
        else if (accessor.componentType === 5122) value = Math.max(value / 32767, -1);
        else if (accessor.componentType === 5123) value /= 65535;
        else if (accessor.componentType === 5125) value /= 4294967295;
      }
      row[component] = value;
    }
    values[index] = components === 1 ? row[0] : row;
  }
  return values;
}

function decodePng(bytes, label) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (bytes.length < 33 || !bytes.subarray(0, 8).equals(signature)) {
    throw new Error(`Unsupported embedded image in ${label}; expected PNG.`);
  }

  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  const bitDepth = bytes[24];
  const colorType = bytes[25];
  const interlace = bytes[28];
  const channelsByType = { 2: 3, 6: 4 };
  const channels = channelsByType[colorType];
  if (!width || !height || bitDepth !== 8 || !channels || interlace !== 0) {
    throw new Error(`Unsupported PNG format in ${label} (${width}x${height}, depth ${bitDepth}, type ${colorType}, interlace ${interlace}).`);
  }

  const compressed = [];
  let offset = 8;
  while (offset + 12 <= bytes.length) {
    const length = bytes.readUInt32BE(offset);
    const type = bytes.toString("ascii", offset + 4, offset + 8);
    offset += 8;
    if (offset + length + 4 > bytes.length) throw new Error(`Truncated PNG chunk in ${label}.`);
    if (type === "IDAT") compressed.push(bytes.subarray(offset, offset + length));
    offset += length + 4;
    if (type === "IEND") break;
  }

  const raw = inflateSync(Buffer.concat(compressed));
  const rowBytes = width * channels;
  if (raw.length !== height * (rowBytes + 1)) throw new Error(`Unexpected PNG scanline size in ${label}.`);
  const pixels = Buffer.alloc(height * rowBytes);
  const paeth = (a, b, c) => {
    const p = a + b - c;
    const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
  };

  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (rowBytes + 1)];
    const sourceAt = y * (rowBytes + 1) + 1;
    const rowAt = y * rowBytes;
    const previousAt = rowAt - rowBytes;
    if (filter > 4) throw new Error(`Unsupported PNG filter ${filter} in ${label}.`);
    for (let x = 0; x < rowBytes; x += 1) {
      const left = x >= channels ? pixels[rowAt + x - channels] : 0;
      const above = y > 0 ? pixels[previousAt + x] : 0;
      const upperLeft = y > 0 && x >= channels ? pixels[previousAt + x - channels] : 0;
      let predictor = 0;
      if (filter === 1) predictor = left;
      else if (filter === 2) predictor = above;
      else if (filter === 3) predictor = Math.floor((left + above) / 2);
      else if (filter === 4) predictor = paeth(left, above, upperLeft);
      pixels[rowAt + x] = (raw[sourceAt + x] + predictor) & 0xff;
    }
  }
  return { width, height, channels, pixels };
}

function imageForTexture(json, binary, textureIndex, assetPath) {
  const texture = json.textures?.[textureIndex];
  const imageIndex = texture?.source ?? texture?.extensions?.KHR_texture_basisu?.source;
  const image = json.images?.[imageIndex];
  const view = json.bufferViews?.[image?.bufferView];
  if (!view || image.uri) throw new Error(`Texture ${textureIndex} in ${assetPath} is not embedded in the GLB.`);
  const embedded = binary.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength);
  if (image.mimeType !== "image/png") throw new Error(`Only embedded PNG textures are supported (${assetPath}).`);
  return decodePng(embedded, assetPath);
}

function wrapCoordinate(value, mode) {
  if (mode === 33071) return Math.max(0, Math.min(1, value));
  if (mode === 33648) {
    const mirrored = ((value % 2) + 2) % 2;
    return mirrored <= 1 ? mirrored : 2 - mirrored;
  }
  return ((value % 1) + 1) % 1;
}

function sampleImage(image, u, v, sampler) {
  const xCoord = wrapCoordinate(u, sampler?.wrapS ?? 10497) * (image.width - 1);
  const yCoord = wrapCoordinate(v, sampler?.wrapT ?? 10497) * (image.height - 1);
  const x0 = Math.floor(xCoord), y0 = Math.floor(yCoord);
  const x1 = Math.min(image.width - 1, x0 + 1), y1 = Math.min(image.height - 1, y0 + 1);
  const fx = xCoord - x0, fy = yCoord - y0;
  const pixel = (x, y, channel) => image.pixels[(y * image.width + x) * image.channels + channel] / 255;
  const result = [];
  for (let channel = 0; channel < 4; channel += 1) {
    if (channel === 3 && image.channels === 3) {
      result.push(1);
      continue;
    }
    const c00 = pixel(x0, y0, channel), c10 = pixel(x1, y0, channel);
    const c01 = pixel(x0, y1, channel), c11 = pixel(x1, y1, channel);
    result.push((c00 * (1 - fx) + c10 * fx) * (1 - fy) + (c01 * (1 - fx) + c11 * fx) * fy);
  }
  return result;
}

function vec3Accessor(json, binary, index) {
  return readAccessor(json, binary, index);
}

function vec2Accessor(json, binary, index) {
  return index === undefined ? null : readAccessor(json, binary, index);
}

function identityMatrix() {
  return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
}

function multiplyMatrices(a, b) {
  const out = new Array(16).fill(0);
  for (let column = 0; column < 4; column += 1) {
    for (let row = 0; row < 4; row += 1) {
      for (let k = 0; k < 4; k += 1) out[column * 4 + row] += a[k * 4 + row] * b[column * 4 + k];
    }
  }
  return out;
}

function nodeMatrix(node) {
  if (node.matrix) return node.matrix;
  const [x, y, z, w] = node.rotation ?? [0, 0, 0, 1];
  const [sx, sy, sz] = node.scale ?? [1, 1, 1];
  const [tx, ty, tz] = node.translation ?? [0, 0, 0];
  return [
    (1 - 2 * (y * y + z * z)) * sx,
    (2 * (x * y + z * w)) * sx,
    (2 * (x * z - y * w)) * sx,
    0,
    (2 * (x * y - z * w)) * sy,
    (1 - 2 * (x * x + z * z)) * sy,
    (2 * (y * z + x * w)) * sy,
    0,
    (2 * (x * z + y * w)) * sz,
    (2 * (y * z - x * w)) * sz,
    (1 - 2 * (x * x + y * y)) * sz,
    0,
    tx,
    ty,
    tz,
    1,
  ];
}

function transformPoint(matrix, point) {
  const [x, y, z] = point;
  return [
    matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12],
    matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13],
    matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14],
  ];
}

function gatherAssetTriangles(json, binary, assetPath) {
  const textureCache = new Map();
  const triangles = [];
  const nodeVisited = new Set();
  const scene = json.scenes?.[json.scene ?? 0];
  const rootNodes = scene?.nodes ?? json.nodes?.map((_, index) => index) ?? [];

  const visitNode = (nodeIndex, parentMatrix) => {
    if (nodeVisited.has(nodeIndex)) throw new Error(`Cyclic or duplicated glTF node ${nodeIndex} in ${assetPath}.`);
    const node = json.nodes?.[nodeIndex];
    if (!node) throw new Error(`Invalid glTF node ${nodeIndex} in ${assetPath}.`);
    nodeVisited.add(nodeIndex);
    const worldMatrix = multiplyMatrices(parentMatrix, nodeMatrix(node));
    if (node.mesh !== undefined) {
      const mesh = json.meshes?.[node.mesh];
      if (!mesh) throw new Error(`Invalid glTF mesh ${node.mesh} in ${assetPath}.`);
      for (const primitive of mesh.primitives ?? []) {
        if ((primitive.mode ?? 4) !== 4) throw new Error(`Non-triangle GLB primitive in ${assetPath}.`);
        const positions = vec3Accessor(json, binary, primitive.attributes.POSITION);
        const attributeUvs = new Map();
        for (const [semantic, index] of Object.entries(primitive.attributes)) {
          const match = /^TEXCOORD_(\d+)$/.exec(semantic);
          if (match) attributeUvs.set(Number(match[1]), vec2Accessor(json, binary, index));
        }
        const indices = primitive.indices === undefined
          ? positions.map((_, index) => index)
          : readAccessor(json, binary, primitive.indices);
        const material = primitive.material === undefined ? null : json.materials?.[primitive.material];
        const pbr = material?.pbrMetallicRoughness ?? {};
        const textureInfo = pbr.baseColorTexture;
        let texture = null;
        if (textureInfo) {
          const textureIndex = textureInfo.index;
          if (!textureCache.has(textureIndex)) {
            textureCache.set(textureIndex, imageForTexture(json, binary, textureIndex, assetPath));
          }
          const descriptor = {
            image: textureCache.get(textureIndex),
            sampler: json.samplers?.[json.textures?.[textureIndex]?.sampler] ?? {},
          };
          texture = descriptor;
        }
        const vertices = positions.map((position, index) => ({
          position: transformPoint(worldMatrix, position),
          uvs: new Map([...attributeUvs].map(([coordIndex, values]) => [coordIndex, values[index]])),
        }));
        const alphaMode = material?.alphaMode ?? "OPAQUE";
        const alphaCutoff = material?.alphaCutoff ?? 0.5;
        const baseColor = pbr.baseColorFactor ?? [1, 1, 1, 1];
        const mapUv = (uv) => {
          const transform = textureInfo?.extensions?.KHR_texture_transform ?? {};
          const scale = transform.scale ?? [1, 1];
          const offset = transform.offset ?? [0, 0];
          const rotation = transform.rotation ?? 0;
          const cos = Math.cos(rotation), sin = Math.sin(rotation);
          const scaledU = uv[0] * scale[0], scaledV = uv[1] * scale[1];
          return [offset[0] + cos * scaledU - sin * scaledV, offset[1] + sin * scaledU + cos * scaledV];
        };
        const colorAt = (triangleVertices, barycentric) => {
          let sampled = [1, 1, 1, 1];
          const coordIndex = textureInfo?.extensions?.KHR_texture_transform?.texCoord ?? textureInfo?.texCoord ?? 0;
          if (texture && triangleVertices.every((vertex) => vertex.uvs.has(coordIndex))) {
            const uv = [0, 0];
            for (let i = 0; i < 3; i += 1) {
              uv[0] += triangleVertices[i].uvs.get(coordIndex)[0] * barycentric[i];
              uv[1] += triangleVertices[i].uvs.get(coordIndex)[1] * barycentric[i];
            }
            const mapped = mapUv(uv);
            sampled = sampleImage(texture.image, mapped[0], mapped[1], texture.sampler);
          }
          const color = baseColor.slice(0, 3).map((value, index) => value * sampled[index]);
          let alpha = alphaMode === "BLEND" ? baseColor[3] * sampled[3] : 1;
          if (alphaMode === "MASK") alpha = alpha < alphaCutoff ? 0 : 1;
          return { color, alpha };
        };

        for (let index = 0; index + 2 < indices.length; index += 3) {
          const triangleVertices = [vertices[indices[index]], vertices[indices[index + 1]], vertices[indices[index + 2]]];
          if (triangleVertices.some((vertex) => !vertex)) throw new Error(`Invalid glTF triangle index in ${assetPath}.`);
          triangles.push({ vertices: triangleVertices, colorAt: (barycentric) => colorAt(triangleVertices, barycentric) });
        }
      }
    }
    for (const child of node.children ?? []) visitNode(child, worldMatrix);
    nodeVisited.delete(nodeIndex);
  };

  for (const nodeIndex of rootNodes) visitNode(nodeIndex, identityMatrix());
  if (!triangles.length) throw new Error(`No triangle geometry found in ${assetPath}.`);
  return triangles;
}

function loadAssetTriangles(assetPath) {
  if (parsedAssetCache.has(assetPath)) return parsedAssetCache.get(assetPath);
  const absolutePath = path.resolve(assetRoot, assetPath);
  if (!absolutePath.startsWith(assetRoot + path.sep)) throw new Error(`Asset path escapes the Kenney pack: ${assetPath}`);
  if (!fs.existsSync(absolutePath)) throw new Error(`Missing Kenney GLB asset: ${assetPath}`);
  const { json, binary } = readGlb(absolutePath);
  const triangles = gatherAssetTriangles(json, binary, assetPath);
  parsedAssetCache.set(assetPath, triangles);
  return triangles;
}

function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function subtract(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function multiply(vector, scalar) { return vector.map((value) => value * scalar); }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function magnitude(vector) { return Math.sqrt(dot(vector, vector)); }
function unit(vector) {
  const length = magnitude(vector);
  if (length < DEGENERATE_EPSILON) return null;
  return multiply(vector, 1 / length);
}

function barycentricGridPoint(triangle, i, j, divisions) {
  const barycentric = [1 - (i + j) / divisions, i / divisions, j / divisions];
  const position = [0, 0, 0];
  for (let vertex = 0; vertex < 3; vertex += 1) {
    position[0] += triangle.vertices[vertex].position[0] * barycentric[vertex];
    position[1] += triangle.vertices[vertex].position[1] * barycentric[vertex];
    position[2] += triangle.vertices[vertex].position[2] * barycentric[vertex];
  }
  return { position, barycentric };
}

function subdivideTriangle(triangle, divisions) {
  const points = new Map();
  const key = (i, j) => `${i}:${j}`;
  const point = (i, j) => {
    const id = key(i, j);
    if (!points.has(id)) points.set(id, barycentricGridPoint(triangle, i, j, divisions));
    return points.get(id);
  };
  const result = [];
  for (let i = 0; i < divisions; i += 1) {
    for (let j = 0; j < divisions - i; j += 1) {
      result.push([point(i, j), point(i + 1, j), point(i, j + 1)]);
      if (i + j < divisions - 1) result.push([point(i + 1, j), point(i + 1, j + 1), point(i, j + 1)]);
    }
  }
  return result;
}

function splitTriangleIntoWedges(vertices, tint, name, scale, output) {
  const [a, b, c] = vertices;
  const thickness = Math.min(MAX_PART_THICKNESS, Math.max(MIN_PART_THICKNESS, scale * PART_THICKNESS_PER_STUD));
  const wedgeColor = color3(tint.color);
  const material = enumValue("Material", "SmoothPlastic");

  const pushWedge = (partName, position, xAxis, yAxis, zAxis, height, width) => {
    if (height < DEGENERATE_EPSILON || width < DEGENERATE_EPSILON || tint.alpha < 0.025) return;
    const properties = {
      Anchored: true,
      CanCollide: false,
      CanQuery: false,
      CanTouch: false,
      CastShadow: false,
      CFrame: frame(position, xAxis, yAxis, zAxis),
      Color: wedgeColor,
      Material: material,
      Size: v3(thickness, height, width),
    };
    if (tint.alpha < 0.999) properties.Transparency = 1 - tint.alpha;
    output.push({ className: "WedgePart", name: partName, properties });
  };

  // Preserve exact right-angle faces as one wedge instead of splitting them further.
  for (let corner = 0; corner < 3; corner += 1) {
    const origin = vertices[corner];
    const legA = subtract(vertices[(corner + 1) % 3], origin);
    const legB = subtract(vertices[(corner + 2) % 3], origin);
    const lengthA = magnitude(legA), lengthB = magnitude(legB);
    if (lengthA < DEGENERATE_EPSILON || lengthB < DEGENERATE_EPSILON) continue;
    const angleCosine = Math.abs(dot(legA, legB) / (lengthA * lengthB));
    if (angleCosine < 1e-5) {
      const up = unit(legA);
      const back = multiply(unit(legB), -1);
      const right = unit(cross(up, back));
      if (!right) continue;
      const position = add(add(origin, multiply(legA, 0.5)), multiply(legB, 0.5));
      pushWedge(name + "r", position, right, up, back, lengthA, lengthB);
      return;
    }
  }

  const edges = [
    { longest: subtract(c, a), other: subtract(b, a), origin: a },
    { longest: subtract(a, b), other: subtract(c, b), origin: b },
    { longest: subtract(b, c), other: subtract(a, c), origin: c },
  ];
  let edge = edges[0];
  for (let index = 1; index < edges.length; index += 1) {
    if (magnitude(edges[index].longest) > magnitude(edge.longest)) edge = edges[index];
  }

  const longestLength = magnitude(edge.longest);
  const otherLength = magnitude(edge.other);
  if (longestLength < DEGENERATE_EPSILON || otherLength < DEGENERATE_EPSILON) return;
  const back = unit(edge.longest);
  const cosine = Math.max(-1, Math.min(1, dot(back, unit(edge.other))));
  const theta = Math.acos(cosine);
  const widthA = Math.cos(theta) * otherLength;
  const widthB = longestLength - widthA;
  const height = Math.sin(theta) * otherLength;
  if (height < DEGENERATE_EPSILON) return;

  const right = unit(cross(edge.longest, edge.other));
  const up = unit(cross(right, edge.longest));
  if (!right || !up) return;
  const widthEpsilon = Math.max(DEGENERATE_EPSILON, longestLength * 1e-6);
  if (widthA > widthEpsilon) {
    const position = add(edge.origin, multiply(edge.other, 0.5));
    pushWedge(name + "a", position, multiply(right, -1), up, back, height, widthA);
  }
  if (widthB > widthEpsilon) {
    const position = add(add(edge.origin, edge.longest), multiply(subtract(edge.other, edge.longest), 0.5));
    pushWedge(name + "b", position, right, up, multiply(back, -1), height, widthB);
  }
}

function pointAtAssetLocation(point, minY, position, scale, yaw) {
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  const x = point[0] * scale;
  const y = (point[1] - minY) * scale;
  const z = point[2] * scale;
  return [
    position[0] + cos * x + sin * z,
    position[1] + y,
    position[2] - sin * x + cos * z,
  ];
}

export function createGlbModel({ name, assetPath, position, scale = 1, yaw = 0, subdivisions = 1 }) {
  if (!Array.isArray(position) || position.length !== 3 || !position.every(Number.isFinite)) {
    throw new Error(`Invalid target position for GLB model ${name}.`);
  }
  if (!Number.isFinite(scale) || scale <= 0) throw new Error(`Invalid scale for GLB model ${name}.`);
  if (!Number.isInteger(subdivisions) || subdivisions < 1 || subdivisions > 4) {
    throw new Error(`Texture subdivisions for ${name} must be an integer from 1 to 4.`);
  }

  const sourceTriangles = loadAssetTriangles(assetPath);
  let minY = Infinity;
  for (const triangle of sourceTriangles) {
    for (const vertex of triangle.vertices) minY = Math.min(minY, vertex.position[1]);
  }
  const children = [];
  let faceIndex = 0;
  for (const triangle of sourceTriangles) {
    const chunks = subdivideTriangle(triangle, subdivisions);
    for (const points of chunks) {
      const centroid = [0, 0, 0];
      for (const point of points) {
        for (let axis = 0; axis < 3; axis += 1) centroid[axis] += point.barycentric[axis] / 3;
      }
      const tint = triangle.colorAt(centroid);
      if (tint.alpha < 0.025) continue;
      const worldPoints = points.map((point) => pointAtAssetLocation(point.position, minY, position, scale, yaw));
      splitTriangleIntoWedges(worldPoints, tint, `F${String(faceIndex).padStart(4, "0")}`, scale, children);
      faceIndex += 1;
    }
  }
  if (!children.length) throw new Error(`GLB model ${name} generated no Roblox geometry.`);
  return { className: "Model", name, children };
}
