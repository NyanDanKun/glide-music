// ===== Player =====
// Character model, mouse/touch following, trick animations

import * as THREE from 'three';

export class Player {
    constructor(scene) {
        this.scene = scene;
        this.group = new THREE.Group();
        
        // Target position (where mouse/touch is pointing)
        this.targetX = 0;
        this.targetY = 0;
        
        // Smooth movement
        this.lerpSpeed = 0.08;
        
        // Boundaries
        this.boundsX = 8;
        this.boundsY = 5;
        
        // Trick state
        this.currentTrick = null;
        this.trickProgress = 0;
        this.trickDuration = 0.5; // seconds
        this.trickStartRotation = new THREE.Euler();
        this.tricksPerformed = 0;
        
        // Trail
        this.trailPositions = [];
        this.maxTrailLength = 40;
        this.trail = null;
        
        this._createModel();
        this._createTrail();
        
        scene.add(this.group);
    }

    _createModel() {
        // Main body - glowing icosahedron
        const bodyGeo = new THREE.IcosahedronGeometry(0.4, 1);
        const bodyMat = new THREE.MeshStandardMaterial({
            color: 0xa78bfa,
            emissive: 0x7c3aed,
            emissiveIntensity: 0.6,
            metalness: 0.8,
            roughness: 0.2,
        });
        this.body = new THREE.Mesh(bodyGeo, bodyMat);
        this.group.add(this.body);
        
        // Inner glow core
        const coreGeo = new THREE.IcosahedronGeometry(0.25, 0);
        const coreMat = new THREE.MeshBasicMaterial({
            color: 0x60a5fa,
            transparent: true,
            opacity: 0.7,
        });
        this.core = new THREE.Mesh(coreGeo, coreMat);
        this.group.add(this.core);
        
        // Wings (two flat triangles)
        const wingGeo = new THREE.BufferGeometry();
        const wingVertices = new Float32Array([
            0, 0, 0,
            -1.2, -0.1, 0.3,
            -0.4, 0, -0.2,
        ]);
        wingGeo.setAttribute('position', new THREE.BufferAttribute(wingVertices, 3));
        wingGeo.computeVertexNormals();
        
        const wingMat = new THREE.MeshStandardMaterial({
            color: 0x60a5fa,
            emissive: 0x4f46e5,
            emissiveIntensity: 0.3,
            metalness: 0.5,
            roughness: 0.3,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.8,
        });
        
        this.wingL = new THREE.Mesh(wingGeo, wingMat);
        this.wingL.position.set(-0.2, 0, 0);
        this.group.add(this.wingL);
        
        // Right wing (mirrored)
        const wingGeoR = wingGeo.clone();
        const posR = wingGeoR.attributes.position.array;
        posR[3] = 1.2; // mirror X
        posR[9] = 0.4;
        wingGeoR.attributes.position.needsUpdate = true;
        wingGeoR.computeVertexNormals();
        
        this.wingR = new THREE.Mesh(wingGeoR, wingMat.clone());
        this.wingR.position.set(0.2, 0, 0);
        this.group.add(this.wingR);
        
        // Point light on player
        this.light = new THREE.PointLight(0xa78bfa, 2, 8);
        this.light.position.set(0, 0, 0.5);
        this.group.add(this.light);
        
        // Position in scene
        this.group.position.set(0, 0, 5);
    }

