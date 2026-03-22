// ===== World Manager =====
// Generates flight path from music, places environment objects in scene
// The "rig" follows this path — world objects are static in scene root

import * as THREE from 'three';

export class WorldManager {
    constructor(scene) {
        this.scene = scene;
        
        // Flight path
        this.flightPath = null;
        this.pathLength = 0;
        
        // Environment meshes (for cleanup)
        this.envObjects = [];
        // Debug path objects (separate for toggle)
        this.debugObjects = [];
        this.debugVisible = false;
        
        // Smoothed orientation for camera
        this.smoothQuat = new THREE.Quaternion();
    }

    generate(duration) {
        this._clearEnvironment();
        
        const numPoints = 20 + Math.floor(Math.random() * 10);
        const points = [];
        const totalZ = duration * 15;
        
        let x = 0, y = 0;
        for (let i = 0; i < numPoints; i++) {
            const t = i / (numPoints - 1);
            const z = -t * totalZ;
            
            if (i > 0) {
                const turn = 25 + Math.random() * 25;
                x += (Math.random() - 0.5) * turn;
                y += (Math.random() - 0.5) * turn * 0.5;
                x = Math.max(-120, Math.min(120, x));
                y = Math.max(-60, Math.min(60, y));
            }
            points.push(new THREE.Vector3(x, y, z));
        }
        
        this.flightPath = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.3);
        this.pathLength = totalZ;
        
        console.log(`[World] Path: ${numPoints} pts, ${totalZ.toFixed(0)} units, x-range: ${Math.min(...points.map(p=>p.x)).toFixed(1)} to ${Math.max(...points.map(p=>p.x)).toFixed(1)}`);
        
        this._generateAsteroids();
        this._generateNebulae();
        this._generateLandmark();
        this._generateMilkyWay();
        this._generateWorldStars();
        this._generateDebugPath();
        
