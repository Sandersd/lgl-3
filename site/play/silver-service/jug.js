// Rolled stainless diner creamer. Coordinates are local, with +X toward the spout.
export function makeJug(THREE, chrome, interior, well) {
  const { Vector2: V2, Vector3: V3 } = THREE;
  const group = new THREE.Group();
  group.name = 'Creamer';
  const tau = Math.PI * 2;
  const tip = new V3();

  // Uniform cubic B-splines give continuous curvature across the highlights.
  function profile(points, steps) {
    const p = points.map(pair => new V2(...pair));
    p.unshift(p[0].clone().multiplyScalar(2).sub(p[1]));
    p.push(p.at(-1).clone().multiplyScalar(2).sub(p.at(-2)));
    const path = [];
    for (let j = 0; j < p.length - 3; j++) {
      for (let i = 0; i < steps; i++) {
        const t = i / steps, s = 1-t;
        path.push(new V2()
          .addScaledVector(p[j], s*s*s / 6)
          .addScaledVector(p[j+1], (4-6*t*t+3*t*t*t) / 6)
          .addScaledVector(p[j+2], (4-6*s*s+3*s*s*s) / 6)
          .addScaledVector(p[j+3], t*t*t / 6));
      }
    }
    path.push(p.at(-2));
    return path;
  }

  // Closed rings share vertices around the back. Weight tangents by sample
  // spacing, especially where the broad body meets the small rolled edge.
  function tangent(a,b,c) {
    if (!a || !c) return (c || b).clone().sub(a || b).normalize();
    const u = b.clone().sub(a), v = c.clone().sub(b);
    const x = u.lengthSq(), y = v.lengthSq();
    return u.multiplyScalar(y).addScaledVector(v,x).normalize();
  }

  function mesh(name, rings, mats, split = 0, caps = null) {
    const count = rings[0].length;
    const pos = [], norm = [], idx = [];
    for (let j = 0; j < rings.length; ++j) {
      const row = rings[j];
      for (let i = 0; i < count; ++i) {
        const point = row[i], next = (i + 1) % count;
        const du = row[next].clone().sub(row[(i + count-1) % count]);
        const dv = tangent(rings[j-1]?.[i], point, rings[j+1]?.[i]);
        pos.push(point.x,point.y,point.z);
        const n = dv.cross(du).normalize();
        norm.push(n.x,n.y,n.z);
        if (j < rings.length-1) {
          const a = j*count+i, b = j*count+next;
          idx.push(a,a+count,b, b,a+count,b+count);
        }
      }
    }
    // A single pole per cap keeps the flat bottoms watertight.
    const cut = split * count * 6;
    if (caps) {
      const pole = pos.length / 3, last = pole-count;
      pos.push(0,caps[0],0, 0,caps[1],0);
      norm.push(0,-1,0, 0,1,0);
      for (let i = 0; i < count; ++i) {
        const k = (i+1)%count;
        idx.push(pole+1,last+k,last+i);
      }
      const disk = [];
      for (let i = 0; i < count; ++i) disk.push(pole,i,(i+1)%count);
      idx.unshift(...disk);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    geometry.setAttribute('normal',new THREE.Float32BufferAttribute(norm,3));
    geometry.setIndex(idx);
    if (split) {
      const boundary = cut + (caps ? 3*count : 0);
      geometry.addGroup(0,boundary,0);
      geometry.addGroup(boundary,idx.length-boundary,1);
    }
    const item = new THREE.Mesh(geometry,mats);
    item.name = name;
    group.add(item);
  }

  const turns = 128;
  const around = fn => Array.from({length:turns},(_,i) => fn(i,tau*i/turns));
  const shape = profile([
    [.24,.052],[.485,.052],[.590,.049],[.651,.003],[.687,-.0015],
    [.720,.003],[.748,.028],[.748,.056],[.731,.079],[.777,.108],
    [.927,.206],[1.058,.329],[1.161,.553],[1.178,.793],[1.148,1.052],
    [1.049,1.352],[.934,1.628],[.882,1.881],[.884,2.09],
    [.915,2.231],[.932,2.277]
  ],5);

  const outer = shape.map(({x:r,y}) => around((i,angle) => {
    const co = Math.cos(angle), si = Math.sin(angle);
    const flare = Math.exp(13*(co-1)) * Math.pow(Math.max(0,(y-1.52)/.757),2.3);
    return new V3(r*co + .415*flare, y+.046*flare, r*si);
  }));

  const inner = [], thickness = .034;
  const edge = outer.at(-1), normals = [], up = [];
  for (let j = 0; j < outer.length; j++) {
    if (shape[j].y < .145) continue;
    const row = outer[j];
    inner.push(around(i => {
      const u = row[(i+1)%turns].clone().sub(row[(i+turns-1)%turns]).normalize();
      const v = tangent(outer[j-1][i],row[i],outer[j+1]?.[i]);
      const n = v.cross(u).normalize();
      if (row === edge) {
        normals.push(n);
        up.push(u.cross(n).normalize());
      }
      return row[i].clone().addScaledVector(n,-thickness);
    }));
  }

  // Sweep the rim in the local normal plane, including around the pour lip.
  const body = outer.slice();
  function bead(x,y) {
    const ring = around(i => edge[i].clone().addScaledVector(normals[i],x)
      .addScaledVector(up[i],y));
    body.push(ring);
    if (ring[0].x > tip.x) tip.copy(ring[0]);
  }
  const roll = .046, core = roll-thickness;
  for (let i = 1; i <= 6; i++) {
    const t = i/6, s = 1-t;
    bead((core+roll)*t*t*(3-2*t), .061*s*s*t+.033*s*t*t+.040*t*t*t);
  }
  for (let i = 1; i <= 16; i++) {
    const a = Math.PI*i/16;
    bead(core+roll*Math.cos(a), .040+roll*Math.sin(a));
  }
  bead(-thickness,.021);
  const split = body.length;
  body.push(...inner.reverse());
  const start = body.at(-1)[0];
  const ctrl = start.clone().addScaledVector(
    start.clone().sub(body.at(-2)[0]).normalize(),.11
  );
  const floorY = .119;
  for (let i = 1; i <= 9; i++) {
    const t = i/9, s = 1-t;
    const r = s**3*start.x + 3*t*s*s*ctrl.x + 3*t*t*s*.61 + t**3*.45;
    const y = s**3*start.y + 3*t*s*s*ctrl.y + (3*t*t*s+t**3)*floorY;
    body.push(around((k,a) => new V3(r*Math.cos(a),y,r*Math.sin(a))));
  }
  mesh('Rolled rim and bowl',body,[chrome,interior],split,[shape[0].y,floorY]);

  // A bent, softly squared strap with flared, inset attachment points.
  const path = profile([
    [-.872,2.078],[-1.058,2.078],[-1.331,2.144],[-1.598,2.106],
    [-1.787,1.914],[-1.79,1.638],[-1.654,1.361],[-1.406,1.124],
    [-1.312,.912],[-1.254,.815],[-1.147,.815]
  ],7);
  const handle = path.map((p,j) => {
    const dir = tangent(path[j-1],p,path[j+1]);
    const scale = 1+.40*Math.exp(-Math.min(j,path.length-1-j)*.47);
    return Array.from({length:24},(_,i) => {
      const a = tau*i/24, c = Math.cos(a), s = Math.sin(a);
      const w = .072*c*(1+.25*s*s)*scale;
      return new V3(p.x+dir.y*w, p.y-dir.x*w, .107*s*(1+.25*c*c)*scale);
    });
  });
  mesh('Loop handle',handle,chrome);
  // Intersect radial profiles with a horizontal free surface in the tipped
  // vessel. Work locally so the liquid remains level as the parent tilts.
  const fillGeo=new THREE.BufferGeometry(),bands=14;
  const coords=new THREE.BufferAttribute(new Float32Array(3*(bands+1)*turns),3);
  const indexes=[];
  for(let j=0;j<bands;j++)for(let i=0;i<turns;i++){
    const a=j*turns+i, b=j*turns+(i+1)%turns;
    indexes.push(a,a+turns,b,b,a+turns,b+turns);
  }
  fillGeo.setAttribute('position',coords);
  fillGeo.setIndex(indexes);
  const surface=new THREE.Mesh(fillGeo,well);
  surface.name='Silver inside creamer';
  surface.frustumCulled=false;
  group.add(surface);
  const origin=new V3(), pa=new V3(), pb=new V3();
  const cavity=body.slice(split);
  cavity.push(around(()=>new V3(0,floorY,0)));
  function fill(tilt,amount,time,slosh=0){
    const c=Math.cos(tilt),s=Math.sin(tilt);
    const level=Math.min(1.89,tip.x*s+tip.y*c+.028+.206*amount);
    origin.set(0,level/c,0);
    // inner runs from its top edge to its floor.
    for(let i=0;i<turns;i++){
      let k=cavity.length-2;
      while(k>0 && cavity[k][i].y*c+cavity[k][i].x*s<level)k--;
      pa.copy(cavity[k][i]);pb.copy(cavity[k+1][i]);
      const y1=pa.y*c+pa.x*s, y2=pb.y*c+pb.x*s;
      pa.lerp(pb,Math.max(0,Math.min(1,(level-y1)/(y2-y1||1e-6))));
      for(let j=0;j<=bands;j++){
        const a=j/bands;
        const edge=a*a*a*a*a;
        const x=pa.x*a,z=pa.z*a;
        const ripple=(.009+.008*amount)*(Math.sin(x*7-time*4.1)*Math.cos(8*z+time)+.4*Math.sin(13*z-time*2));
        let y=origin.y+(pa.y-origin.y)*a+(slosh*x*(1-edge)+ripple+.039*edge-.076*edge*edge)/c;
        coords.setXYZ(j*turns+i,x,y,z);
      }
    }
    coords.needsUpdate=true;
    fillGeo.computeVertexNormals();
  }
  return {group,tip,fill};
}
