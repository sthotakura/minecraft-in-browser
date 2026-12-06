import * as THREE from 'three';
import type { Chunk } from '../world/Chunk';
import type { ChunkSink } from '../world/World';
import type { ChunkMeshData } from './ChunkMesher';
import { buildGeometry } from './chunkGeometry';
import { createChunkMaterial } from './chunkMaterial';

/** Owns chunk meshes in the scene, with one shared opaque and one shared translucent material. */
export class ChunkRenderer implements ChunkSink {
  readonly matOpaque: THREE.ShaderMaterial;
  readonly matTranslucent: THREE.ShaderMaterial;
  readonly group = new THREE.Group();

  constructor(scene: THREE.Scene, atlas: THREE.Texture) {
    this.matOpaque = createChunkMaterial(atlas, false);
    this.matTranslucent = createChunkMaterial(atlas, true);
    scene.add(this.group);
  }

  upload(chunk: Chunk, data: ChunkMeshData): void {
    chunk.meshOpaque = this.replace(chunk, chunk.meshOpaque as THREE.Mesh | null, data.opaque.vertexCount ? data.opaque : null, this.matOpaque, 0);
    chunk.meshTranslucent = this.replace(chunk, chunk.meshTranslucent as THREE.Mesh | null, data.translucent.vertexCount ? data.translucent : null, this.matTranslucent, 1);
  }

  private replace(chunk: Chunk, old: THREE.Mesh | null, d: ChunkMeshData['opaque'] | null, mat: THREE.Material, order: number): THREE.Mesh | null {
    if (old) {
      old.geometry.dispose();
      if (!d) { this.group.remove(old); return null; }
      old.geometry = buildGeometry(d);
      return old;
    }
    if (!d) return null;
    const m = new THREE.Mesh(buildGeometry(d), mat);
    m.position.set(chunk.cx * 16, 0, chunk.cz * 16);
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    m.renderOrder = order;
    this.group.add(m);
    return m;
  }

  remove(chunk: Chunk): void {
    for (const m of [chunk.meshOpaque, chunk.meshTranslucent] as (THREE.Mesh | null)[]) {
      if (m) { m.geometry.dispose(); this.group.remove(m); }
    }
    chunk.meshOpaque = null; chunk.meshTranslucent = null;
  }

  setUniforms(daylight: number, fog: THREE.Color, near: number, far: number): void {
    for (const m of [this.matOpaque, this.matTranslucent]) {
      m.uniforms.uDaylight.value = daylight;
      (m.uniforms.uFogColor.value as THREE.Vector3).set(fog.r, fog.g, fog.b);
      m.uniforms.uFogNear.value = near;
      m.uniforms.uFogFar.value = far;
    }
  }

  dispose(): void {
    this.group.parent?.remove(this.group);
    this.matOpaque.dispose();
    this.matTranslucent.dispose();
  }
}
