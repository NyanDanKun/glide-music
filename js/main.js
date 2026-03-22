// ===== Main — Game Orchestrator =====
// Initializes Three.js scene, wires all systems, runs game loop

import * as THREE from 'three';
import { Player } from './player.js';
import { RingSystem } from './rings.js';
import { AudioManager } from './audio.js';
import { GestureManager, TrickSetManager } from './gestures.js';
import { Effects } from './effects.js';
import { UIManager } from './ui.js';
import { WorldManager } from './world.js';

// ===== Game State =====
const State = {
    MENU: 'menu',
    ANALYZING: 'analyzing',
    PLAYING: 'playing',
    PAUSED: 'paused',
    RESULTS: 'results',
};

class Game {
    constructor() {
        this.state = State.MENU;
        this.renderer = null;
        this.scene = null;
        this.camera = null;
        this.clock = new THREE.Clock();
        
        // Systems
        this.player = null;
        this.rings = null;
        this.audio = new AudioManager();
        this.gestures = new GestureManager();
        this.trickSets = new TrickSetManager();
        this.effects = null;
        this.world = null;
        this.ui = new UIManager();
        
        // Input
        this.mouseNormX = 0;
        this.mouseNormY = 0;
        
        // Track check
        this.endCheckStarted = false;
        
        this._init();
    }

    _init() {
        // Renderer
        this.renderer = new THREE.WebGLRenderer({
            antialias: true,
            alpha: false,
        });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.2;
        document.body.prepend(this.renderer.domElement);
        
        // Scene
        this.scene = new THREE.Scene();
        this.scene.fog = new THREE.FogExp2(0x0a0020, 0.003);
        
        // Background gradient
        this._createSkybox();
        
        // Camera
        this.camera = new THREE.PerspectiveCamera(
            75,
            window.innerWidth / window.innerHeight,
            0.1,
            500
        );
        this.camera.position.set(0, 0, 8);
        this.camera.lookAt(0, 0, -50);
        
        // Gameplay Rig — everything gameplay-related lives here
        // Rig moves along the flight path; camera, player, rings stay in local space
        this.rig = new THREE.Group();
        this.rig.add(this.camera);
        this.rig.add(this.skybox); // skybox surrounds camera always
        this.scene.add(this.rig);
        
        // Systems — pass rig instead of scene so they're in rig-local space
        this.player = new Player(this.rig);
        this.rings = new RingSystem(this.rig);
        this.effects = new Effects(this.rig);
        this.gestures.init(document.getElementById('gesture-canvas'));
        
        // Hit plane — visual indicator of where beats are judged
        this._createHitPlane();
        
        // Events
        this._setupEvents();
        
        // Start render loop
        this._animate();
    }

    _createSkybox() {
        // Large sphere with gradient shader as background
        const skyGeo = new THREE.SphereGeometry(150, 32, 32);
        const skyMat = new THREE.ShaderMaterial({
            uniforms: {
                topColor: { value: new THREE.Color(0x0a0020) },
                midColor: { value: new THREE.Color(0x1a0040) },
                bottomColor: { value: new THREE.Color(0x0f1030) },
                energy: { value: 0.0 },
            },
            vertexShader: `
                varying vec3 vWorldPosition;
                void main() {
                    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
                    vWorldPosition = worldPosition.xyz;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `,
            fragmentShader: `
                uniform vec3 topColor;
                uniform vec3 midColor;
                uniform vec3 bottomColor;
                uniform float energy;
                varying vec3 vWorldPosition;
                void main() {
                    float h = normalize(vWorldPosition).y;
                    vec3 color;
                    if (h > 0.0) {
                        color = mix(midColor, topColor, h);
                    } else {
                        color = mix(midColor, bottomColor, -h);
                    }
                    // Pulse with audio energy
                    color += energy * vec3(0.05, 0.02, 0.08);
                    gl_FragColor = vec4(color, 1.0);
                }
            `,
            side: THREE.BackSide,
        });
        this.skybox = new THREE.Mesh(skyGeo, skyMat);
        // Skybox added to scene initially; will be re-parented to rig in _init
        this.scene.add(this.skybox);
    }

