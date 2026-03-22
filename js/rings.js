// ===== Ring System =====
// Spawns rings from beat schedule, handles collision detection and hit feedback

import * as THREE from 'three';

export class RingSystem {
    constructor(scene) {
        this.scene = scene;
        this.rings = [];
        this.spawnedBeatIndex = 0;
        this.speed = 15; // units per second
        this.spawnZ = -80;
        this.hitZ = 5; // player Z position
        this.despawnZ = 10;
        
        // Score
        this.score = 0;
        this.combo = 0;
        this.maxCombo = 0;
        this.totalHits = 0;
        this.perfectHits = 0;
        this.goodHits = 0;
        this.misses = 0;
        
        // Hit timing
        this.perfectWindow = 0.8; // distance units
        this.goodWindow = 1.8;
        
        // Ring pool for visual variety
        this.ringTypes = ['torus', 'square', 'diamond'];
        
        // Pre-lookAhead: how many seconds ahead to spawn
        this.lookAhead = this.spawnZ / -this.speed;
        
        // Path continuity: track last ring position so next ring is reachable
        this.lastRingX = 0;
        this.lastRingY = 0;
        this.maxRingStep = 4;
        
        // Track curve for visual offset (set by main.js each frame)
        this.trackCurve = { x: 0, y: 0 };
    }

    spawnFromBeats(beats, currentTime) {
        // Spawn rings for upcoming beats
        while (this.spawnedBeatIndex < beats.length) {
            const beatTime = beats[this.spawnedBeatIndex];
            const timeUntilBeat = beatTime - currentTime;
            
            // Skip beats that are too far ahead
            if (timeUntilBeat > this.lookAhead + 0.5) break;
            
            // Skip beats that are already past, or in the first 2 seconds
            // (prevents initial cluster since rings need travel time)
            if (timeUntilBeat < -1 || beatTime < 2.0) {
                this.spawnedBeatIndex++;
                continue;
            }
            
            this._spawnRing(beatTime);
            this.spawnedBeatIndex++;
        }
    }

    _spawnRing(beatTime) {
        const type = this.ringTypes[Math.floor(Math.random() * this.ringTypes.length)];
        
        // Position near previous ring (no bias — landing position is pure)
        const angle = Math.random() * Math.PI * 2;
        const stepDist = 1.5 + Math.random() * (this.maxRingStep - 1.5);
        let x = this.lastRingX + Math.cos(angle) * stepDist;
        let y = this.lastRingY + Math.sin(angle) * stepDist;
        
        // Clamp to screen-computed bounds (set by main.js from camera frustum)
        const boundsX = this.screenBoundsX || 6;
        const boundsY = this.screenBoundsY || 4;
        x = Math.max(-boundsX, Math.min(boundsX, x));
        y = Math.max(-boundsY, Math.min(boundsY, y));
        
        // Save for next ring
        this.lastRingX = x;
        this.lastRingY = y;
        
        let mesh;
        const color = this._randomRingColor();
        
        switch (type) {
            case 'torus': {
                const geo = new THREE.TorusGeometry(1.0, 0.08, 6, 20);
                const mat = new THREE.MeshStandardMaterial({
                    color: color,
                    emissive: color,
                    emissiveIntensity: 0.5,
                    metalness: 0.7,
                    roughness: 0.2,
                    transparent: true,
                    opacity: 0.9,
                });
                mesh = new THREE.Mesh(geo, mat);
                break;
            }
            case 'square': {
                // Square ring using edges
                const size = 1.8;
                const shape = new THREE.Shape();
                shape.moveTo(-size / 2, -size / 2);
                shape.lineTo(size / 2, -size / 2);
                shape.lineTo(size / 2, size / 2);
                shape.lineTo(-size / 2, size / 2);
                shape.lineTo(-size / 2, -size / 2);
                
                const hole = new THREE.Path();
                const inner = size / 2 - 0.12;
                hole.moveTo(-inner, -inner);
                hole.lineTo(inner, -inner);
                hole.lineTo(inner, inner);
                hole.lineTo(-inner, inner);
                hole.lineTo(-inner, -inner);
                shape.holes.push(hole);
                
                const geo = new THREE.ShapeGeometry(shape);
                const mat = new THREE.MeshStandardMaterial({
                    color: color,
                    emissive: color,
                    emissiveIntensity: 0.5,
                    metalness: 0.7,
                    roughness: 0.2,
                    side: THREE.DoubleSide,
                    transparent: true,
                    opacity: 0.9,
                });
                mesh = new THREE.Mesh(geo, mat);
                break;
            }
            case 'diamond': {
                const size = 1.4;
                const shape = new THREE.Shape();
                shape.moveTo(0, -size);
                shape.lineTo(size, 0);
                shape.lineTo(0, size);
                shape.lineTo(-size, 0);
                shape.lineTo(0, -size);
                
                const hole = new THREE.Path();
                const inner = size - 0.12;
                hole.moveTo(0, -inner);
                hole.lineTo(inner, 0);
                hole.lineTo(0, inner);
                hole.lineTo(-inner, 0);
                hole.lineTo(0, -inner);
                shape.holes.push(hole);
                
                const geo = new THREE.ShapeGeometry(shape);
                const mat = new THREE.MeshStandardMaterial({
                    color: color,
                    emissive: color,
                    emissiveIntensity: 0.5,
                    metalness: 0.7,
                    roughness: 0.2,
                    side: THREE.DoubleSide,
                    transparent: true,
                    opacity: 0.9,
                });
                mesh = new THREE.Mesh(geo, mat);
                break;
            }
        }
        
        mesh.position.set(x, y, this.spawnZ);
        
        // Add glow ring
        const glowGeo = new THREE.RingGeometry(0.9, 1.3, 32);
        const glowMat = new THREE.MeshBasicMaterial({
            color: color,
            transparent: true,
            opacity: 0.15,
            side: THREE.DoubleSide,
            blending: THREE.AdditiveBlending,
        });
        const glow = new THREE.Mesh(glowGeo, glowMat);
        mesh.add(glow);
        
        this.scene.add(mesh);
        
        this.rings.push({
            mesh,
            type,
            beatTime,
            targetX: x,
            targetY: y,
            hit: false,
            missed: false,
        });
    }

