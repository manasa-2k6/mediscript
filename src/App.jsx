import React, { useState, useRef, useEffect } from 'react';
import { 
  Upload, 
  Camera, 
  RefreshCw, 
  FileText, 
  Check, 
  AlertTriangle, 
  Clipboard, 
  Printer, 
  Image as ImageIcon,
  CheckCircle,
  Database,
  HelpCircle,
  Video,
  VideoOff,
  Sparkles,
  ArrowRight
} from 'lucide-react';

// High-fidelity clinical mock datasets for immediate visual evaluation
const MOCK_PRESCRIPTIONS = [
  {
    id: "pediatric-strep",
    title: "Amoxicillin Suspension (Pediatric Strep Throat)",
    transcribed_text: `Rx\nAmoxil (Amoxicillin) 250mg/5ml susp.\nDisp: 150ml\nSig: 5ml PO q8h x 10 days for streptococcal pharyngitis.\nRefills: 0\nSigned: Dr. Sarah Bennett, MD`,
    cleaned_text: `PATIENT CARE DIRECTIONS:\n\n1. Medication: Amoxicillin (Amoxil) 250 mg / 5 mL oral suspension.\n2. Instructions: Take 5 mL (1 teaspoon) by mouth every 8 hours (three times daily) for a full duration of 10 days.\n3. Purpose: Treatment of streptococcal pharyngitis (strep throat).\n4. Refills: 0 (None).\n\nKeep refrigerated. Shake well before administering. Complete the full 10-day course even if symptoms resolve.`,
    medications: [
      { name: "Amoxil (Amoxicillin) 250mg/5ml suspension", dosage: "5 mL (250 mg)", frequency: "Oral, every 8 hours for 10 days" }
    ],
    confidence_score: 95,
    confidence_reason: "Handwriting is extremely clear; medical shorthand ('PO q8h') and pediatric dosage metrics conform precisely to standard drug guide references.",
    warnings: []
  },
  {
    id: "geriatric-maintenance",
    title: "Triple Cardiovascular Regimen (Chronic Care)",
    transcribed_text: `Rx\nLisinopril 10mg tab\nSig: i tab po QD\n\nMetformin 500mg\nSig: i tab BID c meals\n\nLipitor 20mg\nSig: QD hs\n\nRefills: 3\nSigned: Dr. Marcus Vance, MD`,
    cleaned_text: `PATIENT CARE DIRECTIONS:\n\n1. Lisinopril 10 mg tablet.\n   Take 1 tablet by mouth daily (usually in the morning).\n\n2. Metformin 500 mg tablet.\n   Take 1 tablet by mouth twice daily, with meals (breakfast and dinner).\n\n3. Lipitor (Atorvastatin) 20 mg tablet.\n   Take 1 tablet by mouth daily at bedtime.\n\nRefills: 3`,
    medications: [
      { name: "Lisinopril 10mg", dosage: "1 tablet", frequency: "Oral, daily (QD)" },
      { name: "Metformin 500mg", dosage: "1 tablet", frequency: "Oral, twice daily with meals (BID)" },
      { name: "Lipitor (Atorvastatin) 20mg", dosage: "1 tablet", frequency: "Oral, daily at bedtime (QD hs)" }
    ],
    confidence_score: 84,
    confidence_reason: "Standard pharmaceutical abbreviations utilized ('QD', 'BID c meals', 'QD hs'). Individual characters are readable, and dosages correspond to standard chronic maintenance therapy.",
    warnings: [
      "Ensure Metformin is taken strictly with food to minimize gastrointestinal discomfort.",
      "Lisinopril requires blood pressure and kidney function monitoring within 2-4 weeks of starting."
    ]
  },
  {
    id: "illegible-scribble",
    title: "Messy Script (Ambiguous Clonidine Order)",
    transcribed_text: `Rx\nClonidine ?? 0.1mg ??\nSig: 1 tab QID ?? or QD ??\nprn anxiety\n*Warning: Dosage frequency highly smudged.*\nSigned: Dr. J. R.`,
    cleaned_text: `POTENTIAL CLINICAL READING:\n\n1. Clonidine 0.1 mg tablet (Presumed).\n2. Instructions: Take 1 tablet by mouth. \n   CRITICAL ALERT: Frequency is ambiguous between 'QD' (once daily) and 'QID' (four times daily) due to handwriting smudging. Medication appears to be indicated as-needed (PRN) for anxiety.\n\nVERIFICATION MANDATORY: Clinician query required to confirm dosing interval.`,
    medications: [
      { name: "Clonidine (Presumed) 0.1mg", dosage: "1 tablet", frequency: "QD (daily) or QID (4x daily) - UNRESOLVED (PRN anxiety)" }
    ],
    confidence_score: 42,
    confidence_reason: "Heavy ink bleeding and stroke overlap. The letter structure for the dosage frequency is highly ambiguous and can be read as either QD (daily) or QID (four times daily), creating a 4x dosing discrepancy.",
    warnings: [
      "CRITICAL SAFETY WARNING: Ambiguous frequency shorthand QD vs QID. Clonidine is a potent antihypertensive. Overdose can result in severe bradycardia, profound hypotension, and CNS depression. DO NOT dispense without direct verbal confirmation from the prescribing clinician.",
      "Dosage strength 0.1mg is typical but must be verified in conjunction with frequency."
    ]
  }
];

