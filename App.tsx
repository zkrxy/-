import React, { useState, useEffect, useRef, Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { Loader } from '@react-three/drei';
import { XmasScene } from './components/XmasScene';
import { Overlay } from './components/Overlay';
import { GestureController } from './components/GestureController';
import { AppMode, GestureState } from './types';
import { CONFIG, GALLERY_IMAGES } from './constants';
import { MathUtils } from 'three';

const App: React.FC = () => {
  const [started, setStarted] = useState(false);
  const [mode, setMode] = useState<AppMode>(AppMode.TREE);
  const [gestureMode, setGestureMode] = useState(false);
  const [muted, setMuted] = useState(false);
  const [galleryImages, setGalleryImages] = useState<string[]>(GALLERY_IMAGES);
  
  // Audio Ref
  const audioRef = useRef<HTMLAudioElement>(new Audio(CONFIG.musicUrl));

  // State specifically for the 3D scene driven by gestures
  const [rotationOffset, setRotationOffset] = useState(0);
  
  // Track gesture state for UI cursor
  const [gestureState, setGestureState] = useState<GestureState>({
    isHandDetected: false,
    gesture: 'None',
    handX: 0.5,
    handY: 0.5
  });

  // Previous hand X position for calculating delta rotation
  const prevHandX = useRef(0.5);

  useEffect(() => {
    audioRef.current.loop = true;
    audioRef.current.volume = 0.5;
    return () => {
      audioRef.current.pause();
    };
  }, []);

  useEffect(() => {
    if (started && !muted) {
      audioRef.current.play().catch(e => console.log("Autoplay blocked", e));
    } else {
      audioRef.current.pause();
    }
  }, [started, muted]);

  const toggleMode = () => {
    setMode(prev => prev === AppMode.TREE ? AppMode.EXPLODE : AppMode.TREE);
  };

  const handleCanvasClick = () => {
    if (!gestureMode) {
       toggleMode();
    }
  };

  const handleGestureUpdate = (state: GestureState) => {
    setGestureState(state);

    if (state.isHandDetected) {
      // 1. Mode Switching Logic
      if (state.gesture === 'Two_Fingers') {
        setMode(AppMode.TREE);
      } 
      else if (state.gesture === 'Three_Fingers') {
        setMode(AppMode.GALLERY);
      }
      else if (state.gesture === 'Open_Palm') {
        setMode(AppMode.EXPLODE);
      }

      // 2. Rotation Logic (Only when Open Hand for "dragging" effect in Explode mode)
      if (state.gesture === 'Open_Palm') {
         const delta = state.handX - prevHandX.current;
         // Multiply by sensitivity
         setRotationOffset(prev => prev + delta * 15);
      }
      
      prevHandX.current = state.handX;
    }
  };

  // Used for the "Add Photos" button in the HUD (Appends)
  const handleImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files && files.length > 0) {
      const newImages = Array.from(files).map(file => URL.createObjectURL(file));
      setGalleryImages(prev => [...prev, ...newImages]);
    }
  };

  // Used for the Start Screen (Replaces defaults)
  const handleInitialImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files && files.length > 0) {
      const newImages = Array.from(files).map(file => URL.createObjectURL(file));
      setGalleryImages(newImages); // Replace logic
    }
  };

  return (
    <div className="w-full h-screen bg-[#050103] relative overflow-hidden font-sans selection:bg-pink-500 selection:text-white">
      
      <GestureController 
        enabled={gestureMode} 
        onGestureUpdate={handleGestureUpdate}
        onClose={() => setGestureMode(false)}
      />

      <Overlay 
        started={started}
        onStart={() => setStarted(true)}
        onToggleGesture={() => setGestureMode(prev => !prev)}
        muted={muted}
        onToggleMute={() => setMuted(prev => !prev)}
        gestureMode={gestureMode}
        gestureState={gestureState}
        onImageUpload={handleImageUpload}
        onInitialImageUpload={handleInitialImageUpload}
      />

      <div className={`w-full h-full transition-opacity duration-1000 ${started ? 'opacity-100' : 'opacity-0'}`}>
        <Canvas
          camera={{ position: [0, 0, CONFIG.cameraZ], fov: 45 }}
          gl={{ antialias: false, alpha: false }}
          dpr={[1, 2]}
          onClick={handleCanvasClick}
        >
          <color attach="background" args={['#050103']} />
          <fog attach="fog" args={['#050103', 10, 60]} />
          
          <Suspense fallback={null}>
            <XmasScene 
              mode={mode} 
              rotationOffset={rotationOffset}
              gestureState={gestureState}
              images={galleryImages}
            />
          </Suspense>
        </Canvas>
        <Loader />
      </div>
    </div>
  );
};

export default App;