// CPU inference in an isolated worker keeps the scene's GPU available for Three.js.
// Input is a single transferred RGBA buffer. Only bounding boxes return to the page.
import { tf, env, nets } from './face-api.esm.js';

const model = nets.tinyFaceDetector;
async function load() {
  // Tensor input needs no DOM. FaceAPI checks these types in toNetInput().
  env.setEnv({ Image: class {}, Video: class {}, Canvas: class {} });
  // One worker thread. No cross-origin isolation or external dependencies.
  tf.env().set('WASM_HAS_MULTITHREAD_SUPPORT', false);
  tf.setWasmPaths(new URL('.', import.meta.url).href);
  if (!await tf.setBackend('wasm').catch(() => false)) await tf.setBackend('cpu');
  await tf.ready();
  const [manifest, binary] = await Promise.all(
    ['tiny_face_detector_model-weights_manifest.json', 'tiny_face_detector_model.bin']
      .map(name => fetch(new URL(name, import.meta.url), {mode:'same-origin'}))
  );
  if (!manifest.ok || !binary.ok) throw Error('Missing local face detector assets');
  const [{weights}] = await manifest.json();
  model.loadFromWeightMap(tf.io.decodeWeights(await binary.arrayBuffer(), weights));
  self.postMessage({type:'ready', fast:tf.getBackend()==='wasm'});
}

let rgb;
async function locate({data:{rgba,width,height}}) {
  if (!rgb || rgb.length !== width*height*3) rgb = new Uint8Array(width*height*3);
  for (let i=0,j=0; i<rgba.length; i+=4) {
    rgb[j++] = rgba[i];
    rgb[j++] = rgba[i+1];
    rgb[j++] = rgba[i+2];
  }
  const tensor = tf.tensor3d(rgb, [height,width,3], 'int32');
  try {
    const results = await model.locateFaces(tensor, {
      inputSize: Math.max(width,height), scoreThreshold: 0.39
    });
    const faces = results.map(({score,box:b}) => ({
      x: (b.x+b.width/2)/width, y: (b.y+b.height/2)/height,
      size: Math.sqrt((b.width*b.height)/(width*height)), score
    })).filter(f => f.size>0.042 && f.x>0 && f.y>0 && f.x<1 && f.y<1);
    self.postMessage({type:'faces',faces});
  } finally {
    tensor.dispose();
  }
}
self.onmessage = e => locate(e).catch(() => self.postMessage({type:'failed'}));
load().catch(() => self.postMessage({type:'failed'}));
