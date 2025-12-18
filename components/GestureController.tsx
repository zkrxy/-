import React, { useEffect, useRef, useState } from 'react';
import { createHandLandmarker, detectHands } from '../services/gestureService';
import { GestureState } from '../types';

interface GestureControllerProps {
  enabled: boolean;
  onGestureUpdate: (state: GestureState) => void;
  onClose: () => void;
}

export const GestureController: React.FC<GestureControllerProps> = ({ enabled, onGestureUpdate, onClose }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [loading, setLoading] = useState(true);
  const requestRef = useRef<number>(0);
  
  // Fix Stale Closure: Keep a ref to the latest callback function
  const onGestureUpdateRef = useRef(onGestureUpdate);

  useEffect(() => {
    onGestureUpdateRef.current = onGestureUpdate;
  }, [onGestureUpdate]);

  useEffect(() => {
    if (!enabled) return;

    let isActive = true;

    const startCamera = async () => {
      setLoading(true);
      try {
        await createHandLandmarker();
        const stream = await navigator.mediaDevices.getUserMedia({ 
          video: { width: 320, height: 240, frameRate: 30 } 
        });
        
        if (videoRef.current && isActive) {
          videoRef.current.srcObject = stream;
          videoRef.current.addEventListener('loadeddata', predictWebcam);
        }
        setLoading(false);
      } catch (err) {
        console.error("Camera error:", err);
        setLoading(false);
      }
    };

    startCamera();

    return () => {
      isActive = false;
      if (videoRef.current && videoRef.current.srcObject) {
        const tracks = (videoRef.current.srcObject as MediaStream).getTracks();
        tracks.forEach(t => t.stop());
      }
      cancelAnimationFrame(requestRef.current);
    };
  }, [enabled]);

  const predictWebcam = () => {
    if (!videoRef.current || !canvasRef.current) return;
    
    const startTimeMs = performance.now();
    const results = detectHands(videoRef.current, startTimeMs);
    const ctx = canvasRef.current.getContext('2d');
    
    const canvasWidth = canvasRef.current.width;
    const canvasHeight = canvasRef.current.height;

    ctx?.clearRect(0, 0, canvasWidth, canvasHeight);
    
    if (results && results.landmarks.length > 0 && results.worldLandmarks.length > 0) {
      const landmarks = results.landmarks[0]; // 2D normalized (for UI Drawing)
      const worldLandmarks = results.worldLandmarks[0]; // 3D meters (for Logic)
      const wrist = landmarks[0];

      // --- Logic: Count Extended Fingers ---
      
      const dist3D = (i: number, j: number) => {
        const p1 = worldLandmarks[i];
        const p2 = worldLandmarks[j];
        return Math.hypot(p1.x - p2.x, p1.y - p2.y, p1.z - p2.z);
      };

      // A finger is "Extended" if Tip is further from Wrist than PIP is.
      const isExtended = (tipIdx: number, pipIdx: number) => {
        return dist3D(tipIdx, 0) > dist3D(pipIdx, 0);
      };

      // Check 4 fingers (Index, Middle, Ring, Pinky)
      // Thumb (4) logic: Check if tip is far from the base of the pinky (approx palm width)
      const thumbExtended = dist3D(4, 17) > dist3D(4, 2); 

      const fingerStates = [
        thumbExtended,    // Thumb
        isExtended(8, 6),   // Index
        isExtended(12, 10), // Middle
        isExtended(16, 14), // Ring
        isExtended(20, 18)  // Pinky
      ];
      
      const extendedCount = fingerStates.filter(Boolean).length;

      // --- Decision Tree ---
      // 0-2 = TREE (Peace/Fist)
      // 3   = GALLERY (Special Mode)
      // 4-5 = EXPLODE (Open Palm)
      let gesture: 'Two_Fingers' | 'Three_Fingers' | 'Open_Palm' | 'None' = 'None';
      
      if (extendedCount >= 4) {
        gesture = 'Open_Palm';
      } else if (extendedCount === 3) {
        gesture = 'Three_Fingers';
      } else if (extendedCount <= 2) {
        gesture = 'Two_Fingers';
      }

      // --- Visualization ---
      if (ctx) {
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 2;

        const connections = [
          [0, 1, 2, 3, 4],         // Thumb
          [0, 5, 6, 7, 8],         // Index
          [0, 9, 10, 11, 12],      // Middle
          [0, 13, 14, 15, 16],     // Ring
          [0, 17, 18, 19, 20],     // Pinky
          [5, 9, 13, 17]           // Knuckles
        ];

        // Draw Skeleton
        connections.forEach((chain, chainIdx) => {
          let isFingerExtended = false;
          if (chainIdx < 5) isFingerExtended = fingerStates[chainIdx];
          
          ctx.strokeStyle = isFingerExtended ? '#4ade80' : '#f43f5e'; // Green vs Red
          if (chainIdx === 5) ctx.strokeStyle = '#ffffff'; // Knuckles white

          ctx.beginPath();
          chain.forEach((idx, i) => {
            const x = (1 - landmarks[idx].x) * canvasWidth;
            const y = landmarks[idx].y * canvasHeight;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          });
          ctx.stroke();
        });

        // Draw Joints
        landmarks.forEach((p, i) => {
           const x = (1 - p.x) * canvasWidth;
           const y = p.y * canvasHeight;
           ctx.beginPath();
           ctx.arc(x, y, 2, 0, 2 * Math.PI);
           ctx.fillStyle = '#FFFFFF';
           ctx.fill();
        });
        
        // Draw Debug Text
        ctx.font = 'bold 16px monospace';
        ctx.fillStyle = 'white';
        ctx.shadowColor = 'black';
        ctx.shadowBlur = 4;
        ctx.fillText(`Fingers: ${extendedCount}`, 10, 25);
        
        let modeText = '...';
        let color = '#aaaaaa';
        if (gesture === 'Two_Fingers') { modeText = 'TREE'; color = '#FF69B4'; }
        else if (gesture === 'Three_Fingers') { modeText = 'GALLERY (Move Hand)'; color = '#E0B0FF'; }
        else if (gesture === 'Open_Palm') { modeText = 'EXPLODE'; color = '#4ade80'; }
        
        ctx.fillStyle = color;
        ctx.fillText(modeText, 10, 45);
      }

      // Call the latest callback from the Ref
      onGestureUpdateRef.current({
        isHandDetected: true,
        gesture: gesture,
        handX: 1 - wrist.x,
        handY: wrist.y
      });

    } else {
      onGestureUpdateRef.current({
        isHandDetected: false,
        gesture: 'None',
        handX: 0.5,
        handY: 0.5
      });
    }

    requestRef.current = requestAnimationFrame(predictWebcam);
  };

  if (!enabled) return null;

  return (
    <div className="fixed bottom-4 right-4 w-52 h-40 bg-black/60 backdrop-blur-md rounded-xl border border-pink-500/30 overflow-hidden shadow-2xl z-50 animate-fade-in transition-all group">
       {loading && (
         <div className="absolute inset-0 flex items-center justify-center text-pink-300 text-xs font-mono bg-black/80 z-20">
           <div className="animate-spin mr-2">⟳</div> Starting Vision...
         </div>
       )}
       
       <video 
         ref={videoRef} 
         autoPlay 
         playsInline 
         muted
         className="absolute inset-0 w-full h-full object-cover transform -scale-x-100 opacity-40 mix-blend-screen"
       />
       
       <canvas 
         ref={canvasRef}
         width={320}
         height={240}
         className="absolute inset-0 w-full h-full object-cover transform -scale-x-100"
       />

       <button 
         onClick={onClose}
         className="absolute top-1 right-1 p-1.5 bg-black/40 rounded-full hover:bg-white/20 text-white z-20 transition-colors"
       >
         <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6L6 18M6 6l12 12"/></svg>
       </button>
       
       <div className="absolute bottom-0 w-full p-2 bg-gradient-to-t from-black/80 to-transparent flex flex-col gap-1 z-10">
         <div className="text-[10px] text-pink-200 font-mono flex items-center gap-1.5">
           <div className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse shadow-[0_0_5px_#4ade80]"></div>
           AI ACTIVE
         </div>
         <div className="text-[9px] text-white/70 leading-tight font-mono">
           2 Fingers = Tree<br/>
           3 Fingers = Photos<br/>
           5 Fingers = Explode
         </div>
       </div>
    </div>
  );
};