const clamp = value => Math.max(-1, Math.min(1, value));
const neutral = () => ({x:0, y:0, z:0});
const stopStream = stream => stream?.getTracks().forEach(track => track.stop());

function cameraError(error) {
  switch (error.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'Camera blocked. Open the site in its own tab and allow camera access.';
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'No camera found. Connect a webcam and try again.';
    case 'NotReadableError':
    case 'AbortError':
      return 'Camera unavailable. Close other camera apps and try again.';
    default:
      return 'Camera unavailable. Check your camera settings and try again.';
  }
}

// Favor a large, confident face. During a brief occlusion retain the last
// viewer's position instead of jumping to another person across the room.
function selectFace(faces, previous) {
  let choice, best = -Infinity;
  for (const face of faces) {
    const distance = previous ? Math.hypot(face.x-previous.x, face.y-previous.y) : 0;
    if (distance > 0.34 || (!previous && face.score < 0.46)) continue;
    const rank = face.score * Math.sqrt(face.size) - distance * 1.8;
    if (rank > best) { best = rank; choice = face; }
  }
  return choice;
}

// The filter is gentle during a deliberate movement, firmer at rest.
// Separate gains prevent bounding box jitter from causing a zoom pulse.
function smooth(current, target, seconds, depth = false) {
  const error = target-current;
  const change = Math.max(0, Math.abs(error) - (depth ? .038 : .009));
  const rate = (depth ? 4 : 9) + Math.min(1,change*4) * (depth ? 9 : 22);
  return current + Math.sign(error)*change*(1-Math.exp(-seconds*rate));
}

/**
 * Single-viewer camera input. No image uploads, snapshots or microphone.
 * Call start() from a user gesture. Resolves true once frames are flowing.
 * Permission, device, model and processing failures stop capture, report
 * onState('error', message) and resolve a pending start() with false.
 * Video is raw; use scaleX(-1) for a mirror preview. onPose is mirrored.
 */
export class HeadTracker {
  constructor(onPose = () => {}, onState = () => {}) {
    this.onPose = onPose;
    this.onState = onState;
    this.state = 'off';
    this.video = document.createElement('video');
    this.video.muted = true;
    this.video.playsInline = true;
    this._hide = () => this.stop();
  }

  _set(state, detail) {
    if (state === this.state) return;
    this.state = state;
    this.onState(state, detail);
  }

  async start(deviceId) {
    if (this.session) return this.session.started;
    const s = this.session = {pose:neutral(),deviceId};
    s.started = new Promise(resolve => { s.resolve = resolve; });
    window.addEventListener('pagehide', this._hide);
    this._set('loading', 'Starting camera');
    if (s === this.session) this._open(s).catch(err => {
      this._finish(s, s.stream ? 'Head tracking failed to start. Reload and try again.' : cameraError(err));
    });
    return s.started;
  }

