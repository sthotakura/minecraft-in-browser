import * as THREE from 'three';
import type { MeshData } from './ChunkMesher';

export function buildGeometry(d: MeshData): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(d.positions, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(d.uvs, 2));
  g.setAttribute('aSky', new THREE.BufferAttribute(d.sky, 1));
  g.setAttribute('aBlock', new THREE.BufferAttribute(d.block, 1));
  g.setAttribute('aShade', new THREE.BufferAttribute(d.shade, 1));
  g.setIndex(new THREE.BufferAttribute(d.indices, 1));
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}