        console.log(`[World] Created ${this.envObjects.length} environment objects`);
    }

    _clearEnvironment() {
        for (const obj of this.envObjects) {
            this.scene.remove(obj);
            if (obj.geometry) obj.geometry.dispose();
            if (obj.material) {
                if (obj.material.map) obj.material.map.dispose();
                obj.material.dispose();
            }
        }
        this.envObjects = [];
    }

    _addEnvObject(mesh) {
        this.scene.add(mesh);
        this.envObjects.push(mesh);
    }

    _generateAsteroids() {
        if (!this.flightPath) return;
        
        const clusterCount = 8 + Math.floor(Math.random() * 5);
        for (let c = 0; c < clusterCount; c++) {
            const t = 0.05 + Math.random() * 0.9;
            const pathPos = this.flightPath.getPoint(t);
            const rockCount = 4 + Math.floor(Math.random() * 6);
            
            for (let r = 0; r < rockCount; r++) {
                const size = 0.3 + Math.random() * 1.5;
                const geo = new THREE.IcosahedronGeometry(size, 0);
                const positions = geo.attributes.position.array;
                for (let i = 0; i < positions.length; i++) {
                    positions[i] += (Math.random() - 0.5) * size * 0.3;
                }
                geo.computeVertexNormals();
                
                const b = 0.12 + Math.random() * 0.18;
                const mat = new THREE.MeshStandardMaterial({
                    color: new THREE.Color(b, b * 0.9, b * 0.8),
                    roughness: 0.9, metalness: 0.1, flatShading: true,
                });
                
                const mesh = new THREE.Mesh(geo, mat);
                const dist = 6 + Math.random() * 12;
                const angle = Math.random() * Math.PI * 2;
                mesh.position.set(
                    pathPos.x + Math.cos(angle) * dist,
                    pathPos.y + Math.sin(angle) * dist * 0.6,
                    pathPos.z + (Math.random() - 0.5) * 15
                );
                mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
                mesh.userData.spin = {
                    x: (Math.random() - 0.5) * 0.3,
                    y: (Math.random() - 0.5) * 0.3,
                    z: (Math.random() - 0.5) * 0.2,
                };
                this._addEnvObject(mesh);
            }
        }
    }

    _generateNebulae() {
        if (!this.flightPath) return;
        const count = 4 + Math.floor(Math.random() * 3);
        
        for (let i = 0; i < count; i++) {
            const t = 0.1 + (i / count) * 0.8;
            const pathPos = this.flightPath.getPoint(t);
            
            const canvas = document.createElement('canvas');
            canvas.width = 128; canvas.height = 128;
            const ctx = canvas.getContext('2d');
            const hue1 = Math.random() > 0.5 ? '124, 58, 237' : '96, 165, 250';
            const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
            gradient.addColorStop(0, `rgba(${hue1}, 0.35)`);
            gradient.addColorStop(0.5, `rgba(${hue1}, 0.1)`);
            gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = gradient;
            ctx.fillRect(0, 0, 128, 128);
            
            const texture = new THREE.CanvasTexture(canvas);
            const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
                map: texture, transparent: true, opacity: 0.3,
                blending: THREE.AdditiveBlending, depthWrite: false,
            }));
            const scale = 30 + Math.random() * 40;
            sprite.scale.set(scale, scale * 0.7, 1);
            const side = (Math.random() > 0.5 ? 1 : -1) * (18 + Math.random() * 15);
            sprite.position.set(pathPos.x + side, pathPos.y + (Math.random() - 0.5) * 10, pathPos.z);
            this._addEnvObject(sprite);
        }
    }

    _generateLandmark() {
        if (!this.flightPath) return;
        const t = 0.3 + Math.random() * 0.4;
        const pathPos = this.flightPath.getPoint(t);
        
        const planetSize = 8 + Math.random() * 6;
        const geo = new THREE.SphereGeometry(planetSize, 24, 16);
        const colors = new Float32Array(geo.attributes.position.count * 3);
        const pos = geo.attributes.position.array;
        for (let i = 0; i < geo.attributes.position.count; i++) {
            const ny = pos[i * 3 + 1] / planetSize;
            const t2 = (ny + 1) * 0.5;
            colors[i * 3] = 0.08 + t2 * 0.15;
            colors[i * 3 + 1] = 0.05 + t2 * 0.08;
            colors[i * 3 + 2] = 0.15 + t2 * 0.25;
        }
        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        
        const planet = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
            vertexColors: true, roughness: 0.7, metalness: 0.2,
        }));
        const side = (Math.random() > 0.5 ? 1 : -1);
        planet.position.set(
            pathPos.x + side * (15 + planetSize),
            pathPos.y + (Math.random() - 0.5) * 5,
            pathPos.z
        );
        planet.userData.spin = { x: 0, y: 0.02, z: 0 };
        this._addEnvObject(planet);
        
        // Atmosphere glow
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({
            color: 0x7c3aed, transparent: true, opacity: 0.12,
            blending: THREE.AdditiveBlending,
        }));
        glow.scale.setScalar(planetSize * 2.5);
        glow.position.copy(planet.position);
        this._addEnvObject(glow);
    }

    _generateMilkyWay() {
        if (!this.flightPath) return;
        
        // Create a band of haze sprites along ~50% of the path
        // Acts as an always-visible orientation reference
        const spriteCount = 10;
        const side = (Math.random() > 0.5 ? 1 : -1); // consistent side
        const bandOffset = 25; // distance from path
        
        // Procedural haze texture (shared)
        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 256;
        const ctx = canvas.getContext('2d');
        
        // Soft radial glow
        const gradient = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
        gradient.addColorStop(0, 'rgba(140, 120, 220, 0.25)');
        gradient.addColorStop(0.3, 'rgba(100, 80, 180, 0.12)');
        gradient.addColorStop(0.6, 'rgba(60, 50, 140, 0.05)');
        gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, 256, 256);
        
        // Dense star speckles
        for (let i = 0; i < 200; i++) {
            const sx = Math.random() * 256;
            const sy = Math.random() * 256;
            const dist = Math.sqrt((sx - 128) ** 2 + (sy - 128) ** 2) / 128;
            if (dist > 0.9) continue;
            const alpha = (1 - dist) * (0.3 + Math.random() * 0.5);
            ctx.fillStyle = `rgba(200, 190, 255, ${alpha * 0.15})`;
            ctx.fillRect(sx, sy, 1, 1);
        }
        
        const texture = new THREE.CanvasTexture(canvas);
        
        // Place sprites overlapping along the first 50% of path
        for (let i = 0; i < spriteCount; i++) {
            const t = 0.05 + (i / spriteCount) * 0.45; // 5% to 50%
            const pathPos = this.flightPath.getPoint(t);
            
            const mat = new THREE.SpriteMaterial({
                map: texture,
                transparent: true,
                opacity: 0.2 + Math.random() * 0.1,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
            });
            
            const sprite = new THREE.Sprite(mat);
            const scale = 40 + Math.random() * 30;
            sprite.scale.set(scale, scale * 0.4, 1); // elongated = band-like
            
            // Place to one side, with slight vertical diagonal
            sprite.position.set(
                pathPos.x + side * bandOffset + (Math.random() - 0.5) * 8,
                pathPos.y + (i / spriteCount) * 8 - 4, // diagonal rise
                pathPos.z + (Math.random() - 0.5) * 10
            );
            
            this._addEnvObject(sprite);
        }
        
        console.log(`[World] Milky Way: ${spriteCount} sprites on ${side > 0 ? 'right' : 'left'} side`);
    }

    _generateWorldStars() {
        if (!this.flightPath) return;
        
        // Static stars in world space — fly past the camera naturally
        const count = 1500;
        const geo = new THREE.BufferGeometry();
        const positions = new Float32Array(count * 3);
        const colors = new Float32Array(count * 3);
        
        for (let i = 0; i < count; i++) {
            const i3 = i * 3;
            // Sample a point along the path for Z distribution
            const t = Math.random();
            const pathPoint = this.flightPath.getPoint(t);
            
            // Spread around the path point
            positions[i3]     = pathPoint.x + (Math.random() - 0.5) * 120;
            positions[i3 + 1] = pathPoint.y + (Math.random() - 0.5) * 80;
            positions[i3 + 2] = pathPoint.z + (Math.random() - 0.5) * 30;
            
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
        }
        
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        
        const mat = new THREE.PointsMaterial({
            size: 0.4,
            vertexColors: true,
            transparent: true,
            opacity: 0.7,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            sizeAttenuation: true,
        });
        
        const stars = new THREE.Points(geo, mat);
        this._addEnvObject(stars);
        console.log(`[World] World stars: ${count} points along track`);
    }

    _generateDebugPath() {
        if (!this.flightPath) return;
        
        // === Spline line (cyan) ===
        const linePoints = [];
        const segments = 200;
        for (let i = 0; i <= segments; i++) {
            const t = i / segments;
            linePoints.push(this.flightPath.getPoint(t));
        }
        
        const lineGeo = new THREE.BufferGeometry().setFromPoints(linePoints);
        const lineMat = new THREE.LineBasicMaterial({
            color: 0x00ffff,
            transparent: true,
            opacity: 0.6,
        });
        const line = new THREE.Line(lineGeo, lineMat);
        this._addDebugObject(line);
        
        // === Tangent arrows every 5% (magenta) ===
        for (let i = 0; i <= 20; i++) {
            const t = i / 20;
            const pos = this.flightPath.getPoint(t);
            const tangent = this.flightPath.getTangent(t).normalize();
            
            const arrowLen = 30;
            const arrowEnd = new THREE.Vector3(
                pos.x + tangent.x * arrowLen,
                pos.y + tangent.y * arrowLen,
                pos.z + tangent.z * arrowLen
            );
            
            const arrowGeo = new THREE.BufferGeometry().setFromPoints([pos, arrowEnd]);
            const arrowMat = new THREE.LineBasicMaterial({
                color: 0xff00ff,
                transparent: true,
                opacity: 0.5,
            });
            this._addDebugObject(new THREE.Line(arrowGeo, arrowMat));
            
            const dot = new THREE.Mesh(
                new THREE.SphereGeometry(0.5, 6, 4),
                new THREE.MeshBasicMaterial({ color: 0xffff00 })
            );
            dot.position.copy(pos);
            this._addDebugObject(dot);
        }
        
        console.log('[World] Debug path: hidden by default, toggle with pause menu');
    }

    _addDebugObject(obj) {
        obj.visible = this.debugVisible;
        this.scene.add(obj);
        this.debugObjects.push(obj);
    }

    toggleDebugPath() {
        this.debugVisible = !this.debugVisible;
        for (const obj of this.debugObjects) {
            obj.visible = this.debugVisible;
        }
        return this.debugVisible;
    }

    // Get camera position and look-at target for current progress
    getCameraTransform(progress) {
        if (!this.flightPath) return null;
        
        const t = Math.max(0, Math.min(progress, 0.998));
        const position = this.flightPath.getPoint(t);
        const lookAhead = this.flightPath.getPoint(Math.min(t + 0.02, 0.999));
        const tangent = this.flightPath.getTangent(t).normalize();
        
        return { position, lookAhead, tangent };
    }

    // Animate spinning objects
    updateEnvironment(deltaTime) {
        for (const obj of this.envObjects) {
            if (obj.userData.spin) {
                obj.rotation.x += obj.userData.spin.x * deltaTime;
                obj.rotation.y += obj.userData.spin.y * deltaTime;
                obj.rotation.z += obj.userData.spin.z * deltaTime;
            }
        }
    }

    reset() {
        this._clearEnvironment();
        this.flightPath = null;
        this.smoothQuat.identity();
    }
}