  async _open(s) {
    if (!navigator.mediaDevices?.getUserMedia) {
      this._finish(s, 'Open this site in a secure browser tab with camera access.');
      return;
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      video:{...(s.deviceId?{deviceId:{exact:s.deviceId}}:{facingMode:'user'}), width:{ideal:640}, height:{ideal:480}, frameRate:{ideal:30}},
      audio:false
    });
    // A permission prompt can outlive a Stop click or a page transition.
    if (this.session !== s) { stopStream(stream); return; }
    s.stream = stream;
    const track = stream.getVideoTracks()[0];
    if (!track || track.readyState === 'ended') return this._finish(s, 'Camera disconnected.');
    track.onended = () => this._finish(s, 'Camera disconnected. Reconnect and try again.');
    this.video.srcObject = stream;
    s.canvas = document.createElement('canvas');
    s.ctx = s.canvas.getContext('2d', {willReadFrequently:true, alpha:false});
    if (!s.ctx) return this._finish(s, 'Video processing is unavailable in this browser.');
    const worker = s.worker = new Worker(new URL('./detector.js', import.meta.url), {type:'module'});
    const fail = () => this._finish(s, 'Head tracking unavailable. Reload the site and try again.');
    const begin = () => {
      if (s !== this.session || !s.resolution || !s.playing) return;
      clearTimeout(s.watchdog);
      this._set('searching', 'Look toward the camera');
      s.resolve(true);
      this._capture(s);
    };
    worker.onerror = worker.onmessageerror = fail;
    s.watchdog = setTimeout(fail, 25000);
    worker.onmessage = ({data}) => {
      if (s !== this.session) return;
      if (data.type === 'ready') {
        s.resolution = data.fast ? 320 : 192;
        begin();
      } else if (data.type === 'faces') {
        clearTimeout(s.watchdog);
        this._update(s,data.faces);
        // Backpressure: wait for a result before sampling the next frame.
        if (s === this.session) {
          const delay = Math.max(0, 50 - (performance.now()-s.sampleAt));
          s.timer = setTimeout(() => this._capture(s), delay);
        }
      } else fail();
    };
    await this.video.play();
    s.playing = true;
    begin();
  }

  _capture(s) {
    if (this.session !== s) return;
    const video = this.video;
    if (document.hidden || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
      if (!document.hidden) {
        s.stalled ??= performance.now();
        if (performance.now()-s.stalled > 7000) return this._finish(s, 'No video signal. Restart the camera.');
      }
      s.timer = setTimeout(() => this._capture(s), 180);
      return;
    }
    s.stalled = undefined;
    const scale = s.resolution/Math.max(video.videoWidth,video.videoHeight);
    const width = Math.round(video.videoWidth*scale), height = Math.round(video.videoHeight*scale);
    if (s.canvas.width !== width) s.canvas.width = width;
    if (s.canvas.height !== height) s.canvas.height = height;
    s.sampleAt = performance.now();
    try {
      s.ctx.drawImage(video,0,0,width,height);
      const rgba = s.ctx.getImageData(0,0,width,height).data;
      s.worker.postMessage({rgba,width,height},[rgba.buffer]);
      s.watchdog = setTimeout(() => this._finish(s,'Head tracking stalled. Restart the camera.'),10000);
    } catch {
      this._finish(s,'Unable to process camera frames. Restart the camera.');
    }
  }

  _update(s, faces) {
    const now = performance.now();
    const face = selectFace(faces, s.last);
    if (!face) {
      if (s.last && now-s.seen > 640) {
        s.last = null;
        s.pose = neutral();
        this.onPose({...s.pose});
        this._set('lost', 'Step back into view');
      }
      return;
    }
    const seconds = s.last ? Math.min(.15,(now-s.seen)/1000) : .08;
    s.seen = now;
    s.last = face;
    // Neutral is the first visible face unless re-centered by the user.
    const base = s.base ??= face;
    const p = s.pose;
    p.x = smooth(p.x,clamp((base.x-face.x)/.24),seconds);
    p.y = smooth(p.y,clamp((base.y-face.y)/.19),seconds);
    p.z = smooth(p.z,clamp(Math.log(face.size/base.size)/.44),seconds,true);
    this._set('tracking','Tracking');
    if (this.session === s) this.onPose({...p});
  }

  center() {
    const s = this.session;
    if (!s?.last || performance.now()-s.seen > 500) return false;
    s.base = s.last;
    s.pose = neutral();
    this.onPose({...s.pose});
    return true;
  }

  _finish(s, message) {
    if (!s || s !== this.session) return;
    this.session = null;
    clearTimeout(s.timer);
    clearTimeout(s.watchdog);
    window.removeEventListener('pagehide', this._hide);
    s.worker?.terminate();
    stopStream(s.stream);
    this.video.pause();
    this.video.srcObject = null;
    if (s.canvas) s.canvas.width = 0;
    s.resolve(false);
    this._set(message ? 'error' : 'off', message || 'Camera off');
  }

  stop() {
    if (this.session) this._finish(this.session);
    else this._set('off','Camera off');
  }
}
