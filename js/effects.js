// ===== Visual Effects =====
// Particles, environment, post-processing-like effects

import * as THREE from 'three';

export class Effects {
    constructor(scene) {
        this.scene = scene;
        this.particles = [];
        this.starField = null;
        this.speedLines = null;
        this.burstPool = [];
        
        // Banking state (set by main.js each frame)
        this.bankOffset = 0;
        this.isPlaying = false;
        
        this._createStarField();
        this._createSpeedLines();
        this._createEnvironmentLights();
    }

    _createStarField() {
        const count = 800;
        const geo = new THREE.BufferGeometry();
        const positions = new Float32Array(count * 3);
        const colors = new Float32Array(count * 3);
        const sizes = new Float32Array(count);
        
        for (let i = 0; i < count; i++) {
            const i3 = i * 3;
            positions[i3] = (Math.random() - 0.5) * 100;
            positions[i3 + 1] = (Math.random() - 0.5) * 60;
            positions[i3 + 2] = (Math.random() - 0.5) * 200 - 40;
            
            const brightness = 0.3 + Math.random() * 0.7;
            const r = Math.random();
            if (r < 0.3) {
                colors[i3] = brightness * 0.65;
                colors[i3 + 1] = brightness * 0.55;
                colors[i3 + 2] = brightness;
            } else if (r < 0.6) {
                colors[i3] = brightness * 0.4;
                colors[i3 + 1] = brightness * 0.65;
                colors[i3 + 2] = brightness;
            } else {
                colors[i3] = brightness;
                colors[i3 + 1] = brightness;
                colors[i3 + 2] = brightness;
            }
            
            sizes[i] = Math.random() * 2 + 0.5;
        }
        
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        geo.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
        
        const mat = new THREE.PointsMaterial({
            size: 0.3,
            vertexColors: true,
            transparent: true,
            opacity: 0.8,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            sizeAttenuation: true,
        });
        
        this.starField = new THREE.Points(geo, mat);
        this.scene.add(this.starField);
    }

