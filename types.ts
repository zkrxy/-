import { Vector3 } from 'three';

export enum AppMode {
  TREE = 'TREE',
  EXPLODE = 'EXPLODE',
  GALLERY = 'GALLERY',
}

export interface ParticleData {
  positionTree: Vector3;
  positionExplode: Vector3;
  scale: number;
  rotationSpeed: Vector3;
  color: string;
  type: 'LEAF' | 'DECOR' | 'RIBBON';
}

export interface GestureState {
  isHandDetected: boolean;
  gesture: 'Two_Fingers' | 'Three_Fingers' | 'Open_Palm' | 'None';
  handX: number; // Normalized 0-1
  handY: number; // Normalized 0-1
}