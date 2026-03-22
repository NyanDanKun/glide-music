// ===== Audio Manager =====
// Handles audio loading, playback, FFT analysis, and beat detection

export class AudioManager {
    constructor() {
        this.audioContext = null;
        this.analyser = null;
        this.source = null;
        this.gainNode = null;
        this.audioBuffer = null;
        this.startTime = 0;
        this.isPlaying = false;
        this.duration = 0;
        this.bpm = 0;
        this.beats = [];
        
        // FFT data
        this.fftSize = 2048;
        this.frequencyData = null;
        this.timeDomainData = null;
        
        // Energy tracking for real-time pulse
        this.currentEnergy = 0;
        this.averageEnergy = 0;
        this.energyHistory = [];
        this.maxHistoryLength = 60;
    }

    async init() {
        this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
        this.analyser = this.audioContext.createAnalyser();
        this.analyser.fftSize = this.fftSize;
        this.analyser.smoothingTimeConstant = 0.8;
        
        this.gainNode = this.audioContext.createGain();
        this.gainNode.connect(this.audioContext.destination);
        this.analyser.connect(this.gainNode);
        
        this.frequencyData = new Uint8Array(this.analyser.frequencyBinCount);
        this.timeDomainData = new Uint8Array(this.analyser.frequencyBinCount);
    }

    async loadFile(file) {
        if (!this.audioContext) await this.init();
        
        const arrayBuffer = await file.arrayBuffer();
        this.audioBuffer = await this.audioContext.decodeAudioData(arrayBuffer);
        this.duration = this.audioBuffer.duration;
        
        // Detect beats
        this.beats = this._detectBeats(this.audioBuffer);
        this.bpm = this._estimateBPM(this.beats);
        
        return {
            duration: this.duration,
            bpm: this.bpm,
            beatCount: this.beats.length
        };
    }

    play() {
        if (!this.audioBuffer || this.isPlaying) return;
        
        if (this.audioContext.state === 'suspended') {
            this.audioContext.resume();
        }
        
        this.source = this.audioContext.createBufferSource();
        this.source.buffer = this.audioBuffer;
        this.source.connect(this.analyser);
        
        this.startTime = this.audioContext.currentTime;
        this.source.start(0);
        this.isPlaying = true;
        
        this.source.onended = () => {
            this.isPlaying = false;
        };
    }

    stop() {
        if (this.source && this.isPlaying) {
            this.source.stop();
            this.isPlaying = false;
        }
    }

    getCurrentTime() {
        if (!this.isPlaying) return 0;
        return this.audioContext.currentTime - this.startTime;
    }

    getProgress() {
        if (!this.isPlaying || !this.duration) return 0;
        return Math.min(this.getCurrentTime() / this.duration, 1);
    }

    isFinished() {
        return this.isPlaying === false && this.startTime > 0;
    }

    // Get real-time audio energy (0-1)
    getEnergy() {
        if (!this.analyser || !this.isPlaying) return 0;
        
        this.analyser.getByteFrequencyData(this.frequencyData);
        
        let sum = 0;
        // Focus on bass/mid frequencies for beat feel
        const count = Math.floor(this.frequencyData.length * 0.4);
        for (let i = 0; i < count; i++) {
            sum += this.frequencyData[i];
        }
        this.currentEnergy = sum / (count * 255);
        
        this.energyHistory.push(this.currentEnergy);
        if (this.energyHistory.length > this.maxHistoryLength) {
            this.energyHistory.shift();
        }
        
        this.averageEnergy = this.energyHistory.reduce((a, b) => a + b, 0) / this.energyHistory.length;
        
        return this.currentEnergy;
    }

    // Get whether we're on a beat right now (energy spike)
    isBeat() {
        return this.currentEnergy > this.averageEnergy * 1.4 && this.currentEnergy > 0.15;
    }

    // Get frequency bands for equalizer (32 bands, each 0-1)
    getFrequencyBands(bandCount = 32) {
        if (!this.analyser || !this.isPlaying) {
            return new Array(bandCount).fill(0);
        }
        
        // Ensure frequency data is fresh
        this.analyser.getByteFrequencyData(this.frequencyData);
        
        const bands = [];
        const binCount = this.frequencyData.length;
        // Use logarithmic distribution for more musical bands
        for (let i = 0; i < bandCount; i++) {
            const startFrac = Math.pow(i / bandCount, 1.5);
            const endFrac = Math.pow((i + 1) / bandCount, 1.5);
            const start = Math.floor(startFrac * binCount * 0.5);
            const end = Math.max(start + 1, Math.floor(endFrac * binCount * 0.5));
            
            let sum = 0;
            for (let j = start; j < end && j < binCount; j++) {
                sum += this.frequencyData[j];
            }
            bands.push(sum / ((end - start) * 255));
        }
        return bands;
    }

    // ===== Beat Detection (offline analysis) =====
    _detectBeats(buffer) {
        const channelData = buffer.getChannelData(0);
        const sampleRate = buffer.sampleRate;
        const windowSize = Math.floor(sampleRate * 0.04); // 40ms windows
        const hopSize = Math.floor(windowSize / 2);
        const beats = [];
        
        // Calculate energy for each window
        const energies = [];
        for (let i = 0; i < channelData.length - windowSize; i += hopSize) {
            let energy = 0;
            for (let j = 0; j < windowSize; j++) {
                energy += channelData[i + j] * channelData[i + j];
            }
            energies.push(energy / windowSize);
        }
        
        // Find beats using local energy threshold
        const localWindowSize = 43; // ~0.86 seconds
        const halfWindow = Math.floor(localWindowSize / 2);
        const threshold = 1.4;
        const minBeatInterval = 0.25; // minimum 250ms between beats (~240 BPM max)
        
        let lastBeatTime = -1;
        
        for (let i = halfWindow; i < energies.length - halfWindow; i++) {
            // Calculate local average
            let localAvg = 0;
            for (let j = i - halfWindow; j <= i + halfWindow; j++) {
                localAvg += energies[j];
            }
            localAvg /= localWindowSize;
            
            const time = (i * hopSize) / sampleRate;
            
            if (energies[i] > localAvg * threshold && time - lastBeatTime > minBeatInterval) {
                beats.push(time);
                lastBeatTime = time;
            }
        }
        
        // If too many or too few beats, adjust
        if (beats.length > buffer.duration * 12) {
            // Too many beats, keep every other one
            return beats.filter((_, i) => i % 2 === 0);
        }
        
        if (beats.length < 10 && buffer.duration > 10) {
            // Too few beats, generate evenly spaced (fallback)
            const interval = 60 / 120; // assume 120 BPM
            const fallbackBeats = [];
            for (let t = 1; t < buffer.duration - 1; t += interval) {
                fallbackBeats.push(t);
            }
            return fallbackBeats;
        }
        
        return beats;
    }

    _estimateBPM(beats) {
        if (beats.length < 4) return 120;
        
        // Calculate intervals between consecutive beats
        const intervals = [];
        for (let i = 1; i < beats.length; i++) {
            intervals.push(beats[i] - beats[i - 1]);
        }
        
        // Get median interval
        intervals.sort((a, b) => a - b);
        const median = intervals[Math.floor(intervals.length / 2)];
        
        // Convert to BPM
        let bpm = 60 / median;
        
        // Normalize to reasonable range
        while (bpm > 200) bpm /= 2;
        while (bpm < 60) bpm *= 2;
        
        return Math.round(bpm);
    }
}