    _createSpeedLines() {
        const count = 50;
        const geo = new THREE.BufferGeometry();
        const positions = new Float32Array(count * 6);
        const colors = new Float32Array(count * 6);
        
        for (let i = 0; i < count; i++) {
            const i6 = i * 6;
            const x = (Math.random() - 0.5) * 30;
            const y = (Math.random() - 0.5) * 20;
            const z = Math.random() * -80;
            
            positions[i6] = x;
            positions[i6 + 1] = y;
            positions[i6 + 2] = z;
            positions[i6 + 3] = x;
            positions[i6 + 4] = y;
            positions[i6 + 5] = z + 1.5;
            
            colors[i6] = 0.5;
            colors[i6 + 1] = 0.5;
            colors[i6 + 2] = 1;
            colors[i6 + 3] = 0.5;
            colors[i6 + 4] = 0.5;
            colors[i6 + 5] = 1;
        }
        
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        
        const mat = new THREE.LineBasicMaterial({
            vertexColors: true,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        
        this.speedLines = new THREE.LineSegments(geo, mat);
        this.scene.add(this.speedLines);
    }

    _createNebula() {
        // Procedural nebula texture via canvas
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        
        // Radial gradient with cosmic colors
        const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
        gradient.addColorStop(0, 'rgba(124, 58, 237, 0.4)');
        gradient.addColorStop(0.3, 'rgba(96, 165, 250, 0.2)');
        gradient.addColorStop(0.6, 'rgba(167, 139, 250, 0.08)');
        gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, size, size);
        
        // Add noise blobs for organic texture
        for (let i = 0; i < 30; i++) {
            const bx = Math.random() * size;
            const by = Math.random() * size;
            const br = 10 + Math.random() * 30;
            const bg = ctx.createRadialGradient(bx, by, 0, bx, by, br);
            const hue = Math.random() > 0.5 ? '167, 139, 250' : '96, 165, 250';
            bg.addColorStop(0, `rgba(${hue}, ${0.1 + Math.random() * 0.15})`);
            bg.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = bg;
            ctx.fillRect(0, 0, size, size);
        }
        
        const texture = new THREE.CanvasTexture(canvas);
        const mat = new THREE.SpriteMaterial({
            map: texture,
            transparent: true,
            opacity: 0.35,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        
        this.nebula = new THREE.Sprite(mat);
        this.nebula.scale.set(80, 50, 1);
        this.nebula.position.set(15, 8, -120);
        this.scene.add(this.nebula);
    }

    _createEnvironmentLights() {
        const ambient = new THREE.AmbientLight(0x1a1040, 0.5);
        this.scene.add(ambient);
        
        const dirLight = new THREE.DirectionalLight(0xa78bfa, 0.8);
        dirLight.position.set(5, 10, 10);
        this.scene.add(dirLight);
        
        const backLight = new THREE.DirectionalLight(0x60a5fa, 0.4);
        backLight.position.set(-5, -5, -10);
        this.scene.add(backLight);
        
        const fogLight1 = new THREE.PointLight(0x7c3aed, 3, 50);
        fogLight1.position.set(-20, 10, -40);
        this.scene.add(fogLight1);
        
        const fogLight2 = new THREE.PointLight(0x60a5fa, 3, 50);
        fogLight2.position.set(20, -10, -60);
        this.scene.add(fogLight2);
    }

    spawnBurst(position, color) {
        const count = 12;
        const particles = [];
        
        for (let i = 0; i < count; i++) {
            const geo = new THREE.SphereGeometry(0.08, 4, 4);
            const mat = new THREE.MeshBasicMaterial({
                color: color,
                transparent: true,
                opacity: 1,
                blending: THREE.AdditiveBlending,
            });
            const mesh = new THREE.Mesh(geo, mat);
            mesh.position.copy(position);
            
            const velocity = new THREE.Vector3(
                (Math.random() - 0.5) * 8,
                (Math.random() - 0.5) * 8,
                (Math.random() - 0.5) * 4 + 2,
            );
            
            this.scene.add(mesh);
            particles.push({
                mesh,
                velocity,
                life: 1,
                decay: 1.5 + Math.random() * 1.5,
            });
        }
        
        this.particles.push(...particles);
    }

    update(deltaTime, audioEnergy = 0) {
        const time = performance.now() * 0.001;
        const bank = this.bankOffset;
        
        // Stars — drift forward + lateral shift on bank
        // Stars — only animate when playing
        if (this.starField && this.isPlaying) {
            const positions = this.starField.geometry.attributes.position.array;
            const lateralSpeed = bank * 6;
            
            for (let i = 0; i < positions.length; i += 3) {
                positions[i + 2] += deltaTime * 2; // slow forward drift
                positions[i] -= lateralSpeed * deltaTime;
                
                if (positions[i + 2] > 20) {
                    positions[i + 2] = -150 - Math.random() * 50;
                    positions[i] = (Math.random() - 0.5) * 100;
                    positions[i + 1] = (Math.random() - 0.5) * 60;
                }
                if (positions[i] > 55) positions[i] -= 110;
                if (positions[i] < -55) positions[i] += 110;
            }
            this.starField.geometry.attributes.position.needsUpdate = true;
        }
        if (this.starField) {
            this.starField.material.opacity = 0.5 + audioEnergy * 0.5;
        }
        
        // Speed lines — lateral shift on bank
        if (this.speedLines) {
            this.speedLines.material.opacity = audioEnergy * 0.4;
            const lateralSpeed = bank * 18;
            
            const positions = this.speedLines.geometry.attributes.position.array;
            for (let i = 0; i < positions.length; i += 6) {
                positions[i + 2] += deltaTime * 20;
                positions[i + 5] += deltaTime * 20;
                positions[i] -= lateralSpeed * deltaTime;
                positions[i + 3] -= lateralSpeed * deltaTime;
                
                if (positions[i + 2] > 10) {
                    const z = -80 - Math.random() * 40;
                    positions[i + 2] = z;
                    positions[i + 5] = z + 1.5 + audioEnergy * 3;
                    positions[i] = (Math.random() - 0.5) * 30;
                    positions[i + 1] = (Math.random() - 0.5) * 20;
                    positions[i + 3] = positions[i];
                    positions[i + 4] = positions[i + 1];
                }
            }
            this.speedLines.geometry.attributes.position.needsUpdate = true;
        }
        
        // Nebula — drifts opposite to bank (parallax landmark)
        if (this.nebula) {
            this.nebula.position.x = 15 - bank * 25;
            this.nebula.position.y = 8 + Math.sin(time * 0.1) * 2;
            this.nebula.material.rotation = time * 0.02;
        }
        
        // Update burst particles
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            p.life -= deltaTime * p.decay;
            
            if (p.life <= 0) {
                this.scene.remove(p.mesh);
                p.mesh.geometry.dispose();
                p.mesh.material.dispose();
                this.particles.splice(i, 1);
                continue;
            }
            
            p.mesh.position.add(p.velocity.clone().multiplyScalar(deltaTime));
            p.velocity.y -= deltaTime * 3;
            p.mesh.material.opacity = p.life;
            p.mesh.scale.setScalar(p.life);
        }
    }

    screenFlash(color = 0xffffff) {
        const flashGeo = new THREE.PlaneGeometry(200, 200);
        const flashMat = new THREE.MeshBasicMaterial({
            color,
            transparent: true,
            opacity: 0.3,
            side: THREE.DoubleSide,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
        });
        const flash = new THREE.Mesh(flashGeo, flashMat);
        flash.position.set(0, 0, 4);
        this.scene.add(flash);
        
        const start = performance.now();
        const fadeFlash = () => {
            const elapsed = performance.now() - start;
            const progress = elapsed / 200;
            if (progress >= 1) {
                this.scene.remove(flash);
                flashGeo.dispose();
                flashMat.dispose();
                return;
            }
            flashMat.opacity = 0.3 * (1 - progress);
            requestAnimationFrame(fadeFlash);
        };
        requestAnimationFrame(fadeFlash);
    }
}
