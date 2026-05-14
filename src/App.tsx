import React, { useState, useEffect, useCallback, useRef } from 'react';
import { 
  BarChart3, 
  AlertCircle,
  ShieldCheck,
  Activity,
  User
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { PostureStatus, PomodoroState, Mission } from './types';
import { MISSIONS, POMODORO, POSTURE_THRESHOLDS } from './constants';
import { cn } from './lib/utils';
import { analyzePosture, usePoseDetection } from './hooks/usePoseDetection';

// Components
import PostureMonitor from './components/PostureMonitor';
import StatsOverview from './components/StatsOverview';
import PomodoroControl from './components/PomodoroControl';
import MissionOverlay from './components/MissionOverlay';

export default function App() {
  const [baseline, setBaseline] = useState<number | undefined>();
  const [status, setStatus] = useState<PostureStatus>('off');
  const [posData, setPosData] = useState<any>(null);
  const [pomodoroState, setPomodoroState] = useState<PomodoroState>('idle');
  const [warnings, setWarnings] = useState(0);
  const [activeMission, setActiveMission] = useState<Mission | null>(null);
  const [isMissionVerified, setIsMissionVerified] = useState(false);
  const [currentTime, setCurrentTime] = useState(new Date());

  const [hasStarted, setHasStarted] = useState(false);
  const hasStartedRef = useRef(false);
  
  useEffect(() => {
    hasStartedRef.current = hasStarted;
  }, [hasStarted]);

  // Update clock
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const statusRef = useRef<PostureStatus>(status);
  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  const handlePostureChange = useCallback((results: any) => {
    if (!hasStartedRef.current) return;
    const data = analyzePosture(results, baseline);
    setPosData(data);
    
    if (data) {
      const newStatus = data.score < 70 ? 'bad' : data.score < 90 ? 'warning' : 'good';
      if (newStatus !== statusRef.current) setStatus(newStatus);

      // Verify Active Mission
      if (activeMission && !isMissionVerified && data.gestures) {
        const target = activeMission.targetGesture;
        if (target && data.gestures[target]) {
          setIsMissionVerified(true);
        }
      }
    }
  }, [activeMission, isMissionVerified, baseline]);

  const { 
    videoRef, 
    canvasRef, 
    isReady, 
    hasFrames, 
    isCalibrating, 
    calibrationCountdown, 
    baselineHeight,
    startCalibration 
  } = usePoseDetection(handlePostureChange);

  // Sync baseline from hook to App state
  useEffect(() => {
    if (baselineHeight) {
      setBaseline(baselineHeight);
    }
  }, [baselineHeight]);

  // Warning Accumulation Logic: 3 seconds of continuous bad posture
  const badPostureTimerRef = useRef<NodeJS.Timeout | null>(null);
  
  useEffect(() => {
    if (status === 'bad' && pomodoroState === 'work' && !activeMission) {
      if (!badPostureTimerRef.current) {
        console.log(`Started ${POSTURE_THRESHOLDS.BAD_POSTURE_DURATION_MS}ms bad posture timer`);
        badPostureTimerRef.current = setTimeout(() => {
          triggerMission();
          badPostureTimerRef.current = null;
        }, POSTURE_THRESHOLDS.BAD_POSTURE_DURATION_MS);
      }
    } else {
      if (badPostureTimerRef.current) {
        console.log("Posture fixed or status changed, clearing timer");
        clearTimeout(badPostureTimerRef.current);
        badPostureTimerRef.current = null;
      }
    }
    return () => {
      if (badPostureTimerRef.current) clearTimeout(badPostureTimerRef.current);
    };
  }, [status, pomodoroState, activeMission]);

  const triggerMission = () => {
    const randomMission = MISSIONS[Math.floor(Math.random() * MISSIONS.length)];
    setActiveMission({ ...randomMission, completed: false });
    setIsMissionVerified(false);
    setPomodoroState('mission');
    setWarnings(prev => prev + 1);
  };

  const completeMission = () => {
    setActiveMission(null);
    setIsMissionVerified(false);
    setPomodoroState('work');
    setWarnings(0);
  };

  return (
    <div className="flex h-screen w-full bg-slate-50 font-sans text-slate-900 overflow-hidden flex-col">
      {/* Header */}
      <header className="h-16 px-8 bg-white border-b border-slate-200 flex items-center justify-between shrink-0 z-20">
        <div className="flex items-center space-x-3">
          <div className="w-9 h-9 bg-indigo-600 rounded-xl flex items-center justify-center text-white shadow-lg shadow-indigo-100">
            <Activity className="h-5 w-5" />
          </div>
          <span className="text-xl font-black tracking-tight text-slate-800">PosturePulse <span className="text-indigo-500 font-bold">EDU</span></span>
        </div>
        
        <nav className="hidden lg:flex items-center space-x-10 text-[13px] font-bold text-slate-400 uppercase tracking-widest">
          <button className="text-indigo-600 border-b-2 border-indigo-600 h-16 flex items-center transition-all">Dashboard</button>
          <button className="hover:text-slate-600 transition-colors h-16 flex items-center">Analytics</button>
          <button className="hover:text-slate-600 transition-colors h-16 flex items-center">Routines</button>
          <button className="hover:text-slate-600 transition-colors h-16 flex items-center">Settings</button>
        </nav>

        <div className="flex items-center space-x-6">
          <div className="text-right hidden sm:block">
            <p className="text-[9px] text-slate-400 font-black uppercase tracking-[0.2em]">Daily Progress</p>
            <p className="text-sm font-black text-slate-700">74% of 4h Goal</p>
          </div>
          <div className="w-10 h-10 rounded-full bg-slate-100 border-2 border-white shadow-sm overflow-hidden flex items-center justify-center">
            <User className="w-5 h-5 text-slate-400" />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 p-6 grid grid-cols-12 gap-6 overflow-hidden">
        
        {/* Left Section */}
        <div className="col-span-12 xl:col-span-7 flex flex-col space-y-6 min-h-0">
          <div className="flex-1 bg-slate-900 rounded-[2.5rem] relative overflow-hidden shadow-2xl border-4 border-white">
            <PostureMonitor 
              status={status} 
              videoRef={videoRef}
              canvasRef={canvasRef}
              isReady={isReady}
              hasFrames={hasFrames}
              isCalibrating={isCalibrating}
              calibrationCountdown={calibrationCountdown}
              onCalibrate={() => startCalibration()}
            />
            
            {!hasStarted && (
              <div className="absolute inset-0 z-50 bg-slate-900/40 backdrop-blur-xl flex items-center justify-center p-12 text-center">
                <div className="max-w-md">
                  <div className="w-20 h-20 bg-indigo-600 rounded-3xl flex items-center justify-center text-white mx-auto mb-8 shadow-2xl shadow-indigo-500/40 animate-bounce">
                    <Activity className="w-10 h-10" />
                  </div>
                  <h2 className="text-3xl font-black text-white tracking-tight mb-4 leading-tight">AI Posture Guard is Ready to Secure Your Health</h2>
                  <p className="text-indigo-200/60 mb-10 text-sm font-medium leading-relaxed uppercase tracking-widest">Enable your camera to start the real-time skeleton monitoring system</p>
                  <button 
                    onClick={() => {
                      setHasStarted(true);
                      setStatus('good');
                      startCalibration();
                    }}
                    className="w-full py-5 bg-white text-slate-900 font-black rounded-2xl text-sm uppercase tracking-[0.2em] shadow-xl hover:bg-indigo-50 transition-all active:scale-95"
                  >
                    Activate AI Sensors
                  </button>
                </div>
              </div>
            )}

            <div className="absolute top-8 left-8 flex space-x-3 z-10">
              <div className={cn(
                "backdrop-blur-xl border px-5 py-2.5 rounded-2xl flex items-center space-x-3 transition-all duration-700",
                status === 'good' ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400" :
                status === 'bad' ? "bg-rose-500/10 border-rose-500/30 text-rose-400" :
                "bg-slate-800/40 border-slate-700/40 text-slate-300"
              )}>
                <div className={cn(
                  "w-2 h-2 rounded-full",
                  status === 'good' ? "bg-emerald-500 animate-pulse" : status === 'bad' ? "bg-rose-500 animate-bounce" : "bg-slate-500"
                )} />
                <span className="text-[11px] font-black uppercase tracking-widest">
                  {posData?.description || (status === 'calibrating' ? 'Calibrating' : 'Standby')}
                </span>
              </div>
            </div>

            {status === 'bad' && !activeMission && (
              <div className="absolute bottom-8 left-8 right-8 z-10">
                <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="bg-indigo-600 rounded-3xl p-6 flex items-center justify-between shadow-2xl">
                  <div className="flex items-center space-x-4 text-white">
                    <AlertCircle className="w-6 h-6" />
                    <div>
                      <p className="font-black text-lg">Mission Ready</p>
                      <p className="text-xs opacity-70 uppercase font-bold tracking-widest leading-none mt-1">Sustained poor posture detected</p>
                    </div>
                  </div>
                  <button onClick={triggerMission} className="px-6 py-3 bg-white text-indigo-600 font-black rounded-xl text-xs uppercase tracking-widest">Start</button>
                </motion.div>
              </div>
            )}

            <AnimatePresence>
              {activeMission && (
                <MissionOverlay 
                  mission={activeMission} 
                  isVerified={isMissionVerified}
                  onComplete={completeMission} 
                />
              )}
            </AnimatePresence>
          </div>

          <PomodoroControl state={pomodoroState} onChangeState={setPomodoroState} warnings={warnings} />
        </div>

        {/* Right Section */}
        <div className="col-span-12 xl:col-span-5 flex flex-col space-y-6 overflow-y-auto pr-2 custom-scrollbar pb-6">
          <div className="bg-indigo-600 rounded-[2.5rem] p-8 text-white shadow-2xl shadow-indigo-100 flex flex-col justify-between min-h-[220px]">
            <div className="flex justify-between items-start">
              <span className="text-[10px] font-black tracking-[0.2em] opacity-70 uppercase">Real-time Analysis</span>
              <div className="bg-white/20 px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest border border-white/20">
                {posData?.description || 'Active'}
              </div>
            </div>
            <div className="mt-4">
              <span className="text-6xl font-black tracking-tighter italic leading-none block">
                {posData?.description || (isCalibrating ? '측정 중...' : '준비됨')}
              </span>
              <span className="text-[11px] font-black uppercase tracking-[0.2em] opacity-40 italic mt-3 block">
                Posture Environment Status
              </span>
            </div>
            <div className="mt-8 border-t border-white/10 pt-6">
              <div className="flex items-center space-x-3 text-[11px] font-black uppercase tracking-widest text-indigo-100">
                <ShieldCheck className="w-5 h-5 text-indigo-300" />
                <span>AI Sensor Guard Active</span>
              </div>
              <p className="text-[10px] text-white/50 mt-2 font-bold leading-relaxed">
                사용자의 바른 자세를 정밀 분석하여<br />
                실시간으로 피드백을 제공하고 있습니다.
              </p>
            </div>
          </div>

          <div className="bg-white rounded-[2.5rem] p-10 shadow-sm border border-slate-200 flex flex-col flex-1 min-h-[360px]">
            <div className="flex items-center justify-between mb-10">
              <h3 className="text-[11px] font-black text-slate-400 uppercase tracking-widest">Weekly Consistency</h3>
              <BarChart3 className="w-5 h-5 text-indigo-500 opacity-20" />
            </div>
            <StatsOverview />
          </div>

          <div className="grid grid-cols-2 gap-6">
            <div className="bg-white rounded-[2rem] p-8 border border-slate-200 shadow-sm">
              <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest mb-1">Focus Time</p>
              <p className="text-4xl font-black text-slate-800 tracking-tighter italic">3.7<span className="text-sm font-bold ml-1 text-slate-400">H</span></p>
            </div>
            <div className="bg-slate-900 rounded-[2rem] p-8 border border-slate-800 shadow-2xl">
              <p className="text-[10px] text-indigo-400/60 font-black uppercase tracking-widest mb-1">Alerts</p>
              <p className="text-4xl font-black text-white tracking-tighter italic">{warnings}<span className="text-sm font-bold ml-1 text-slate-600">QTY</span></p>
            </div>
          </div>
        </div>
      </main>

      <footer className="h-14 px-10 bg-slate-900 text-white flex items-center justify-between text-[11px] font-black tracking-widest shrink-0">
        <div className="flex items-center space-x-14 uppercase">
          <span className="flex items-center space-x-3">
             <span className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse shadow-[0_0_10px_#6366f1]" />
             <span>AI Engine: Active</span>
          </span>
          <span className="text-slate-500">Processing Latency: 12ms</span>
        </div>
        <div className="text-indigo-400/60 uppercase">{currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
      </footer>
    </div>
  );
}