    _createTrail() {
        const trailGeo = new THREE.BufferGeometry();
        const positions = new Float32Array(this.maxTrailLength * 3);
        const colors = new Float32Array(this.maxTrailLength * 4);
        
        trailGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        trailGeo.setAttribute('color', new THREE.BufferAttribute(colors, 4));
        
        const trailMat = new THREE.PointsMaterial({
            size: 0.15,
            vertexColors: true,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        
        this.trail = new THREE.Points(trailGeo, trailMat);
        this.scene.add(this.trail);
    }

    setTarget(normalizedX, normalizedY) {
        // normalizedX/Y are -1 to 1
        this.targetX = normalizedX * this.boundsX;
        this.targetY = normalizedY * this.boundsY;
    }

    performTrick(trickType) {
        if (this.currentTrick) return false; // already doing a trick
        
        this.currentTrick = trickType;
        this.trickProgress = 0;
        this.trickStartRotation.copy(this.body.rotation);
        this.tricksPerformed++;
        return true;
    }

    update(deltaTime, audioEnergy = 0) {
        // Smooth movement toward target
        this.group.position.x += (this.targetX - this.group.position.x) * this.lerpSpeed;
        this.group.position.y += (this.targetY - this.group.position.y) * this.lerpSpeed;
        
        // Idle animation - gentle bob and rotation
        const time = performance.now() * 0.001;
        this.body.rotation.y += deltaTime * 0.5;
        this.body.rotation.z = Math.sin(time * 2) * 0.1;
        this.core.rotation.y -= deltaTime * 1.5;
        
        // Wing flap
        const flapAngle = Math.sin(time * 4) * 0.15;
        this.wingL.rotation.z = flapAngle;
        this.wingR.rotation.z = -flapAngle;
        
        // Audio reactive - pulse size
        const scale = 1 + audioEnergy * 0.3;
        this.body.scale.setScalar(scale);
        this.core.scale.setScalar(scale * 0.9);
        
        // Audio reactive - light intensity
        this.light.intensity = 2 + audioEnergy * 5;
        
        // Tilt based on movement direction
        const dx = this.targetX - this.group.position.x;
        const dy = this.targetY - this.group.position.y;
        this.group.rotation.z = -dx * 0.1;
        this.group.rotation.x = dy * 0.05;
        
        // Update trick animation
        if (this.currentTrick) {
            this.trickProgress += deltaTime / this.trickDuration;
            
            if (this.trickProgress >= 1) {
                this.trickProgress = 1;
                this._finishTrick();
            } else {
                this._animateTrick(this.trickProgress);
            }
        }
        
        // Update trail
        this._updateTrail();
    }

    _animateTrick(t) {
        // Ease in-out
        const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        const angle = ease * Math.PI * 2;
        
        switch (this.currentTrick) {
            case 'circle':
                // Loop / barrel roll
                this.group.rotation.z = this.trickStartRotation.z + angle;
                break;
            case 's_curve':
                // Snake / spiral wave
                this.group.rotation.z = this.trickStartRotation.z + angle;
                this.group.rotation.x = this.trickStartRotation.x + Math.sin(ease * Math.PI * 2) * 0.5;
                break;
            case 'zigzag':
                // Zigzag / quick spin + stretch
                this.group.rotation.y = angle * 2;
                const stretch = 1 + Math.sin(ease * Math.PI) * 0.5;
                this.group.scale.set(stretch, 1 / stretch, 1);
                break;
            case 'v_shape':
                // V-turn / sharp angle
                const vAngle = Math.sin(ease * Math.PI * 2) * 1.2;
                this.group.rotation.z = vAngle;
                this.group.rotation.x = Math.cos(ease * Math.PI * 2) * 0.6;
                break;
        }
    }

    _finishTrick() {
        this.currentTrick = null;
        this.trickProgress = 0;
        // Reset rotations smoothly (will be handled by lerp in update)
        this.group.rotation.set(0, 0, 0);
        this.group.scale.set(1, 1, 1);
    }

    _updateTrail() {
        // Add current position
        this.trailPositions.push({
            x: this.group.position.x,
            y: this.group.position.y,
            z: this.group.position.z
        });
        
        if (this.trailPositions.length > this.maxTrailLength) {
            this.trailPositions.shift();
        }
        
        // Update buffer
        const positions = this.trail.geometry.attributes.position.array;
        const colors = this.trail.geometry.attributes.color.array;
        
        for (let i = 0; i < this.maxTrailLength; i++) {
            const idx = i * 3;
            const cidx = i * 4;
            
            if (i < this.trailPositions.length) {
                const p = this.trailPositions[i];
                positions[idx] = p.x;
                positions[idx + 1] = p.y;
                positions[idx + 2] = p.z - 0.5;
                
                const alpha = i / this.trailPositions.length;
                colors[cidx] = 0.65;     // R
                colors[cidx + 1] = 0.55; // G
                colors[cidx + 2] = 0.98; // B
                colors[cidx + 3] = alpha * 0.6; // A
            } else {
                positions[idx] = 0;
                positions[idx + 1] = 0;
                positions[idx + 2] = -100;
                colors[cidx + 3] = 0;
            }
        }
        
        this.trail.geometry.attributes.position.needsUpdate = true;
        this.trail.geometry.attributes.color.needsUpdate = true;
    }

    // Set emissive intensity for combo glow
    setComboGlow(comboLevel) {
        const intensity = 0.6 + comboLevel * 0.15;
        this.body.material.emissiveIntensity = Math.min(intensity, 2.0);
        
        // Change color with high combo
        if (comboLevel > 10) {
            this.body.material.emissive.setHex(0xfbbf24);
            this.light.color.setHex(0xfbbf24);
        } else if (comboLevel > 5) {
            this.body.material.emissive.setHex(0x34d399);
            this.light.color.setHex(0x34d399);
        } else {
            this.body.material.emissive.setHex(0x7c3aed);
            this.light.color.setHex(0xa78bfa);
        }
    }
    
    getPosition() {
        return this.group.position;
    }
}
