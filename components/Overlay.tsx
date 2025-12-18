import React, { useRef } from 'react';
import { Volume2, VolumeX, Camera, ImagePlus, Upload } from 'lucide-react';
import { AppMode, GestureState } from '../types';

interface OverlayProps {
  started: boolean;
  onStart: () => void;
  onToggleGesture: () => void;
  muted: boolean;
  onToggleMute: () => void;
  gestureMode: boolean;
  gestureState: GestureState;
  onImageUpload: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onInitialImageUpload: (event: React.ChangeEvent<HTMLInputElement>) => void;
}

export const Overlay: React.FC<OverlayProps> = ({
  started,
  onStart,
  onToggleGesture,
  muted,
  onToggleMute,
  gestureMode,
  gestureState,
  onImageUpload,
  onInitialImageUpload
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Separate ref for the initial screen upload to avoid conflicts
  const initialFileInputRef = useRef<HTMLInputElement>(null);

  return (
    <>
      {/* --- Start Screen --- */}
      {!started && (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-black/80 backdrop-blur-sm transition-opacity duration-1000">
          <div className="text-center space-y-8 p-10 border border-white/10 rounded-2xl bg-white/5 shadow-[0_0_100px_rgba(255,105,180,0.2)]">
            <h1 className="font-playfair text-6xl md:text-8xl text-transparent bg-clip-text bg-gradient-to-b from-white to-pink-300 drop-shadow-[0_0_15px_rgba(255,183,197,0.8)] tracking-widest">
              DREAMY XMAS
            </h1>
            <p className="text-pink-200/60 font-mono tracking-widest text-sm uppercase">
              Interactive WebGL Experience
            </p>
            
            <div className="flex flex-col md:flex-row gap-6 justify-center items-center mt-12">
              <button
                onClick={onStart}
                className="group relative px-8 py-3 bg-white text-black font-bold tracking-wider hover:scale-105 transition-all duration-300"
              >
                <span className="relative z-10">ENTER DREAM</span>
                <div className="absolute inset-0 bg-pink-500 blur-lg opacity-0 group-hover:opacity-50 transition-opacity" />
              </button>

              <button
                onClick={() => { onStart(); onToggleGesture(); }}
                className="group px-8 py-3 border border-pink-500/50 text-pink-300 hover:bg-pink-500/10 transition-all flex items-center gap-2"
              >
                <Camera size={18} />
                <span>GESTURE MODE</span>
              </button>
            </div>

            {/* Initial Custom Upload */}
            <div className="pt-4 border-t border-white/10 mt-8">
               <input 
                  type="file" 
                  ref={initialFileInputRef} 
                  onChange={onInitialImageUpload} 
                  accept="image/*" 
                  multiple 
                  className="hidden" 
                />
               <button 
                  onClick={() => initialFileInputRef.current?.click()}
                  className="text-xs font-mono text-pink-300/70 hover:text-pink-200 flex items-center justify-center gap-2 mx-auto transition-colors tracking-widest uppercase hover:underline"
               >
                 <Upload size={12} />
                 Customize with your photos
               </button>
            </div>
            
            <div className="text-xs text-white/30 mt-4 max-w-md mx-auto leading-relaxed">
              <p>Interaction: Click to toggle Tree/Explode.</p>
              <p>Gesture: "Peace" (2 fingers) to Build Tree. "Open Hand" (5 fingers) to Explode.</p>
            </div>
          </div>
        </div>
      )}

      {/* --- HUD --- */}
      {started && (
        <div className="absolute inset-0 pointer-events-none z-40">
          {/* Top Bar */}
          <div className="absolute top-0 left-0 w-full p-6 flex justify-between items-start">
             <div className="pointer-events-auto cursor-pointer opacity-80 hover:opacity-100 transition-opacity">
                <h2 className="font-playfair text-white text-xl tracking-widest">DREAMY XMAS</h2>
             </div>

             <div className="flex gap-3">
                {/* Upload Button */}
                <input 
                  type="file" 
                  ref={fileInputRef} 
                  onChange={onImageUpload} 
                  accept="image/*" 
                  multiple 
                  className="hidden" 
                />
                <button 
                  onClick={() => fileInputRef.current?.click()}
                  className="pointer-events-auto p-3 bg-white/5 border border-white/10 rounded-full text-white/80 hover:bg-white/10 hover:text-pink-300 transition-all group relative"
                  title="Upload Photos"
                >
                  <ImagePlus size={20} />
                  <span className="absolute right-0 top-full mt-2 w-max px-2 py-1 bg-black/80 text-[10px] text-white rounded opacity-0 group-hover:opacity-100 transition-opacity">
                    Add Photos
                  </span>
                </button>

                {/* Mute Button */}
                <button 
                    onClick={onToggleMute}
                    className="pointer-events-auto p-3 bg-white/5 border border-white/10 rounded-full text-white/80 hover:bg-white/10 hover:text-pink-300 transition-all"
                >
                    {muted ? <VolumeX size={20} /> : <Volume2 size={20} />}
                </button>
             </div>
          </div>

          {/* Bottom Controls */}
          <div className="absolute bottom-8 left-1/2 -translate-x-1/2 pointer-events-auto">
             {!gestureMode && (
                <button 
                    onClick={onToggleGesture}
                    className="flex items-center gap-2 px-6 py-2 rounded-full bg-black/40 border border-pink-500/30 text-pink-200 text-sm hover:bg-pink-900/20 transition-colors backdrop-blur-md"
                >
                    <Camera size={16} /> Enable Gesture Control
                </button>
             )}
          </div>
          
          {/* Gesture Feedback Cursor */}
          {gestureMode && gestureState.isHandDetected && (
            <div 
              className="absolute w-8 h-8 pointer-events-none transition-all duration-75 ease-out z-50"
              style={{
                left: `${gestureState.handX * 100}%`,
                top: `${gestureState.handY * 100}%`,
                transform: 'translate(-50%, -50%)'
              }}
            >
               <div className={`
                 w-full h-full rounded-full border-2 
                 ${gestureState.gesture === 'Two_Fingers' ? 'border-pink-500 bg-pink-500/30 scale-75' : 
                   gestureState.gesture === 'Three_Fingers' ? 'border-purple-400 bg-purple-500/30 scale-90' :
                   'border-white bg-white/10 scale-100'}
                 transition-all duration-300 shadow-[0_0_20px_rgba(255,105,180,0.6)]
                 flex items-center justify-center
               `}>
                 <div className="w-1 h-1 bg-white rounded-full" />
               </div>
               <div className="absolute top-full left-1/2 -translate-x-1/2 mt-2 whitespace-nowrap text-[10px] text-pink-200 font-mono bg-black/60 px-2 py-1 rounded">
                  {gestureState.gesture === 'Two_Fingers' ? 'TREE' : gestureState.gesture === 'Three_Fingers' ? 'PHOTOS' : 'EXPLODE'}
               </div>
            </div>
          )}
        </div>
      )}
    </>
  );
};