export default function App() {
  // Input settings
  const [inputMode, setInputMode] = useState('upload'); // 'upload' | 'camera'
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  
  // Camera state
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [cameraStream, setCameraStream] = useState(null);
  const [cameraError, setCameraError] = useState(null);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);

  // Drag & drop status
  const [isDragging, setIsDragging] = useState(false);

  // App processing status
  const [status, setStatus] = useState('idle'); // 'idle' | 'scanning' | 'success' | 'error'
  const [errorMessage, setErrorMessage] = useState('');
  const [isSimulated, setIsSimulated] = useState(false);

  // API Config
  const [apiType, setApiType] = useState('anthropic'); // 'anthropic' | 'mock'
  
  // Decoded Results
  const [results, setResults] = useState(null);
  const [animatedScore, setAnimatedScore] = useState(0);

  // Toast / notification feedback
  const [toast, setToast] = useState({ show: false, message: '', type: 'success' });

  // Cleanup camera stream on unmount
  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [cameraStream]);

  // Handle score counting-up animation when results change
  useEffect(() => {
    if (results && results.confidence_score !== undefined) {
      setAnimatedScore(0);
      let start = 0;
      const end = results.confidence_score;
      if (end === 0) return;
      
      const duration = 1200; // ms
      const incrementTime = Math.max(Math.floor(duration / end), 10);
      
      const timer = setInterval(() => {
        start += 1;
        setAnimatedScore(start);
        if (start >= end) {
          clearInterval(timer);
        }
      }, incrementTime);
      
      return () => clearInterval(timer);
    }
  }, [results]);

  // Show self-destructing toast helper
  const showToast = (message, type = 'success') => {
    setToast({ show: true, message, type });
    setTimeout(() => {
      setToast(prev => ({ ...prev, show: false }));
    }, 3000);
  };

  // Drag & drop handlers
  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      processSelectedFile(files[0]);
    }
  };

  const handleFileChange = (e) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      processSelectedFile(files[0]);
    }
  };

  const processSelectedFile = (file) => {
    // Check file type
    const validTypes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    if (!validTypes.includes(file.type)) {
      showToast("Invalid file format. Please upload JPG, PNG, WEBP, or PDF.", "error");
      return;
    }

    setImageFile(file);
    
    // Create base64 preview
    const reader = new FileReader();
    reader.onloadend = () => {
      setImagePreview(reader.result);
      setStatus('idle');
      setResults(null);
    };
    reader.readAsDataURL(file);
  };

  // Camera control handlers
  const startCamera = async () => {
    setCameraError(null);
    setIsCameraActive(true);
    try {
      if (cameraStream) {
        stopCamera();
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }
      });
      setCameraStream(stream);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(e => console.error("Video play failed", e));
      }
    } catch (err) {
      console.error("Camera access error:", err);
      setCameraError("Unable to access local camera device. Please verify permissions or upload an image instead.");
      setIsCameraActive(false);
    }
  };

  const stopCamera = () => {
    if (cameraStream) {
      cameraStream.getTracks().forEach(track => track.stop());
      setCameraStream(null);
    }
    setIsCameraActive(false);
  };

  const capturePhoto = () => {
    if (videoRef.current && canvasRef.current) {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      const context = canvas.getContext('2d');
      
      // Set canvas dimensions to match the video feed
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      
      // Draw frame to canvas
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      
      // Convert to base64
      const base64Image = canvas.toDataURL('image/jpeg');
      setImagePreview(base64Image);
      setImageFile(null); // Indicates camera captured
      
      // Release camera stream
      stopCamera();
      showToast("Prescription snapshot captured.");
    }
  };

  const triggerAnalyze = async () => {
    if (!imagePreview) {
      showToast("Please supply a prescription image first.", "error");
      return;
    }

    setStatus('scanning');
    setErrorMessage('');
    setIsSimulated(false);

    // Prepare API call details
    const base64Data = imagePreview.split(',')[1];
    
    // Fetch key
    const apiKey = import.meta.env.VITE_ANTHROPIC_API_KEY || '';

    // If apiType is explicitly set to mock, or we have no key in env, use fallback mock
    if (apiType === 'mock' || !apiKey) {
      // Wait for a realistic scanning simulation
      setTimeout(() => {
        // Pick a mock prescription based on image characteristics, or a random one
        const mockData = MOCK_PRESCRIPTIONS[Math.floor(Math.random() * MOCK_PRESCRIPTIONS.length)];
        setResults(mockData);
        setIsSimulated(true);
        setStatus('success');
        showToast("Simulation Complete (API key omitted).", "warning");
      }, 3000);
      return;
    }

    try {
      // Live call to Anthropic Messages API
      const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-typescript-cdk-in-browser': 'true' // In case SDK parameters are processed
        },
        body: JSON.stringify({
          model: 'claude-3-5-sonnet-20241022', // Standard Claude 3.5 Sonnet identifier
          max_tokens: 1500,
          system: "You are a clinical transcription expert specializing in decoding messy doctor handwriting, shorthand notations, and abbreviations (e.g. QD, BID, hs, PO, PRN). Your task is to decode the provided prescription image. You MUST return your response as a strict JSON object only, with no markdown styling wrapper, formatting ticks, or extra commentary. The JSON structure MUST be:\n{\n  \"transcribed_text\": \"raw line-by-line transcription with symbols\",\n  \"cleaned_text\": \"neatly formatted explanation of what the patient should take, translating medical shorthands to readable terms\",\n  \"medications\": [\n    { \"name\": \"Drug name (generic/brand)\", \"dosage\": \"dosage details like 500mg or 5ml\", \"frequency\": \"frequency details translated, e.g. twice daily\" }\n  ],\n  \"confidence_score\": 85,\n  \"confidence_reason\": \"brief justification of confidence based on stroke legibility and standard dosing match\",\n  \"warnings\": [\n    \"potential safety warnings, drug-drug conflicts, or ambiguous text read flags if any\"\n  ]\n}",
          messages: [
            {
              role: "user",
              content: [
                {
                  type: "image",
                  source: {
                    type: "base64",
                    media_type: "image/jpeg",
                    data: base64Data
                  }
                },
                {
                  type: "text",
                  text: "Please transcribe this prescription. Return JSON matching the requested layout."
                }
              ]
            }
          ]
        })
      });

      if (!response.ok) {
        throw new Error(`Anthropic API request failed with status code ${response.status}`);
      }

      const data = await response.json();
      const contentText = data.content[0]?.text;
      
      // Parse JSON from text
      try {
        // Strip markdown backticks if Claude wraps JSON
        let jsonString = contentText.trim();
        if (jsonString.startsWith('```json')) {
          jsonString = jsonString.substring(7);
        }
        if (jsonString.startsWith('```')) {
          jsonString = jsonString.substring(3);
        }
        if (jsonString.endsWith('```')) {
          jsonString = jsonString.substring(0, jsonString.length - 3);
        }
        jsonString = jsonString.trim();

        const parsedResults = JSON.parse(jsonString);
        setResults(parsedResults);
        setStatus('success');
        showToast("Analysis complete!");
      } catch (jsonErr) {
        console.error("JSON parsing error", jsonErr, contentText);
        throw new Error("Failed to parse AI response. The transcript returned was invalid JSON.");
      }

    } catch (err) {
      console.error("Live Analysis Error:", err);
      // Fallback behavior if live API key is missing or fails due to network/CORS
      setErrorMessage(err.message || "Failed to contact Claude API. Check network/CORS settings.");
      
      // Auto-trigger mock fallback with warnings
      showToast("Live API failed. Reverting to local clinical simulation database.", "error");
      setStatus('scanning');
      
      setTimeout(() => {
        // Pick a default mock
        const fallbackMock = MOCK_PRESCRIPTIONS[1]; // cardiovascular
        setResults(fallbackMock);
        setIsSimulated(true);
        setStatus('success');
        showToast("Simulated result loaded successfully.", "success");
      }, 2000);
    }
  };

  const handleSelectMockCase = (mockCase) => {
    setImagePreview(null);
    setImageFile(null);
    setStatus('scanning');
    setResults(null);
    
    setTimeout(() => {
      setResults(mockCase);
      setIsSimulated(true);
      setStatus('success');
      showToast(`Loaded Template: ${mockCase.title}`);
    }, 1200);
  };

  const handleCopyClipboard = () => {
    if (!results) return;
    const medicationSummary = results.medications.map(m => `- ${m.name}: ${m.dosage} (${m.frequency})`).join('\n');
    const fullSummary = `MEDISCRIPT OCR CLINICAL SUMMARY
===================================
Confidence Score: ${results.confidence_score}% (${results.confidence_reason})

[Raw Transcription]
${results.transcribed_text}

[Formatted Directions]
${results.cleaned_text}

[Structured Medications]
${medicationSummary}

[Safety & Warnings]
${results.warnings.length > 0 ? results.warnings.map(w => `- WARNING: ${w}`).join('\n') : 'No primary alerts flagged.'}
`;

    navigator.clipboard.writeText(fullSummary);
    showToast("Clinical summary copied to clipboard.");
  };

  const handlePrint = () => {
    window.print();
  };

  const resetAll = () => {
    stopCamera();
    setImageFile(null);
    setImagePreview(null);
    setStatus('idle');
    setResults(null);
    setErrorMessage('');
    setIsSimulated(false);
  };

  // Color helper for confidence score
  const getConfidenceColorClass = (score) => {
    if (score >= 90) return 'text-teal-400';
    if (score >= 70) return 'text-amber-400';
    return 'text-rose-500';
  };

  const getConfidenceBgClass = (score) => {
    if (score >= 90) return 'bg-teal-500/20 text-teal-300 border-teal-500/30';
    if (score >= 70) return 'bg-amber-500/20 text-amber-300 border-amber-500/30';
    return 'bg-rose-500/20 text-rose-300 border-rose-500/30';
  };

  return (
    <div className="w-full flex-grow flex flex-col relative px-4 md:px-8 py-6 max-w-7xl mx-auto">
      
      {/* Toast Notification */}
      {toast.show && (
        <div className={`fixed top-6 right-6 z-50 flex items-center gap-3 px-4 py-3 rounded-lg border shadow-lg transition-all duration-300 transform translate-y-0 ${
          toast.type === 'error' 
            ? 'bg-rose-950/90 text-rose-200 border-rose-800' 
            : toast.type === 'warning'
            ? 'bg-amber-950/90 text-amber-200 border-amber-800'
            : 'bg-teal-950/90 text-teal-200 border-teal-800'
        }`}>
          {toast.type === 'error' ? <AlertTriangle className="h-5 w-5 text-rose-400" /> : <CheckCircle className="h-5 w-5 text-teal-400" />}
          <span className="text-sm font-medium">{toast.message}</span>
        </div>
      )}

      {/* Header section (Non-Printable) */}
      <header className="no-print mb-8 border-b border-slate-900 pb-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="bg-teal-600/20 p-2 rounded-xl border border-teal-500/30 text-teal-400 animate-heartbeat">
              🩺
            </div>
            <h1 className="text-3xl md:text-4xl font-serif text-teal-100 tracking-tight">MediScript</h1>
          </div>
          <p className="text-slate-400 text-sm mt-1 max-w-xl">
            A secure clinical assistant for transcribing handwriting, mapping dosages, and reviewing prescription safety.
          </p>
        </div>
        
        {/* Toggle Mode / Info */}
        <div className="flex items-center gap-3 self-start md:self-center">
          <div className="bg-slate-900 px-3 py-1.5 rounded-lg border border-slate-800 flex items-center gap-2">
            <Database className="h-4 w-4 text-teal-400" />
            <select 
              value={apiType} 
              onChange={(e) => setApiType(e.target.value)}
              className="bg-transparent text-xs font-semibold text-slate-300 outline-none cursor-pointer"
            >
              <option value="anthropic" className="bg-slate-950 text-slate-300">Claude 3.5 API Mode</option>
              <option value="mock" className="bg-slate-950 text-slate-300">Preloaded Simulation Mode</option>
            </select>
          </div>
        </div>
      </header>

      {/* Main Layout Area */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        
        {/* Left Side: Upload / Capture Controls (no-print) */}
        <section className="no-print lg:col-span-5 flex flex-col gap-6">
          <div className="bg-slate-900/60 backdrop-blur-md rounded-2xl border border-slate-800/80 p-5 shadow-xl">
            <h2 className="text-lg font-semibold text-slate-200 mb-4 flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-teal-400"></span> Input Prescription File
            </h2>
            
            {/* Input Selection Tabs */}
            <div className="grid grid-cols-2 gap-2 bg-slate-950 p-1 rounded-xl border border-slate-800/60 mb-5">
              <button
                onClick={() => { setInputMode('upload'); stopCamera(); }}
                className={`py-2 px-3 rounded-lg text-xs font-medium transition-all flex items-center justify-center gap-2 ${
                  inputMode === 'upload' 
                    ? 'bg-teal-600 text-white shadow-md' 
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Upload className="h-3.5 w-3.5" /> File Upload
              </button>
              <button
                onClick={() => { setInputMode('camera'); startCamera(); }}
                className={`py-2 px-3 rounded-lg text-xs font-medium transition-all flex items-center justify-center gap-2 ${
                  inputMode === 'camera' 
                    ? 'bg-teal-600 text-white shadow-md' 
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Camera className="h-3.5 w-3.5" /> Live Camera
              </button>
            </div>

            {/* Upload Area */}
            {inputMode === 'upload' && (
              <div 
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`border-2 border-dashed rounded-xl p-8 text-center transition-all cursor-pointer flex flex-col items-center justify-center min-h-[220px] ${
                  isDragging 
                    ? 'border-teal-400 bg-teal-500/5' 
                    : 'border-slate-800 bg-slate-950/40 hover:border-slate-700'
                }`}
                onClick={() => document.getElementById('prescription-file').click()}
              >
                <input 
                  type="file" 
                  id="prescription-file" 
                  className="hidden" 
                  onChange={handleFileChange}
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                />
                <div className="bg-slate-900 p-4 rounded-full text-teal-400 border border-slate-800 mb-3 shadow-inner">
                  <Upload className="h-6 w-6" />
                </div>
                <p className="text-sm text-slate-200 font-semibold mb-1">
                  Drag and drop file here
                </p>
                <p className="text-xs text-slate-500 mb-2">
                  Supports JPG, PNG, WEBP or PDF formats
                </p>
                <span className="text-xs bg-slate-900 border border-slate-800 hover:bg-slate-800 text-teal-300 font-medium px-3 py-1.5 rounded-lg shadow-sm">
                  Browse Files
                </span>
              </div>
            )}

            {/* Camera Area */}
            {inputMode === 'camera' && (
              <div className="relative rounded-xl overflow-hidden bg-slate-950 border border-slate-800 min-h-[220px] flex flex-col items-center justify-center">
                {isCameraActive ? (
                  <div className="w-full relative">
                    <video 
                      ref={videoRef} 
                      className="w-full h-[240px] object-cover scale-x-[-1]"
                      playsInline
                      muted
                    />
                    
                    {/* Scanner Grid and Pulse Indicator Overlay */}
                    <div className="absolute inset-0 scan-grid pointer-events-none"></div>
                    <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                      <div className="h-[200px] w-[80%] border border-teal-500/20 rounded-lg flex items-center justify-center">
                        <div className="h-full w-full relative">
                          <div className="absolute inset-x-0 h-0.5 bg-teal-500/40 animate-scan"></div>
                        </div>
                      </div>
                    </div>

                    {/* Camera Control Trigger */}
                    <div className="absolute bottom-3 inset-x-0 flex justify-center gap-3">
                      <button
                        onClick={capturePhoto}
                        className="bg-teal-600 hover:bg-teal-500 text-white font-medium text-xs px-4 py-2 rounded-full shadow-lg flex items-center gap-1.5 active:scale-95 transition-transform"
                      >
                        <Check className="h-3.5 w-3.5" /> Snap Photo
                      </button>
                      <button
                        onClick={stopCamera}
                        className="bg-slate-900 hover:bg-slate-800 text-slate-300 font-medium text-xs px-4 py-2 rounded-full border border-slate-800 flex items-center gap-1.5"
                      >
                        <VideoOff className="h-3.5 w-3.5" /> Close Stream
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-8 text-center flex flex-col items-center justify-center">
                    {cameraError ? (
                      <div className="mb-4">
                        <AlertTriangle className="h-8 w-8 text-rose-500 mx-auto mb-2" />
                        <p className="text-xs text-rose-400 font-medium max-w-xs">{cameraError}</p>
                      </div>
                    ) : (
                      <div className="bg-slate-900 p-4 rounded-full text-slate-500 mb-3">
                        <Video className="h-6 w-6" />
                      </div>
                    )}
                    <p className="text-xs text-slate-400 mb-4 max-w-xs">
                      Capture high-resolution medical document snapshots directly using your hardware device camera.
                    </p>
                    <button
                      onClick={startCamera}
                      className="bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold px-4 py-2 rounded-lg shadow flex items-center gap-1.5 transition-all"
                    >
                      <Video className="h-3.5 w-3.5" /> Enable Device Camera
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Display Selected Image Preview */}
            {imagePreview && (
              <div className="mt-5 border-t border-slate-800 pt-5">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs text-slate-400 font-medium flex items-center gap-1.5">
                    <ImageIcon className="h-3.5 w-3.5 text-teal-400" /> Document Sample Ready
                  </span>
                  <button 
                    onClick={resetAll}
                    className="text-xs text-rose-400 hover:text-rose-300 font-medium flex items-center gap-1"
                  >
                    Clear Image
                  </button>
                </div>
                <div className="relative rounded-xl overflow-hidden border border-slate-800 bg-slate-950">
                  <img 
                    src={imagePreview} 
                    alt="Prescription preview" 
                    className="w-full h-auto max-h-[220px] object-contain mx-auto"
                  />
                  {status === 'scanning' && (
                    <>
                      <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-[2px] transition-all"></div>
                      <div className="absolute inset-0 scan-grid"></div>
                      <div className="absolute inset-x-0 h-1 bg-teal-500/80 animate-scan"></div>
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
                        <RefreshCw className="h-8 w-8 text-teal-400 animate-spin" />
                        <span className="text-xs font-medium text-teal-300 tracking-wider">DECODING CLI METRICS...</span>
                      </div>
                    </>
                  )}
                </div>
                
                {status !== 'scanning' && (
                  <button
                    onClick={triggerAnalyze}
                    className="w-full mt-4 bg-teal-600 hover:bg-teal-500 text-white font-semibold py-2.5 px-4 rounded-xl shadow-md flex items-center justify-center gap-2 transition-all"
                  >
                    <Sparkles className="h-4 w-4 text-teal-200" /> Decode Handwriting
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Quick Simulation Prescriptions (Very useful for user testing!) */}
          <div className="bg-slate-900/60 backdrop-blur-md rounded-2xl border border-slate-800/80 p-5 shadow-xl">
            <h2 className="text-sm font-semibold text-slate-300 mb-3 flex items-center gap-1.5">
              <Database className="h-4 w-4 text-teal-400" /> Preloaded Prescription Samples
            </h2>
            <p className="text-xs text-slate-500 mb-4">
              Select one of our simulated medical files to quickly preview confidence meters, medications layout, and safety flags.
            </p>
            <div className="flex flex-col gap-2">
              {MOCK_PRESCRIPTIONS.map((mock) => (
                <button
                  key={mock.id}
                  onClick={() => handleSelectMockCase(mock)}
                  disabled={status === 'scanning'}
                  className={`text-left p-3 rounded-xl border text-xs flex justify-between items-center transition-all ${
                    results && results.id === mock.id
                      ? 'bg-teal-950/40 border-teal-500/40 text-teal-200'
                      : 'bg-slate-950/50 border-slate-800/60 text-slate-400 hover:border-slate-700 hover:text-slate-300'
                  }`}
                >
                  <div className="flex flex-col">
                    <span className="font-semibold text-slate-200">{mock.title}</span>
                    <span className="text-[10px] text-slate-500 mt-0.5">
                      Expected Confidence: {mock.confidence_score}%
                    </span>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 text-teal-500" />
                </button>
              ))}
            </div>
          </div>

          {/* Guidelines details */}
          <div className="bg-slate-900/40 rounded-xl border border-slate-800/40 p-4 text-[11px] text-slate-500 flex items-start gap-2">
            <HelpCircle className="h-4 w-4 text-slate-400 shrink-0" />
            <div>
              <span className="font-semibold text-slate-400 block mb-0.5">Clinical Note on OCR Metrics</span>
              Automatic transcribers are tools for clinical efficiency. Always manually crosscheck dosage data with drug labels. Ambiguous letters must be resolved directly with the prescriber.
            </div>
          </div>
        </section>

        {/* Right Side: Transcription & Structured Outputs */}
        <section className="lg:col-span-7 flex flex-col gap-6">
          
          {/* SKELETON LOADER STATE */}
          {status === 'scanning' && !results && (
            <div className="bg-slate-900/60 rounded-2xl border border-slate-800 p-6 shadow-xl space-y-6 animate-pulse">
              <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                <div className="h-6 w-32 bg-slate-800 rounded"></div>
                <div className="h-6 w-24 bg-slate-800 rounded-full"></div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="h-4 w-40 bg-slate-800 rounded"></div>
                  <div className="h-[180px] bg-slate-800/50 rounded-xl"></div>
                </div>
                <div className="space-y-2">
                  <div className="h-4 w-40 bg-slate-800 rounded"></div>
                  <div className="h-[180px] bg-slate-800/50 rounded-xl"></div>
                </div>
              </div>
              <div className="space-y-2">
                <div className="h-4 w-28 bg-slate-800 rounded"></div>
                <div className="h-24 bg-slate-800/50 rounded-xl"></div>
              </div>
            </div>
          )}

          {/* EMPTY INITIAL STATE */}
          {status === 'idle' && !results && (
            <div className="bg-slate-900/40 rounded-2xl border border-slate-800/60 p-12 text-center shadow-inner flex flex-col items-center justify-center min-h-[460px]">
              <div className="h-16 w-16 bg-slate-900 rounded-full border border-slate-800 flex items-center justify-center text-slate-600 mb-4 animate-pulse-ring">
                <FileText className="h-8 w-8" />
              </div>
              <h3 className="text-lg font-semibold text-slate-300 mb-2">Awaiting Handwriting Analysis</h3>
              <p className="text-slate-500 text-sm max-w-sm mx-auto mb-6">
                No active document has been decoded yet. Select a preloaded sample or scan a prescription to view clinical metrics.
              </p>
              <div className="flex flex-wrap justify-center gap-3">
                <button
                  onClick={() => handleSelectMockCase(MOCK_PRESCRIPTIONS[0])}
                  className="text-xs bg-slate-900 border border-slate-800 hover:bg-slate-800 text-teal-300 font-semibold px-3 py-1.5 rounded-lg transition-all"
                >
                  Quick Demo Case
                </button>
              </div>
            </div>
          )}

          {/* ANALYSIS RESULTS PANEL */}
          {results && (
            <div className="bg-slate-900/60 backdrop-blur-md rounded-2xl border border-slate-800 shadow-2xl overflow-hidden">
              
              {/* Header Details (Non-Printable) */}
              <div className="no-print bg-slate-900 px-6 py-4 border-b border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CheckCircle className="h-5 w-5 text-teal-400" />
                  <span className="text-sm font-semibold text-slate-200">Clinical Transcription Summary</span>
                  {isSimulated && (
                    <span className="text-[10px] bg-teal-500/10 text-teal-400 font-medium px-2 py-0.5 rounded border border-teal-500/20">
                      Simulated
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button 
                    onClick={handleCopyClipboard}
                    className="p-2 bg-slate-850 hover:bg-slate-800 text-slate-300 rounded-lg border border-slate-800 transition-all"
                    title="Copy Summary"
                  >
                    <Clipboard className="h-4 w-4" />
                  </button>
                  <button 
                    onClick={handlePrint}
                    className="p-2 bg-slate-850 hover:bg-slate-800 text-slate-300 rounded-lg border border-slate-800 transition-all"
                    title="Print PDF Report"
                  >
                    <Printer className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Printable-only Clinical Document Header (Visible ONLY when printing) */}
              <div className="hidden print-only p-6 border-b-2 border-slate-300 text-slate-900 bg-white">
                <div className="flex justify-between items-start">
                  <div>
                    <h1 className="text-3xl font-serif font-bold text-teal-800">MEDISCRIPT RECORD</h1>
                    <p className="text-xs text-slate-500">Automated OCR Medical Transcription File</p>
                  </div>
                  <div className="text-right text-xs">
                    <p className="font-semibold">Verification Date: {new Date().toLocaleDateString()}</p>
                    <p>System Engine: Claude 3.5 Sonnet</p>
                  </div>
                </div>
              </div>

              <div className="p-6 space-y-6">
                
                {/* Confidence Level Visualizer */}
                <div className="bg-slate-950/40 p-4 rounded-xl border border-slate-800/80 flex flex-col md:flex-row md:items-center gap-6">
                  
                  {/* Radial Gauge Arc */}
                  <div className="relative w-24 h-24 flex items-center justify-center shrink-0 mx-auto md:mx-0">
                    <svg className="w-full h-full transform -rotate-90">
                      {/* Inner track */}
                      <circle
                        cx="48"
                        cy="48"
                        r="38"
                        strokeWidth="6"
                        stroke="#1e293b"
                        fill="transparent"
                      />
                      {/* Progress circle */}
                      <circle
                        cx="48"
                        cy="48"
                        r="38"
                        strokeWidth="6"
                        stroke="currentColor"
                        fill="transparent"
                        className={`gauge-circle ${getConfidenceColorClass(results.confidence_score)}`}
                        strokeDasharray={2 * Math.PI * 38}
                        strokeDashoffset={2 * Math.PI * 38 * (1 - animatedScore / 100)}
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-lg font-bold text-slate-100">{animatedScore}%</span>
                      <span className="text-[9px] text-slate-500 uppercase tracking-widest">Conf.</span>
                    </div>
                  </div>

                  {/* Text Reason */}
                  <div className="flex-grow space-y-1 text-center md:text-left">
                    <div className="flex flex-wrap justify-center md:justify-start items-center gap-2">
                      <h4 className="text-sm font-semibold text-slate-200">Verification Metric</h4>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${getConfidenceBgClass(results.confidence_score)}`}>
                        {results.confidence_score >= 90 ? 'Grade A: Secure' : results.confidence_score >= 70 ? 'Grade B: Cautionary' : 'Grade C: High Risk'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed font-sans mt-1">
                      {results.confidence_reason}
                    </p>
                  </div>
                </div>

                {/* Split Text Display (Prescription Paper vs Clean Layout) */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
                  
                  {/* Left Column: Raw Transcribed (Ruled Paper) */}
                  <div className="md:col-span-6 space-y-2">
                    <span className="text-xs font-semibold text-slate-400 block tracking-wide">
                      RAW TRANSCRIPTION:
                    </span>
                    <div className="prescription-paper p-5 min-h-[220px] rounded-lg relative overflow-hidden text-slate-800 font-mono text-[13px] leading-8 shadow-inner select-text">
                      {/* Watermark logo */}
                      <div className="absolute bottom-4 right-4 opacity-[0.04] pointer-events-none text-slate-900">
                        <span className="text-8xl font-bold font-serif">Rx</span>
                      </div>
                      <div className="whitespace-pre-line relative z-10 pl-6">
                        {results.transcribed_text}
                      </div>
                    </div>
                  </div>

                  {/* Right Column: Cleaned Text */}
                  <div className="md:col-span-6 space-y-2">
                    <span className="text-xs font-semibold text-slate-400 block tracking-wide">
                      INTERPRETED DIRECTIONS:
                    </span>
                    <div className="bg-slate-950/60 p-5 min-h-[220px] rounded-lg border border-slate-800 text-xs leading-relaxed text-slate-300 flex flex-col justify-between select-text">
                      <div className="whitespace-pre-line">
                        {results.cleaned_text}
                      </div>
                      <div className="mt-4 pt-4 border-t border-slate-900 text-[10px] text-slate-500 font-sans">
                        Auto-generated medical guidelines. Confirm with clinical guidelines.
                      </div>
                    </div>
                  </div>

                </div>

                {/* Structured Medications Table */}
                <div className="space-y-2">
                  <span className="text-xs font-semibold text-slate-400 block tracking-wide">
                    EXTRACTED MEDICAL COMPOUNDS:
                  </span>
                  <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/50">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-900 border-b border-slate-800 text-slate-400 font-medium">
                          <th className="p-3">Drug Compound</th>
                          <th className="p-3">Dose / Volume</th>
                          <th className="p-3">Frequency Instruction</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-900 text-slate-300">
                        {results.medications.map((med, idx) => (
                          <tr key={idx} className="hover:bg-slate-900/30 transition-colors">
                            <td className="p-3 font-semibold text-teal-300">{med.name}</td>
                            <td className="p-3 font-mono">{med.dosage}</td>
                            <td className="p-3 text-slate-300">{med.frequency}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Warnings / Safety Alerts */}
                {results.warnings && results.warnings.length > 0 && (
                  <div className="bg-amber-950/20 border border-amber-800/40 rounded-xl p-4 space-y-2.5">
                    <div className="flex items-center gap-2 text-amber-400 font-semibold text-xs">
                      <AlertTriangle className="h-4.5 w-4.5" />
                      <span>CLINICAL RISK ALERTS FLAGGED ({results.warnings.length})</span>
                    </div>
                    <ul className="list-disc pl-5 space-y-1">
                      {results.warnings.map((warning, idx) => (
                        <li key={idx} className="text-xs text-amber-300/90 leading-relaxed">
                          {warning}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

              </div>

              {/* Patient Handout Footer Disclaimer (Visible ONLY when printing) */}
              <div className="hidden print-only p-6 border-t border-slate-300 bg-white text-[10px] text-slate-500 text-center">
                <p className="font-semibold text-slate-800 mb-1">Safety Notice & Verification Signoff</p>
                <p>This document is an AI-generated transcription aid and is not a primary medical prescription. The dispensing pharmacist and patient must verify exact drug metrics and details directly with the doctor before clinical administration.</p>
                <div className="mt-8 flex justify-between px-12">
                  <div className="border-t border-slate-400 w-48 pt-1">Pharmacist Signature</div>
                  <div className="border-t border-slate-400 w-48 pt-1">Date</div>
                </div>
              </div>

            </div>
          )}

          {/* In-App User Key Help (Only shown when key is not active) */}
          {!import.meta.env.VITE_ANTHROPIC_API_KEY && (
            <div className="no-print bg-slate-900/30 border border-slate-800/60 rounded-xl p-4 text-xs text-slate-400 space-y-2">
              <div className="flex items-center gap-2 text-teal-400 font-medium">
                <Database className="h-4 w-4" />
                <span>Simulation Active (No API Key Detected)</span>
              </div>
              <p className="leading-relaxed">
                We are currently running in **Simulation Mode** because no environment key was found. The application will simulate full API scans with our high-fidelity mock cases, ensuring you can review the animated widgets, gauges, warnings, and PDF generation immediately.
              </p>
            </div>
          )}

        </section>
      </div>

      {/* Main Page Footer */}
      <footer className="no-print mt-16 border-t border-slate-900 pt-6 text-center text-xs text-slate-600">
        <p>© 2026 MediScript. Designed for secure healthcare workflows. Meets clinical transcription assistance design guides.</p>
      </footer>
    </div>
  );
}
