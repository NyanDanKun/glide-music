// ===== UI Manager =====
// Controls HUD, screens, and visual feedback

export class UIManager {
    constructor() {
        // Screens
        this.startScreen = document.getElementById('start-screen');
        this.hud = document.getElementById('hud');
        this.resultsScreen = document.getElementById('results-screen');
        this.pauseOverlay = document.getElementById('pause-overlay');
        
        // HUD elements
        this.scoreValue = document.getElementById('score-value');
        this.comboValue = document.getElementById('combo-value');
        this.comboLabel = document.getElementById('combo-label');
        this.bpmDisplay = document.getElementById('bpm-display');
        this.accuracyDisplay = document.getElementById('accuracy-display');
        this.hitFeedback = document.getElementById('hit-feedback');
        this.progressFill = document.getElementById('progress-fill');
        
        // Trick set display
        this.trickSetContainer = document.getElementById('trick-set');
        
        // Results elements
        this.resultScore = document.getElementById('result-score');
        this.resultCombo = document.getElementById('result-combo');
        this.resultAccuracy = document.getElementById('result-accuracy');
        this.resultTricks = document.getElementById('result-tricks');
        this.resultGrade = document.getElementById('result-grade');
        
        // Track info
        this.trackName = document.getElementById('track-name');
        this.trackInfo = document.getElementById('track-info');
        
        // Feedback timeout
        this._feedbackTimeout = null;
    }

    showScreen(name) {
        this.startScreen.classList.remove('active');
        this.hud.classList.remove('active');
        this.resultsScreen.classList.remove('active');
        
        switch (name) {
            case 'start':
                this.startScreen.classList.add('active');
                break;
            case 'hud':
                this.hud.classList.add('active');
                break;
            case 'results':
                this.resultsScreen.classList.add('active');
                break;
        }
    }

    showTrackInfo(name) {
        this.trackName.textContent = name;
        this.trackInfo.classList.remove('hidden');
    }

    updateScore(score) {
        this.scoreValue.textContent = score.toLocaleString();
    }

    updateCombo(combo) {
        if (combo > 1) {
            this.comboValue.textContent = `${combo}x`;
            this.comboLabel.textContent = 'COMBO';
            
            this.comboValue.classList.remove('bump');
            void this.comboValue.offsetWidth;
            this.comboValue.classList.add('bump');
            setTimeout(() => this.comboValue.classList.remove('bump'), 150);
        } else {
            this.comboValue.textContent = '';
            this.comboLabel.textContent = '';
        }
    }

    updateBPM(bpm) {
        this.bpmDisplay.textContent = `${bpm} BPM`;
    }

    updateAccuracy(accuracy) {
        this.accuracyDisplay.textContent = `${accuracy}%`;
    }

    updateProgress(progress) {
        this.progressFill.style.width = `${progress * 100}%`;
    }

    showHitFeedback(type, text) {
        if (this._feedbackTimeout) {
            clearTimeout(this._feedbackTimeout);
        }
        
        this.hitFeedback.className = 'hit-feedback';
        this.hitFeedback.textContent = text || type.toUpperCase();
        
        void this.hitFeedback.offsetWidth;
        
        this.hitFeedback.classList.add('show', type);
        
        this._feedbackTimeout = setTimeout(() => {
            this.hitFeedback.classList.remove('show');
        }, 600);
    }

    // Show current trick set progress
    showTrickSet(info) {
        if (!this.trickSetContainer) return;
        
        if (info.done) {
            this.trickSetContainer.innerHTML = `
                <div class="trick-set-label">ALL SETS COMPLETE ✨</div>
            `;
            return;
        }
        
        const trickIcons = {
            'circle': '🌀',
            's_curve': '🐍',
            'zigzag': '⚡',
            'v_shape': '✌️',
        };
        
        const trickNames = {
            'circle': 'Loop',
            's_curve': 'Snake',
            'zigzag': 'Zag',
            'v_shape': 'V',
        };
        
        let html = `<div class="trick-set-label">SET ${info.setNum}/${info.totalSets}</div>`;
        html += '<div class="trick-set-items">';
        
        for (let i = 0; i < info.tricks.length; i++) {
            const trick = info.tricks[i];
            const icon = trickIcons[trick] || '✨';
            const name = trickNames[trick] || trick;
            let cls = 'trick-item';
            
            if (i < info.currentTrickIdx) {
                cls += ' done';
            } else if (i === info.currentTrickIdx) {
                cls += ' current';
            }
            
            html += `<span class="${cls}">${icon} ${name}</span>`;
        }
        
        html += '</div>';
        this.trickSetContainer.innerHTML = html;
    }

    // Pause overlay
    showPause(show) {
        if (this.pauseOverlay) {
            this.pauseOverlay.classList.toggle('active', show);
        }
    }

    showResults(score, maxCombo, accuracy, tricks, grade) {
        this.resultScore.textContent = score.toLocaleString();
        this.resultCombo.textContent = maxCombo;
        this.resultAccuracy.textContent = `${accuracy}%`;
        this.resultTricks.textContent = tricks;
        this.resultGrade.textContent = grade;
        
        const gradeColors = {
            'S': '#fbbf24',
            'A': '#34d399',
            'B': '#60a5fa',
            'C': '#a78bfa',
            'D': '#f97316',
            'F': '#f87171',
        };
        this.resultGrade.style.background = `linear-gradient(135deg, ${gradeColors[grade] || '#fff'}, #fff)`;
        this.resultGrade.style.webkitBackgroundClip = 'text';
        this.resultGrade.style.backgroundClip = 'text';
        
        this.showScreen('results');
    }
}
