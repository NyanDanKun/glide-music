// ===== $1 Unistroke Recognizer + Flight Path Tricks =====
// Recognizes gestures from the player's flight path between ring hits
// Trick Sets: mission-style sequences of tricks to perform

const NUM_POINTS = 64;
const SQUARE_SIZE = 250;
const HALF_DIAGONAL = 0.5 * Math.sqrt(SQUARE_SIZE * SQUARE_SIZE + SQUARE_SIZE * SQUARE_SIZE);
const ANGLE_RANGE = Math.PI * 0.75;
const ANGLE_PRECISION = Math.PI / 90;
const PHI = 0.5 * (-1 + Math.sqrt(5));

class Point {
    constructor(x, y) {
        this.x = x;
        this.y = y;
    }
}

class Stroke {
    constructor(name, points) {
        this.name = name;
        this.points = resample(points, NUM_POINTS);
        const radians = indicativeAngle(this.points);
        this.points = rotateBy(this.points, -radians);
        this.points = scaleTo(this.points, SQUARE_SIZE);
        this.points = translateTo(this.points, new Point(0, 0));
    }
}

// ===== Helper functions =====
function resample(points, n) {
    const I = pathLength(points) / (n - 1);
    let D = 0;
    const newPoints = [points[0]];
    
    for (let i = 1; i < points.length; i++) {
        const d = distance(points[i - 1], points[i]);
        if (D + d >= I) {
            const qx = points[i - 1].x + ((I - D) / d) * (points[i].x - points[i - 1].x);
            const qy = points[i - 1].y + ((I - D) / d) * (points[i].y - points[i - 1].y);
            const q = new Point(qx, qy);
            newPoints.push(q);
            points.splice(i, 0, q);
            D = 0;
        } else {
            D += d;
        }
    }
    
    if (newPoints.length === n - 1) {
        newPoints.push(points[points.length - 1]);
    }
    
    return newPoints;
}

function indicativeAngle(points) {
    const c = centroid(points);
    return Math.atan2(c.y - points[0].y, c.x - points[0].x);
}

function rotateBy(points, radians) {
    const c = centroid(points);
    const cos = Math.cos(radians);
    const sin = Math.sin(radians);
    return points.map(p => {
        const qx = (p.x - c.x) * cos - (p.y - c.y) * sin + c.x;
        const qy = (p.x - c.x) * sin + (p.y - c.y) * cos + c.y;
        return new Point(qx, qy);
    });
}

function scaleTo(points, size) {
    const B = boundingBox(points);
    const w = Math.max(B.width, 1);
    const h = Math.max(B.height, 1);
    return points.map(p => new Point(
        p.x * (size / w),
        p.y * (size / h)
    ));
}

function translateTo(points, pt) {
    const c = centroid(points);
    return points.map(p => new Point(
        p.x + pt.x - c.x,
        p.y + pt.y - c.y
    ));
}

function distanceAtBestAngle(points, T, a, b, threshold) {
    let x1 = PHI * a + (1 - PHI) * b;
    let f1 = distanceAtAngle(points, T, x1);
    let x2 = (1 - PHI) * a + PHI * b;
    let f2 = distanceAtAngle(points, T, x2);
    
    while (Math.abs(b - a) > threshold) {
        if (f1 < f2) {
            b = x2;
            x2 = x1;
            f2 = f1;
            x1 = PHI * a + (1 - PHI) * b;
            f1 = distanceAtAngle(points, T, x1);
        } else {
            a = x1;
            x1 = x2;
            f1 = f2;
            x2 = (1 - PHI) * a + PHI * b;
            f2 = distanceAtAngle(points, T, x2);
        }
    }
    
    return Math.min(f1, f2);
}

function distanceAtAngle(points, T, radians) {
    const newPoints = rotateBy(points, radians);
    return pathDistance(newPoints, T.points);
}

function centroid(points) {
    let x = 0, y = 0;
    for (const p of points) {
        x += p.x;
        y += p.y;
    }
    return new Point(x / points.length, y / points.length);
}

