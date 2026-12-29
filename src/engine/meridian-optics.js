import * as THREE from 'three';
import { RING_RADII } from './world-bounds.js';

// Each hoop carries a luminous prism. A stationary sight marks its zero point.
// A locked prism opens a radial light path back to the solar core.
export function mountOptics(orrery) {
  const prism = new THREE.OctahedronGeometry(0.36);
  const sight = new THREE.TorusGeometry(0.46, 0.044, 6, 32);
  const beam = new THREE.CylinderGeometry(0.032, 0.055, 1, 8);
  const brass = new THREE.MeshBasicMaterial({color: new THREE.Color(2.8, 1.22, 0.18)});
  const active = new THREE.MeshBasicMaterial({color: new THREE.Color(4.8, 0.22, 0.035)});
  const locked = new THREE.MeshBasicMaterial({color: new THREE.Color(0.09, 3.1, 2.4)});
  const optics = RING_RADII.map((radius, i) => {
    const marker = new THREE.Mesh(prism, active);
    marker.position.z = radius + 0.42;
    orrery.ringMeshes[i].add(marker);
    const gate = new THREE.Mesh(sight, brass);
    gate.position.z = marker.position.z;
    const ray = new THREE.Mesh(beam, locked);
    ray.rotation.x = Math.PI / 2;
    ray.scale.y = marker.position.z;
    ray.position.z = marker.position.z / 2;
    orrery.ringPivots[i].add(gate, ray);
    return { marker, gate, ray };
  });
  return function update(i, enabled, aligned) {
    const { marker, gate, ray } = optics[i];
    marker.visible = gate.visible = enabled;
    ray.visible = enabled && aligned;
    marker.material = aligned ? locked : active;
    gate.material = aligned ? locked : brass;
  };
}
