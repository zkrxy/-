import React, { useRef, useMemo, Suspense } from 'react';
import { useFrame } from '@react-three/fiber';
import { InstancedMesh, Object3D, Vector3, Color, MathUtils, Euler } from 'three';
import { Environment, Sparkles, ContactShadows, Float, Image } from '@react-three/drei';
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing';
import { AppMode, GestureState } from '../types';
import { CONFIG, COLORS } from '../constants';

const tempObject = new Object3D();

interface XmasSceneProps {
  mode: AppMode;
  rotationOffset: number;
  gestureState: GestureState;
  images: string[];
}

// Simple Error Boundary to catch texture loading errors
class GalleryErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean }> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: any) {
    return { hasError: true };
  }

  componentDidCatch(error: any, errorInfo: any) {
    console.warn("PhotoGallery failed to load:", error);
  }

  render() {
    if (this.state.hasError) {
      return null; // Render nothing if images fail
    }
    return this.props.children;
  }
}

const PhotoGallery: React.FC<{ gestureState: GestureState; images: string[]; mode: AppMode }> = ({ gestureState, images, mode }) => {
  const groupRef = useRef<Object3D>(null);
  
  // Create Ring/Circle positions for the photos
  const photos = useMemo(() => {
    // Dynamic radius: 
    // We want the images to be closer to the camera than the particles (which are pushed back to ~15).
    // Camera is at 25.
    // We set radius around 20-22 so they are very close to the front.
    // We clamp it so it doesn't go behind the camera.
    const baseRadius = 18;
    const maxRadius = 22; // Keep it in front of camera (Z=25)
    
    // Calculate required circumference for no overlap roughly
    // But prioritized Z-depth layering.
    const calculatedRadius = Math.max(baseRadius, images.length * 1.5);
    const radius = Math.min(calculatedRadius, maxRadius);

    return images.map((url, i) => {
      const angleStep = (Math.PI * 2) / images.length;
      const angle = i * angleStep;
      
      const x = Math.sin(angle) * radius;
      const z = Math.cos(angle) * radius;
      
      return { url, pos: [x, 0, z] as [number, number, number], angle, id: i };
    });
  }, [images]);

  useFrame((state, delta) => {
    if (!groupRef.current) return;

    if (mode === AppMode.GALLERY) {
       // Carousel Interaction
       // Map handX (0..1) to Rotation. 
       // Invert handX so left hand movement rotates left (intuitive dragging).
       let targetRotation = 0;
       
       if (gestureState.isHandDetected) {
          // Center (0.5) is 0 rotation.
          // Map full screen width to a full 360 spin (2 * PI)
          targetRotation = (0.5 - gestureState.handX) * (Math.PI * 2); 
       } else {
          // If no hand detected in gallery mode, gently drift
          targetRotation = groupRef.current.rotation.y + delta * 0.05; 
       }

       // Smooth lerp for fluid movement
       groupRef.current.rotation.y = MathUtils.lerp(groupRef.current.rotation.y, targetRotation, delta * 3);
    } else {
       // In Tree/Explode mode, drift slowly
       groupRef.current.rotation.y += delta * 0.05;
    }
  });

  return (
    <group ref={groupRef}>
      {photos.map((photo, index) => (
        <PhotoItem 
          key={`${photo.id}-${photo.url}`} 
          url={photo.url} 
          position={photo.pos} 
          angle={photo.angle}
          mode={mode}
        />
      ))}
    </group>
  );
};

const PhotoItem: React.FC<{ url: string; position: [number, number, number]; angle: number; mode: AppMode }> = ({ url, position, angle, mode }) => {
  const groupRef = useRef<Object3D>(null);
  
  useFrame((state) => {
    if (!groupRef.current) return;

    // Visibility Logic
    const isGallery = mode === AppMode.GALLERY;
    // Base scale significantly increased for visibility
    const baseScale = isGallery ? 8 : 0; 

    if (!isGallery) {
       groupRef.current.scale.setScalar(MathUtils.lerp(groupRef.current.scale.x, 0, 0.1));
       return;
    }

    // Carousel Scaling Logic
    const parentRotation = groupRef.current.parent?.rotation.y || 0;
    
    // Calculate current world angle of this item
    let currentAngle = (angle + parentRotation) % (Math.PI * 2);
    if (currentAngle > Math.PI) currentAngle -= Math.PI * 2;
    if (currentAngle < -Math.PI) currentAngle += Math.PI * 2;

    // Determine how close this item is to the "front" (camera view)
    const distFromFront = Math.abs(currentAngle); 
    const normalizedDist = 1 - Math.min(distFromFront, Math.PI) / Math.PI; 

    // Sharp peak curve for focus effect
    const focusFactor = Math.pow(normalizedDist, 6); 

    // Scale calculation: Base 8 + Focus 8 = Max Scale 16 (Very Large)
    const scale = baseScale + (focusFactor * 8); 

    // Apply scale smoothly
    const s = MathUtils.lerp(groupRef.current.scale.x, scale, 0.1);
    groupRef.current.scale.setScalar(s);
    
    // Always face camera
    groupRef.current.lookAt(state.camera.position);
  });

  return (
    <group position={position}>
       <group ref={groupRef} scale={[0,0,0]}>
          <Image 
             url={url} 
             transparent 
             scale={[1, 1]} 
             toneMapped={false} 
             renderOrder={10} // Ensure it renders on top of particles
          />
          {/* Decorative Border */}
          <mesh position={[0,0,-0.05]}>
             <planeGeometry args={[1.1, 1.1]} />
             <meshBasicMaterial color={COLORS.pinkLight} transparent opacity={0.8} />
          </mesh>
       </group>
    </group>
  );
};