    _createHitPlane() {
        const hitZ = this.rings.hitZ;
        
        // === Compute visible area at hitZ from camera frustum ===
        this._computeActiveBounds();
        
        // === Active zone border: subtle corner brackets ===
        const b = this.activeBounds;
        
        const borderMat = new THREE.LineBasicMaterial({
            color: 0x7c3aed,
            transparent: true,
            opacity: 0.12,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        
        // Full border rectangle (very subtle)
        const borderPoints = [
            new THREE.Vector3(-b.x, -b.y, hitZ),
            new THREE.Vector3(b.x, -b.y, hitZ),
            new THREE.Vector3(b.x, b.y, hitZ),
            new THREE.Vector3(-b.x, b.y, hitZ),
            new THREE.Vector3(-b.x, -b.y, hitZ),
        ];
        const borderGeo = new THREE.BufferGeometry().setFromPoints(borderPoints);
        this.activeBorder = new THREE.Line(borderGeo, borderMat);
        this.rig.add(this.activeBorder);
        
        // Corner accents (L-shapes for sci-fi feel)
        const cornerSize = 0.8;
        const corners = [
            { x: -b.x, y: -b.y, dx: 1, dy: 1 },
            { x: b.x, y: -b.y, dx: -1, dy: 1 },
            { x: b.x, y: b.y, dx: -1, dy: -1 },
            { x: -b.x, y: b.y, dx: 1, dy: -1 },
        ];
        
        const cornerMat = new THREE.LineBasicMaterial({
            color: 0xa78bfa,
            transparent: true,
            opacity: 0.25,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        
        for (const c of corners) {
            const pts = [
                new THREE.Vector3(c.x, c.y + c.dy * cornerSize, hitZ),
                new THREE.Vector3(c.x, c.y, hitZ),
                new THREE.Vector3(c.x + c.dx * cornerSize, c.y, hitZ),
            ];
            const geo = new THREE.BufferGeometry().setFromPoints(pts);
            this.rig.add(new THREE.Line(geo, cornerMat));
        }
        
        // === Leader pool: 1 center line + ghost circle + center dot per ring ===
        this.maxLeaders = 12;
        this.leaderData = [];
        
        for (let i = 0; i < this.maxLeaders; i++) {
            const entry = {};
            
            // Single center leader line
            const lineGeo = new THREE.BufferGeometry();
            lineGeo.setAttribute('position', new THREE.Float32BufferAttribute([
                0, 0, 0, 0, 0, hitZ
            ], 3));
            const lineMat = new THREE.LineBasicMaterial({
                color: 0xa78bfa, transparent: true, opacity: 0,
                blending: THREE.AdditiveBlending, depthWrite: false,
            });
            entry.line = new THREE.Line(lineGeo, lineMat);
            entry.line.visible = false;
            this.rig.add(entry.line);
            
            // Ghost ring outline on hit plane
            const ghostPts = [];
            const ghostSegs = 24;
            for (let s = 0; s <= ghostSegs; s++) {
                const angle = (s / ghostSegs) * Math.PI * 2;
                ghostPts.push(new THREE.Vector3(Math.cos(angle), Math.sin(angle), 0));
            }
            const ghostGeo = new THREE.BufferGeometry().setFromPoints(ghostPts);
            entry.ghost = new THREE.Line(ghostGeo, new THREE.LineBasicMaterial({
                color: 0xa78bfa, transparent: true, opacity: 0,
                blending: THREE.AdditiveBlending, depthWrite: false,
            }));
            entry.ghost.visible = false;
            this.rig.add(entry.ghost);
            
            // Tiny center dot
            entry.dot = new THREE.Mesh(
                new THREE.CircleGeometry(0.05, 6),
                new THREE.MeshBasicMaterial({
                    color: 0xa78bfa, transparent: true, opacity: 0,
                    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
                })
            );
            entry.dot.visible = false;
            this.rig.add(entry.dot);
            
            this.leaderData.push(entry);
        }
        

    }

    _computeActiveBounds() {
        const hitZ = this.rings.hitZ;
        const cameraZ = this.camera.position.z;
        const dist = cameraZ - hitZ;
        
        const vFov = THREE.MathUtils.degToRad(this.camera.fov);
        const visibleHeight = 2 * Math.tan(vFov / 2) * dist;
        const visibleWidth = visibleHeight * this.camera.aspect;
        
        // 15% inset from edges
        const padding = 0.15;
        this.activeBounds = {
            x: (visibleWidth / 2) * (1 - padding),
            y: (visibleHeight / 2) * (1 - padding),
        };
        
        // Push computed bounds to ring system and player
        this.rings.screenBoundsX = this.activeBounds.x;
        this.rings.screenBoundsY = this.activeBounds.y;
        this.player.boundsX = this.activeBounds.x;
        this.player.boundsY = this.activeBounds.y;
    }

    _updateLeaderLines() {
        // Hide all
        for (const entry of this.leaderData) {
            entry.line.visible = false;
            entry.ghost.visible = false;
            entry.dot.visible = false;
        }
        
        const activeRings = this.rings.rings.filter(r => !r.hit && !r.missed);
        const hitZ = this.rings.hitZ;
        const spawnZ = this.rings.spawnZ;
        const totalDist = hitZ - spawnZ;
        
        let idx = 0;
        for (const ring of activeRings) {
            if (idx >= this.maxLeaders) break;
            
            const progress = (ring.mesh.position.z - spawnZ) / totalDist;
            const proximity = Math.max(0, Math.min(1, progress));
            if (proximity < 0.15) continue;
            
            const entry = this.leaderData[idx];
            const rx = ring.mesh.position.x;
            const ry = ring.mesh.position.y;
            const rz = ring.mesh.position.z;
            const radius = ring.type === 'square' ? 0.9 : 1.0;
            const ringColor = ring.mesh.material?.color;
            const alpha = proximity * proximity * 0.25;
            
            // Single center leader line
            const pos = entry.line.geometry.attributes.position.array;
            pos[0] = rx; pos[1] = ry; pos[2] = rz;
            pos[3] = rx; pos[4] = ry; pos[5] = hitZ;
            entry.line.geometry.attributes.position.needsUpdate = true;
            entry.line.material.opacity = alpha * 0.6;
            if (ringColor) entry.line.material.color.copy(ringColor);
            entry.line.visible = true;
            
            // Ghost circle: scale grows when far (unfocused), shrinks when close (precise)
            const ghostScale = radius * (1.8 - proximity * 0.8);
            entry.ghost.position.set(rx, ry, hitZ);
            entry.ghost.scale.setScalar(ghostScale);
            entry.ghost.material.opacity = alpha * 0.5;
            if (ringColor) entry.ghost.material.color.copy(ringColor);
            entry.ghost.visible = true;
            
            // Center dot
            entry.dot.position.set(rx, ry, hitZ);
            entry.dot.material.opacity = alpha * 1.5;
            if (ringColor) entry.dot.material.color.copy(ringColor);
            entry.dot.visible = true;
            
            idx++;
        }
    }


    _setupEvents() {
        // Resize
        window.addEventListener('resize', () => {
            this.camera.aspect = window.innerWidth / window.innerHeight;
            this.camera.updateProjectionMatrix();
            this.renderer.setSize(window.innerWidth, window.innerHeight);
            this._computeActiveBounds();
        });
        
        // Mouse / Touch input
        const onPointerMove = (x, y) => {
            this.mouseNormX = (x / window.innerWidth) * 2 - 1;
            this.mouseNormY = -((y / window.innerHeight) * 2 - 1);
        };
        
        window.addEventListener('mousemove', (e) => {
            onPointerMove(e.clientX, e.clientY);
        });
        
        // Touch events
        window.addEventListener('touchstart', (e) => {
            e.preventDefault();
            const touch = e.touches[0];
            onPointerMove(touch.clientX, touch.clientY);
        }, { passive: false });
        
        window.addEventListener('touchmove', (e) => {
            e.preventDefault();
            const touch = e.touches[0];
            onPointerMove(touch.clientX, touch.clientY);
        }, { passive: false });
        
        // Pause (Escape or P)
        window.addEventListener('keydown', (e) => {
            if ((e.key === 'Escape' || e.key === 'p' || e.key === 'P') && 
                (this.state === State.PLAYING || this.state === State.PAUSED)) {
                this._togglePause();
            }
            // Toggle debug path with D key
            if ((e.key === 'd' || e.key === 'D') && this.world) {
                const visible = this.world.toggleDebugPath();
                console.log(`[Debug] Path ${visible ? 'ON' : 'OFF'}`);
            }
        });
        
        // Audio file input
        const dropZone = document.getElementById('drop-zone');
        const audioInput = document.getElementById('audio-input');
        
        dropZone.addEventListener('click', () => audioInput.click());
        
        audioInput.addEventListener('change', (e) => {
            if (e.target.files.length > 0) {
                this._loadTrack(e.target.files[0]);
            }
        });
        
        dropZone.addEventListener('dragover', (e) => {
            e.preventDefault();
            dropZone.classList.add('dragover');
        });
        
        dropZone.addEventListener('dragleave', () => {
            dropZone.classList.remove('dragover');
        });
        
        dropZone.addEventListener('drop', (e) => {
            e.preventDefault();
            dropZone.classList.remove('dragover');
            if (e.dataTransfer.files.length > 0) {
                this._loadTrack(e.dataTransfer.files[0]);
            }
        });
        
        // Start button
        document.getElementById('btn-start').addEventListener('click', () => {
            this._startGame();
        });
        
        // Results buttons
        document.getElementById('btn-retry').addEventListener('click', () => {
            this._retryTrack();
        });
        
        document.getElementById('btn-new').addEventListener('click', () => {
            this._newTrack();
        });
    }

    async _loadTrack(file) {
        this.state = State.ANALYZING;
        
        const dropZone = document.getElementById('drop-zone');
        dropZone.querySelector('p').textContent = 'Analyzing beats...';
        dropZone.querySelector('span').textContent = 'Please wait';
        
        try {
            const info = await this.audio.loadFile(file);
            
            const trackName = file.name.replace(/\.[^/.]+$/, '');
            this.ui.showTrackInfo(trackName);
            this.ui.updateBPM(info.bpm);
            
            dropZone.querySelector('p').textContent = `${info.beatCount} beats detected`;
            dropZone.querySelector('span').textContent = `${Math.floor(info.duration)}s · ${info.bpm} BPM`;
            
            this.state = State.MENU;
        } catch (err) {
            console.error('Failed to load track:', err);
            dropZone.querySelector('p').textContent = 'Failed to load';
            dropZone.querySelector('span').textContent = 'Try another file';
            this.state = State.MENU;
        }
    }

    _startGame() {
        if (!this.audio.audioBuffer) return;
        
        this.rings.reset();
        this.gestures.resetPath();
        this.trickSets.reset();
        this.trickSets.generate(this.audio.duration);
        
        // Generate flight path world
        if (!this.world) {
            this.world = new WorldManager(this.scene);
        }
        this.world.reset();
        this.world.generate(this.audio.duration);
        
        this.endCheckStarted = false;
        this.audio.play();
        this.ui.showScreen('hud');
        this.ui.showTrickSet(this.trickSets.getCurrentSetInfo());
        this.state = State.PLAYING;
    }

    _retryTrack() {
        this.audio.stop();
        this._startGame();
    }

    _newTrack() {
        this.audio.stop();
        this.rings.reset();
        this.state = State.MENU;
        this.ui.showScreen('start');
        
        // Reset drop zone
        const dropZone = document.getElementById('drop-zone');
        dropZone.querySelector('p').textContent = 'Drop MP3 here';
        dropZone.querySelector('span').textContent = 'or click to browse';
        document.getElementById('track-info').classList.add('hidden');
    }

    _handleRingHit(hitResult) {
        // Analyze flight path between this hit and the previous one
        const gesture = this.gestures.recognizePath();
        this.gestures.resetPath(); // start new segment
        
        if (gesture) {
            // Report to trick set manager
            const trickResult = this.trickSets.reportTrick(gesture.name);
            
            // Perform visual trick on player (always, regardless of sequence)
            this.player.performTrick(gesture.name);
            
            switch (trickResult.type) {
                case 'chain':
                    // Correct trick in sequence — subtle score, no big message
                    this.rings.score += 100 * this.trickSets.getMultiplier();
                    break;
                    
                case 'set_complete':
                    // Whole set done — THIS one deserves a big message!
                    this.ui.showHitFeedback('trick', `✨ SET ${trickResult.setNum} COMPLETE!`);
                    this.rings.score += 500 * this.trickSets.getMultiplier();
                    this.effects.screenFlash(0xfbbf24);
                    break;
                    
                case 'chain_broken':
                    // Silently reset, no punishment
                    break;
                    
                default:
                    // Bonus or wrong — just small score, no message
                    this.rings.score += 25;
                    break;
            }
            
            // Update trick set UI
            this.ui.showTrickSet(this.trickSets.getCurrentSetInfo());
        }
    }

    _togglePause() {
        if (this.state === State.PLAYING) {
            this.state = State.PAUSED;
            this.audio.audioContext.suspend();
            this.ui.showPause(true);
        } else if (this.state === State.PAUSED) {
            this.state = State.PLAYING;
            this.audio.audioContext.resume();
            this.ui.showPause(false);
        }
    }

    _showResults() {
        this.state = State.RESULTS;
        this.ui.showResults(
            this.rings.getScore(),
            this.rings.maxCombo,
            this.rings.getAccuracy(),
            `${this.trickSets.completedSets}/${this.trickSets.sets.length} sets (${this.trickSets.totalTricks} tricks)`,
            this.rings.getGrade()
        );
    }

    _animate() {
        requestAnimationFrame(() => this._animate());
        
        const deltaTime = Math.min(this.clock.getDelta(), 0.05);
        
        // Get audio energy
        let audioEnergy = 0;
        if (this.state === State.PLAYING) {
            audioEnergy = this.audio.getEnergy();
        }
        
        // Update player position
        this.player.setTarget(this.mouseNormX, this.mouseNormY);
        this.player.update(deltaTime, audioEnergy);
        
        // Update sky pulse
        if (this.skybox) {
            this.skybox.material.uniforms.energy.value = audioEnergy;
        }
        
        // Game logic
        if (this.state === State.PLAYING) {
            const currentTime = this.audio.getCurrentTime();
            
            // Record flight path for gesture recognition
            const playerPos = this.player.getPosition();
            this.gestures.recordPosition(playerPos.x, playerPos.y);
            
            // Set ring visual curve from flight path direction
            if (this.world) {
                const transform = this.world.getCameraTransform(this.audio.getProgress());
                if (transform) {
                    // Amplify: raw tangent ~0.01 → curve ~0.8
                    this.rings.trackCurve.x = transform.tangent.x * 15;
                    this.rings.trackCurve.y = transform.tangent.y * 10;
                }
            }
            
            // Spawn rings
            this.rings.spawnFromBeats(this.audio.beats, currentTime);
            
            // Update rings & check collisions
            const hitResults = this.rings.update(deltaTime, playerPos);
            
            // Process hit results
            for (const result of hitResults) {
                if (result.type === 'hit') {
                    this.ui.showHitFeedback(result.accuracy, result.accuracy.toUpperCase());
                    this.effects.spawnBurst(result.position, result.color);
                    
                    if (result.accuracy === 'perfect') {
                        this.effects.screenFlash(0xfbbf24);
                    }
                    
                    // Analyze flight path for tricks
                    this._handleRingHit(result);
                } else if (result.type === 'miss') {
                    this.ui.showHitFeedback('miss', 'MISS');
                    this.gestures.resetPath();
                }
            }
            
            // Update HUD
            this.ui.updateScore(this.rings.getScore());
            this.ui.updateCombo(this.rings.getCombo());
            this.ui.updateAccuracy(this.rings.getAccuracy());
            this.ui.updateProgress(this.audio.getProgress());
            
            // Combo glow on player
            this.player.setComboGlow(this.rings.getCombo());
            
            // Check track end
            if (this.audio.getProgress() > 0.99 && !this.endCheckStarted) {
                this.endCheckStarted = true;
                setTimeout(() => {
                    if (this.state === State.PLAYING) {
                        this._showResults();
                    }
                }, 2000);
            }
            
            // Check if audio actually finished
            if (this.audio.isFinished() && this.rings.rings.length === 0 && this.state === State.PLAYING) {
                this._showResults();
            }
        }
        
        // Always update effects  
        this.effects.isPlaying = (this.state === State.PLAYING);
        this.effects.update(deltaTime, audioEnergy);
        
        // Update leader lines
        if (this.state === State.PLAYING) {
            this._updateLeaderLines();
        }
        
        // === Rig follows flight path ===
        const time = performance.now() * 0.001;
        
        if (this.state === State.PLAYING && this.world) {
            const progress = this.audio.getProgress();
            
            const transform = this.world.getCameraTransform(progress);
            
            if (transform) {
                // PURE RAILS: position from spline + gentle roll only
                this.rig.position.copy(transform.position);
                
                // Gentle banking — roll only, applied to RIG so everything tilts together
                const roll = -transform.tangent.x * 1.5;
                const targetQuat = new THREE.Quaternion().setFromEuler(
                    new THREE.Euler(0, 0, roll)
                );
                this.rig.quaternion.slerp(targetQuat, 0.04);
                
                // Feed to effects
                this.effects.bankOffset = transform.tangent.x * 5;
            }
            
            // Spin world objects
            this.world.updateEnvironment(deltaTime);
            
            // FOV breathing on beats
            const baseFov = 75;
            if (this.audio.isBeat()) {
                this.camera.fov = baseFov + 3;
            } else {
                this.camera.fov += (baseFov - this.camera.fov) * 0.08;
            }
            this.camera.updateProjectionMatrix();
        }
        
        // Camera at z=8 in rig, no sway, no rotation
        this.camera.position.set(0, 0, 8);
        
        // Render
        this.renderer.render(this.scene, this.camera);
    }
}

// ===== Start =====
const game = new Game();