    _randomRingColor() {
        const colors = [
            0xa78bfa, // purple
            0x60a5fa, // blue
            0x34d399, // green
            0xfbbf24, // gold
            0xf472b6, // pink
            0x38bdf8, // sky
        ];
        return colors[Math.floor(Math.random() * colors.length)];
    }

    update(deltaTime, playerPosition) {
        const results = [];
        
        for (let i = this.rings.length - 1; i >= 0; i--) {
            const ring = this.rings[i];
            
            // Move toward camera
            ring.mesh.position.z += this.speed * deltaTime;
            
            // Calculate progress (0 = spawn, 1 = hit plane)
            const distFromSpawn = ring.mesh.position.z - this.spawnZ;
            const totalDist = this.hitZ - this.spawnZ;
            const progress = distFromSpawn / totalDist;
            
            // Visual curve: offset X/Y based on track direction
            // Far away rings are offset by trackCurve, near ones land exactly at target
            const curveFactor = (1 - progress) * (1 - progress); // quadratic ease — smooth curve
            ring.mesh.position.x = ring.targetX + curveFactor * this.trackCurve.x * 6;
            ring.mesh.position.y = ring.targetY + curveFactor * this.trackCurve.y * 4;
            
            // Slight rotation for visual interest
            ring.mesh.rotation.z += deltaTime * 0.5;
            
            // Scale up as it approaches
            const scale = 0.3 + progress * 0.7;
            ring.mesh.scale.setScalar(scale);
            
            // Opacity: fade in then solid
            if (ring.mesh.material) {
                ring.mesh.material.opacity = Math.min(progress * 2, 0.9);
            }
            
            // Check for hit (use TARGET position, not visual offset)
            if (!ring.hit && !ring.missed) {
                const dz = Math.abs(ring.mesh.position.z - playerPosition.z);
                
                if (dz < this.goodWindow) {
                    const dx = ring.targetX - playerPosition.x;
                    const dy = ring.targetY - playerPosition.y;
                    const dist2D = Math.sqrt(dx * dx + dy * dy);
                    
                    if (dist2D < 2.0) {
                        // HIT!
                        ring.hit = true;
                        
                        let accuracy;
                        if (dz < this.perfectWindow && dist2D < 1.0) {
                            accuracy = 'perfect';
                            this.perfectHits++;
                            this.combo++;
                            this.score += 100 * (1 + this.combo * 0.1);
                        } else {
                            accuracy = 'good';
                            this.goodHits++;
                            this.combo++;
                            this.score += 50 * (1 + this.combo * 0.05);
                        }
                        
                        this.totalHits++;
                        this.maxCombo = Math.max(this.maxCombo, this.combo);
                        
                        results.push({
                            type: 'hit',
                            accuracy,
                            position: ring.mesh.position.clone(),
                            color: ring.mesh.material.color.clone(),
                        });
                        
                        // Animate ring hit
                        this._animateHit(ring);
                    }
                }
                
                // Miss check
                if (ring.mesh.position.z > this.hitZ + this.goodWindow && !ring.hit) {
                    ring.missed = true;
                    this.misses++;
                    this.combo = 0;
                    
                    results.push({
                        type: 'miss',
                        position: ring.mesh.position.clone(),
                    });
                    
                    // Fade out missed ring
                    this._animateMiss(ring);
                }
            }
            
            // Remove rings that are past the camera
            if (ring.mesh.position.z > this.despawnZ) {
                this.scene.remove(ring.mesh);
                // Dispose geometry and material
                ring.mesh.traverse(child => {
                    if (child.geometry) child.geometry.dispose();
                    if (child.material) child.material.dispose();
                });
                this.rings.splice(i, 1);
            }
        }
        
        return results;
    }