export const XmasScene: React.FC<XmasSceneProps> = ({ mode, rotationOffset, gestureState, images }) => {
  // --- Refs ---
  const meshRef = useRef<InstancedMesh>(null);
  const ribbonRef = useRef<InstancedMesh>(null);
  const decorRef = useRef<InstancedMesh>(null);
  const groupRef = useRef<Object3D>(null);

  // --- Data Generation ---
  const particles = useMemo(() => {
    const data: {
      posTree: Vector3;
      posExplode: Vector3;
      scale: number;
      rotation: Euler;
      color: Color;
      type: 'LEAF' | 'RIBBON' | 'DECOR';
    }[] = [];

    // 1. Leaves (Octahedrons)
    for (let i = 0; i < 5000; i++) {
      const t = i / 5000;
      const angle = t * Math.PI * 40; 
      const radius = (1 - t) * CONFIG.treeRadius + (Math.random() - 0.5) * 1.5;
      const y = (t - 0.5) * CONFIG.treeHeight;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;

      const posTree = new Vector3(x, y, z);
      
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos((Math.random() * 2) - 1);
      
      // REDUCED RADIUS for Explosion to ensure particles are visually "behind" the large gallery images
      // Camera Z is 25. Gallery is at ~20. Particles should be < 18 roughly.
      const r = 5 + Math.random() * 12; // Radius 5 to 17

      const exX = r * Math.sin(phi) * Math.cos(theta);
      const exY = r * Math.sin(phi) * Math.sin(theta);
      const exZ = r * Math.cos(phi);
      const posExplode = new Vector3(exX, exY, exZ);

      data.push({
        posTree,
        posExplode,
        scale: Math.random() * 0.2 + 0.1,
        rotation: new Euler(Math.random() * Math.PI, Math.random() * Math.PI, 0),
        color: new Color(Math.random() > 0.5 ? COLORS.pinkLight : COLORS.pinkHot),
        type: 'LEAF'
      });
    }

    // 2. Ribbon (Tetrahedrons)
    for (let i = 0; i < 1500; i++) {
      const t = i / 1500;
      const angle = t * Math.PI * 8; 
      const radius = ((1 - t) * CONFIG.treeRadius) + 0.8;
      const y = (t - 0.5) * CONFIG.treeHeight;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      
      const posTree = new Vector3(x, y, z);
      const posExplode = new Vector3((Math.random()-0.5)*25, (Math.random()-0.5)*25, (Math.random()-0.5)*25);

      data.push({
        posTree,
        posExplode,
        scale: 0.15,
        rotation: new Euler(Math.random(), Math.random(), Math.random()),
        color: new Color(COLORS.white),
        type: 'RIBBON'
      });
    }

    // 3. Decor (Cubes/Icosahedrons)
    for (let i = 0; i < 500; i++) {
       const t = Math.random();
       const angle = Math.random() * Math.PI * 2;
       const radius = (1 - t) * CONFIG.treeRadius;
       const y = (t - 0.5) * CONFIG.treeHeight;
       const x = Math.cos(angle) * radius;
       const z = Math.sin(angle) * radius;
       
       const posTree = new Vector3(x, y, z);
       const posExplode = new Vector3((Math.random()-0.5)*30, (Math.random()-0.5)*30, (Math.random()-0.5)*30);

       data.push({
         posTree,
         posExplode,
         scale: Math.random() * 0.3 + 0.2,
         rotation: new Euler(0, 0, 0),
         color: new Color(Math.random() > 0.7 ? COLORS.purple : COLORS.white),
         type: 'DECOR'
       });
    }

    return data;
  }, []);

  // --- Animation Loop ---
  const currentPositions = useRef(particles.map(p => p.posTree.clone()));
  
  useFrame((state, delta) => {
    const isTree = mode === AppMode.TREE;
    const isGallery = mode === AppMode.GALLERY;
    
    const lerpFactor = MathUtils.clamp(delta * 2, 0, 1);

    if (groupRef.current) {
        if (!isGallery) {
            // Normal rotation
            groupRef.current.rotation.y += delta * 0.1;
            groupRef.current.rotation.y = MathUtils.lerp(
                groupRef.current.rotation.y, 
                groupRef.current.rotation.y + rotationOffset * 0.1, 
                0.1
            );
        }
        // In Gallery mode, groupRef rotation is paused to keep background static relative to photos
    }

    let leafIdx = 0;
    let ribbonIdx = 0;
    let decorIdx = 0;

    particles.forEach((p, i) => {
      // In GALLERY mode, use Explode positions (Scattered background)
      const target = isTree ? p.posTree : p.posExplode;
      currentPositions.current[i].lerp(target, lerpFactor);
      const pos = currentPositions.current[i];

      const time = state.clock.elapsedTime;
      // Disable noise in GALLERY mode for "Still" effect
      const noise = isGallery ? 0 : Math.sin(time * 2 + pos.x) * 0.05;
      
      tempObject.position.set(pos.x, pos.y + noise, pos.z);
      tempObject.rotation.copy(p.rotation);
      
      if (!isGallery) {
         tempObject.rotation.x += delta;
         tempObject.rotation.z += delta * 0.5;
      }

      tempObject.scale.setScalar(p.scale);
      tempObject.updateMatrix();

      if (p.type === 'LEAF' && meshRef.current) {
        meshRef.current.setMatrixAt(leafIdx, tempObject.matrix);
        meshRef.current.setColorAt(leafIdx, p.color);
        leafIdx++;
      } else if (p.type === 'RIBBON' && ribbonRef.current) {
        ribbonRef.current.setMatrixAt(ribbonIdx, tempObject.matrix);
        ribbonRef.current.setColorAt(ribbonIdx, p.color);
        ribbonIdx++;
      } else if (p.type === 'DECOR' && decorRef.current) {
        decorRef.current.setMatrixAt(decorIdx, tempObject.matrix);
        decorRef.current.setColorAt(decorIdx, p.color);
        decorIdx++;
      }
    });

    if (meshRef.current) {
        meshRef.current.instanceMatrix.needsUpdate = true;
        if(meshRef.current.instanceColor) meshRef.current.instanceColor.needsUpdate = true;
    }
    if (ribbonRef.current) {
        ribbonRef.current.instanceMatrix.needsUpdate = true;
        if(ribbonRef.current.instanceColor) ribbonRef.current.instanceColor.needsUpdate = true;
    }
    if (decorRef.current) {
        decorRef.current.instanceMatrix.needsUpdate = true;
        if(decorRef.current.instanceColor) decorRef.current.instanceColor.needsUpdate = true;
    }
  });

  return (
    <group ref={groupRef}>
      {/* Lights */}
      <spotLight position={[10, 20, 10]} intensity={1.5} color={COLORS.pinkHot} penumbra={0.5} castShadow />
      <pointLight position={[-10, -10, -10]} intensity={2} color={COLORS.purple} />
      <ambientLight intensity={0.2} />
      <Environment preset="city" />

      {/* Instanced Meshes */}
      <instancedMesh ref={meshRef} args={[undefined, undefined, 5000]} frustumCulled={false}>
        <octahedronGeometry args={[1, 0]} />
        <meshStandardMaterial 
          color={COLORS.pinkLight} 
          roughness={0.4} 
          metalness={0.8} 
          emissive={COLORS.pinkHot}
          emissiveIntensity={0.5}
        />
      </instancedMesh>

      <instancedMesh ref={ribbonRef} args={[undefined, undefined, 1500]} frustumCulled={false}>
        <tetrahedronGeometry args={[1, 0]} />
        <meshStandardMaterial 
            color={COLORS.white}
            emissive={COLORS.white}
            emissiveIntensity={1}
            toneMapped={false} 
        />
      </instancedMesh>

      <instancedMesh ref={decorRef} args={[undefined, undefined, 500]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshPhysicalMaterial 
            color={COLORS.white} 
            transmission={0.6}
            thickness={2}
            roughness={0} 
            ior={1.5}
            reflectivity={1}
            iridescence={1}
        />
      </instancedMesh>

      {/* Top Star (Hidden in Explode/Gallery to reduce clutter, or visible if desired. Current: Tree only) */}
      <Float speed={2} rotationIntensity={0.5} floatIntensity={0.5}>
        <mesh position={[0, CONFIG.treeHeight / 2 + 1, 0]} visible={mode === AppMode.TREE}>
           <cylinderGeometry args={[0, 2, 0.5, 5, 1]} />
           <meshBasicMaterial color={COLORS.gold} toneMapped={false} />
           <Sparkles count={50} scale={4} size={4} speed={0.4} opacity={1} color={COLORS.gold} />
        </mesh>
      </Float>

      {/* --- PHOTO GALLERY (Gesture Activated) --- */}
      <GalleryErrorBoundary>
        <Suspense fallback={null}>
           <PhotoGallery gestureState={gestureState} images={images} mode={mode} />
        </Suspense>
      </GalleryErrorBoundary>

      {/* Shadows */}
      <ContactShadows position={[0, -CONFIG.treeHeight/2 - 2, 0]} opacity={0.5} scale={40} blur={2} far={10} resolution={256} color="#000000" />

      {/* Post Processing */}
      <EffectComposer disableNormalPass>
        <Bloom luminanceThreshold={0.5} mipmapBlur intensity={1.5} radius={0.4} />
        <Vignette eskil={false} offset={0.1} darkness={0.8} />
      </EffectComposer>
    </group>
  );
};