function boundingBox(points) {
    let minX = Infinity, maxX = -Infinity;
    let minY = Infinity, maxY = -Infinity;
    for (const p of points) {
        minX = Math.min(minX, p.x);
        maxX = Math.max(maxX, p.x);
        minY = Math.min(minY, p.y);
        maxY = Math.max(maxY, p.y);
    }
    return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

function pathDistance(pts1, pts2) {
    let d = 0;
    const len = Math.min(pts1.length, pts2.length);
    for (let i = 0; i < len; i++) {
        d += distance(pts1[i], pts2[i]);
    }
    return d / len;
}

function pathLength(points) {
    let d = 0;
    for (let i = 1; i < points.length; i++) {
        d += distance(points[i - 1], points[i]);
    }
    return d;
}

function distance(p1, p2) {
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    return Math.sqrt(dx * dx + dy * dy);
}

// ===== Gesture Manager (flight path based) =====
export class GestureManager {
    constructor() {
        this.templates = [];
        this.flightPath = [];       // recorded player positions between ring hits
        this.lastRecognized = null;
        this.minPathPoints = 10;    // minimum points for a meaningful path
        this.minPathSpan = 0.8;     // minimum bounding box span (world units)
        
        this._initTemplates();
    }

    init(canvasElement) {
        // Canvas kept for potential future visual feedback
        this.canvas = canvasElement;
        this.ctx = canvasElement?.getContext('2d');
        this._resize();
        window.addEventListener('resize', () => this._resize());
    }

    _resize() {
        if (!this.canvas) return;
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
    }

    _initTemplates() {
        // Circle / Loop (barrel roll)
        const circlePoints = [];
        for (let i = 0; i <= 32; i++) {
            const angle = (i / 32) * Math.PI * 2;
            circlePoints.push(new Point(
                100 + Math.cos(angle) * 80,
                100 + Math.sin(angle) * 80
            ));
        }
        this.templates.push(new Stroke('circle', circlePoints));

        // S-curve / Snake (spiral)
        const sPoints = [];
        for (let i = 0; i <= 24; i++) {
            const t = i / 24;
            sPoints.push(new Point(
                100 + Math.sin(t * Math.PI * 2) * 70,
                t * 200
            ));
        }
        this.templates.push(new Stroke('s_curve', sPoints));

        // Zigzag / Z shape
        const zPoints = [
            new Point(50, 50), new Point(150, 50),
            new Point(50, 150), new Point(150, 150)
        ];
        const zInterpolated = [];
        for (let i = 0; i < zPoints.length - 1; i++) {
            for (let j = 0; j <= 8; j++) {
                const t = j / 8;
                zInterpolated.push(new Point(
                    zPoints[i].x + (zPoints[i + 1].x - zPoints[i].x) * t,
                    zPoints[i].y + (zPoints[i + 1].y - zPoints[i].y) * t
                ));
            }
        }
        this.templates.push(new Stroke('zigzag', zInterpolated));

        // V-shape (sharp turn)
        const vPoints = [];
        for (let i = 0; i <= 10; i++) {
            const t = i / 10;
            vPoints.push(new Point(50 + t * 50, t * 150));
        }
        for (let i = 0; i <= 10; i++) {
            const t = i / 10;
            vPoints.push(new Point(100 + t * 50, 150 - t * 150));
        }
        this.templates.push(new Stroke('v_shape', vPoints));
    }

    // Record player position during flight (called each frame)
    recordPosition(worldX, worldY) {
        this.flightPath.push(new Point(worldX * 100, worldY * 100)); // scale up for recognizer
    }

    // Clear flight path (call on ring hit to start new segment)
    resetPath() {
        this.flightPath = [];
    }

    // Analyze the recorded flight path for a gesture
    recognizePath() {
        if (this.flightPath.length < this.minPathPoints) {
            return null;
        }
        
        // Check if the path has enough movement (not just hovering in place)
        const bb = boundingBox(this.flightPath);
        if (bb.width < this.minPathSpan * 100 && bb.height < this.minPathSpan * 100) {
            return null; // path too small, player was just hovering
        }
        
        return this._recognize(this.flightPath);
    }

    _recognize(points) {
        const candidate = new Stroke('', points);
        let bestDistance = Infinity;
        let bestTemplate = null;
        
        for (const template of this.templates) {
            const d = distanceAtBestAngle(
                candidate.points, template,
                -ANGLE_RANGE, ANGLE_RANGE, ANGLE_PRECISION
            );
            if (d < bestDistance) {
                bestDistance = d;
                bestTemplate = template;
            }
        }
        
        const score = 1 - bestDistance / HALF_DIAGONAL;
        
        if (score > 0.45 && bestTemplate) { // slightly lower threshold for flight paths
            this.lastRecognized = {
                name: bestTemplate.name,
                score: score
            };
            return this.lastRecognized;
        }
        
        return null;
    }

    // ===== Trick info mappings =====
    static TRICK_NAMES = {
        'circle': 'Loop',
        's_curve': 'Snake',
        'zigzag': 'Zigzag',
        'v_shape': 'V-Turn',
    };

    static TRICK_ICONS = {
        'circle': '🌀',
        's_curve': '🐍',
        'zigzag': '⚡',
        'v_shape': '✌️',
    };

    static getAllTrickTypes() {
        return ['circle', 's_curve', 'zigzag', 'v_shape'];
    }

    static getTrickDisplayName(trickName) {
        const icon = GestureManager.TRICK_ICONS[trickName] || '✨';
        const name = GestureManager.TRICK_NAMES[trickName] || trickName;
        return `${icon} ${name.toUpperCase()}`;
    }
}

// ===== Trick Set Manager =====
// Generates mission-style trick sequences for a track
export class TrickSetManager {
    constructor() {
        this.sets = [];          // array of trick set arrays
        this.currentSetIdx = 0;  // which set we're on
        this.currentTrickIdx = 0; // which trick within the set
        this.completedSets = 0;
        this.totalTricks = 0;    // total individual tricks performed
        this.chainActive = false; // are we mid-chain in a set?
    }

    // Generate trick sets for a track
    generate(trackDuration) {
        this.sets = [];
        this.currentSetIdx = 0;
        this.currentTrickIdx = 0;
        this.completedSets = 0;
        this.totalTricks = 0;
        this.chainActive = false;
        
        const trickTypes = GestureManager.getAllTrickTypes();
        
        // Number of sets scales with track length (3-6)
        const numSets = Math.max(3, Math.min(6, Math.floor(trackDuration / 30)));
        
        for (let i = 0; i < numSets; i++) {
            // Each set has 3-5 tricks
            const setLength = 3 + Math.floor(Math.random() * 3);
            const set = [];
            
            for (let j = 0; j < setLength; j++) {
                // Pick random trick, but avoid 3+ in a row of same type
                let trick;
                do {
                    trick = trickTypes[Math.floor(Math.random() * trickTypes.length)];
                } while (
                    set.length >= 2 && 
                    set[set.length - 1] === trick && 
                    set[set.length - 2] === trick
                );
                set.push(trick);
            }
            
            this.sets.push(set);
        }
    }

    // Get the current expected trick (next in sequence)
    getCurrentExpected() {
        if (this.currentSetIdx >= this.sets.length) return null;
        const set = this.sets[this.currentSetIdx];
        if (this.currentTrickIdx >= set.length) return null;
        return set[this.currentTrickIdx];
    }

    // Get current set info
    getCurrentSetInfo() {
        if (this.currentSetIdx >= this.sets.length) {
            return { done: true, setNum: this.sets.length, totalSets: this.sets.length };
        }
        return {
            done: false,
            setNum: this.currentSetIdx + 1,
            totalSets: this.sets.length,
            tricks: this.sets[this.currentSetIdx],
            currentTrickIdx: this.currentTrickIdx,
            nextTrick: this.getCurrentExpected(),
        };
    }

    // Report a performed trick — returns result object
    reportTrick(trickName) {
        this.totalTricks++;
        const expected = this.getCurrentExpected();
        
        if (!expected) {
            // All sets complete, bonus tricks
            return { type: 'bonus', trickName };
        }
        
        if (trickName === expected) {
            // Correct trick in sequence!
            this.currentTrickIdx++;
            this.chainActive = true;
            
            const set = this.sets[this.currentSetIdx];
            if (this.currentTrickIdx >= set.length) {
                // Set complete!
                this.completedSets++;
                this.currentSetIdx++;
                this.currentTrickIdx = 0;
                this.chainActive = false;
                return { type: 'set_complete', trickName, setNum: this.completedSets };
            }
            
            return { type: 'chain', trickName, progress: this.currentTrickIdx, total: set.length };
        } else {
            // Wrong trick — reset current set progress
            if (this.chainActive) {
                this.currentTrickIdx = 0;
                this.chainActive = false;
                return { type: 'chain_broken', trickName, expected };
            }
            
            return { type: 'wrong', trickName, expected };
        }
    }

    // Get score multiplier based on completed sets
    getMultiplier() {
        return 1 + this.completedSets * 0.2;
    }

    reset() {
        this.sets = [];
        this.currentSetIdx = 0;
        this.currentTrickIdx = 0;
        this.completedSets = 0;
        this.totalTricks = 0;
        this.chainActive = false;
    }
}