    _animateHit(ring) {
        // Quick scale up + fade out
        const startScale = ring.mesh.scale.x;
        const duration = 300;
        const start = performance.now();
        
        const animate = () => {
            const elapsed = performance.now() - start;
            const progress = Math.min(elapsed / duration, 1);
            const ease = 1 - Math.pow(1 - progress, 3);
            
            ring.mesh.scale.setScalar(startScale * (1 + ease * 0.5));
            if (ring.mesh.material) {
                ring.mesh.material.opacity = (1 - ease) * 0.9;
            }
            ring.mesh.children.forEach(child => {
                if (child.material) {
                    child.material.opacity = (1 - ease) * 0.3;
                }
            });
            
            if (progress < 1) {
                requestAnimationFrame(animate);
            }
        };
        requestAnimationFrame(animate);
    }

    _animateMiss(ring) {
        const duration = 500;
        const start = performance.now();
        
        const animate = () => {
            const elapsed = performance.now() - start;
            const progress = Math.min(elapsed / duration, 1);
            
            if (ring.mesh.material) {
                ring.mesh.material.opacity = (1 - progress) * 0.4;
                ring.mesh.material.emissiveIntensity = (1 - progress) * 0.2;
            }
            
            if (progress < 1) {
                requestAnimationFrame(animate);
            }
        };
        requestAnimationFrame(animate);
    }

    getScore() {
        return Math.floor(this.score);
    }

    getCombo() {
        return this.combo;
    }

    getAccuracy() {
        const total = this.totalHits + this.misses;
        if (total === 0) return 100;
        return Math.round((this.totalHits / total) * 100);
    }

    getGrade() {
        const acc = this.getAccuracy();
        if (acc >= 95) return 'S';
        if (acc >= 90) return 'A';
        if (acc >= 80) return 'B';
        if (acc >= 70) return 'C';
        if (acc >= 60) return 'D';
        return 'F';
    }

    reset() {
        // Clean up all rings
        for (const ring of this.rings) {
            this.scene.remove(ring.mesh);
            ring.mesh.traverse(child => {
                if (child.geometry) child.geometry.dispose();
                if (child.material) child.material.dispose();
            });
        }
        this.rings = [];
        this.spawnedBeatIndex = 0;
        this.score = 0;
        this.combo = 0;
        this.maxCombo = 0;
        this.totalHits = 0;
        this.perfectHits = 0;
        this.goodHits = 0;
        this.misses = 0;
        this.lastRingX = 0;
        this.lastRingY = 0;
    }
}
