import * as THREE from 'https://esm.sh/three@0.160.0';
import { gsap } from 'https://esm.sh/gsap@3.12.5';
import { ScrollTrigger } from 'https://esm.sh/gsap@3.12.5/ScrollTrigger';
import { EffectComposer } from 'https://esm.sh/three@0.160.0/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'https://esm.sh/three@0.160.0/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'https://esm.sh/three@0.160.0/examples/jsm/postprocessing/UnrealBloomPass.js';

gsap.registerPlugin(ScrollTrigger);

const canvas = document.getElementById('particles-bg');
canvas.style.backgroundColor = '#000000';
canvas.style.position = 'fixed';
canvas.style.top = '0';
canvas.style.left = '0';
canvas.style.width = '100vw';
canvas.style.height = '100vh';
canvas.style.zIndex = '0';
canvas.style.pointerEvents = 'none';

let scene, camera, renderer, composer;
let stars = [], nebula, mountains = [], atmosphere;
let animationId;

let targetCameraX = 0, targetCameraY = 30, targetCameraZ = 100;
const smoothCameraPos = { x: 0, y: 30, z: 100 };
const totalSections = 2;
let locations = [];

function initThree() {
    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x000000, 0.00025);

    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 2000);
    camera.position.z = 100;
    camera.position.y = 20;

    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.5;

    composer = new EffectComposer(renderer);
    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);

    const bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.8, 0.4, 0.85);
    composer.addPass(bloomPass);

    createStarField();
    createNebula();
    createMountains();
    createAtmosphere();
    getLocation();

    handleScroll();
    animate();
}

function createStarField() {
    const starCount = 5000;
    for (let i = 0; i < 3; i++) {
        const geometry = new THREE.BufferGeometry();
        const positions = new Float32Array(starCount * 3);
        const colors = new Float32Array(starCount * 3);
        const sizes = new Float32Array(starCount);

        for (let j = 0; j < starCount; j++) {
            const radius = 200 + Math.random() * 800;
            const theta = Math.random() * Math.PI * 2;
            const phi = Math.acos(Math.random() * 2 - 1);

            positions[j * 3] = radius * Math.sin(phi) * Math.cos(theta);
            positions[j * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta);
            positions[j * 3 + 2] = radius * Math.cos(phi);

            const color = new THREE.Color();
            const colorChoice = Math.random();
            if (colorChoice < 0.7) {
                color.setHSL(0, 0, 0.8 + Math.random() * 0.2);
            } else if (colorChoice < 0.9) {
                color.setHSL(0.08, 0.5, 0.8);
            } else {
                color.setHSL(0.6, 0.5, 0.8);
            }
            colors[j * 3] = color.r;
            colors[j * 3 + 1] = color.g;
            colors[j * 3 + 2] = color.b;

            sizes[j] = Math.random() * 2 + 0.5;
        }

        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));

        const material = new THREE.ShaderMaterial({
            uniforms: { time: { value: 0 }, depth: { value: i } },
            vertexShader: `
                attribute float size; attribute vec3 color; varying vec3 vColor; uniform float time; uniform float depth;
                void main() { vColor = color; vec3 pos = position; float angle = time * 0.05 * (1.0 - depth * 0.3);
                mat2 rot = mat2(cos(angle), -sin(angle), sin(angle), cos(angle)); pos.xy = rot * pos.xy;
                vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0); gl_PointSize = size * (300.0 / -mvPosition.z); gl_Position = projectionMatrix * mvPosition; }
            `,
            fragmentShader: `
                varying vec3 vColor;
                void main() { float dist = length(gl_PointCoord - vec2(0.5)); if (dist > 0.5) discard;
                float opacity = 1.0 - smoothstep(0.0, 0.5, dist); gl_FragColor = vec4(vColor, opacity); }
            `,
            transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
        });

        const starMesh = new THREE.Points(geometry, material);
        scene.add(starMesh);
        stars.push(starMesh);
    }
}

function createNebula() {
    const geometry = new THREE.PlaneGeometry(8000, 4000, 100, 100);
    const material = new THREE.ShaderMaterial({
        uniforms: {
            time: { value: 0 }, color1: { value: new THREE.Color(0x0033ff) }, color2: { value: new THREE.Color(0xff0066) }, opacity: { value: 0.3 }
        },
        vertexShader: `
            varying vec2 vUv; varying float vElevation; uniform float time;
            void main() { vUv = uv; vec3 pos = position; float elevation = sin(pos.x * 0.01 + time) * cos(pos.y * 0.01 + time) * 20.0;
            pos.z += elevation; vElevation = elevation; gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0); }
        `,
        fragmentShader: `
            uniform vec3 color1; uniform vec3 color2; uniform float opacity; uniform float time; varying vec2 vUv; varying float vElevation;
            void main() { float mixFactor = sin(vUv.x * 10.0 + time) * cos(vUv.y * 10.0 + time); vec3 color = mix(color1, color2, mixFactor * 0.5 + 0.5);
            float alpha = opacity * (1.0 - length(vUv - 0.5) * 2.0); alpha *= 1.0 + vElevation * 0.01; gl_FragColor = vec4(color, alpha); }
        `,
        transparent: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false
    });
    nebula = new THREE.Mesh(geometry, material);
    nebula.position.z = -1050;
    scene.add(nebula);
}

function createMountains() {
    const layers = [
        { distance: -50, height: 60, color: 0x1a1a2e, opacity: 1 },
        { distance: -100, height: 80, color: 0x16213e, opacity: 0.8 },
        { distance: -150, height: 100, color: 0x0f3460, opacity: 0.6 },
        { distance: -200, height: 120, color: 0x0a4668, opacity: 0.4 }
    ];

    layers.forEach((layer, index) => {
        const points = [];
        const segments = 50;
        for (let i = 0; i <= segments; i++) {
            const x = (i / segments - 0.5) * 1000;
            const y = Math.sin(i * 0.1) * layer.height + Math.sin(i * 0.05) * layer.height * 0.5 + Math.random() * layer.height * 0.2 - 100;
            points.push(new THREE.Vector2(x, y));
        }
        points.push(new THREE.Vector2(5000, -300));
        points.push(new THREE.Vector2(-5000, -300));

        const shape = new THREE.Shape(points);
        const geometry = new THREE.ShapeGeometry(shape);
        const material = new THREE.MeshBasicMaterial({ color: layer.color, transparent: true, opacity: layer.opacity, side: THREE.DoubleSide });

        const mountain = new THREE.Mesh(geometry, material);
        mountain.position.z = layer.distance;
        mountain.position.y = layer.distance;
        mountain.userData = { baseZ: layer.distance, index };
        scene.add(mountain);
        mountains.push(mountain);
    });
}

function createAtmosphere() {
    const geometry = new THREE.SphereGeometry(600, 32, 32);
    const material = new THREE.ShaderMaterial({
        uniforms: { time: { value: 0 } },
        vertexShader: `
            varying vec3 vNormal; varying vec3 vPosition;
            void main() { vNormal = normalize(normalMatrix * normal); vPosition = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
        `,
        fragmentShader: `
            varying vec3 vNormal; varying vec3 vPosition; uniform float time;
            void main() { float intensity = pow(0.7 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 2.0); vec3 atmosphere = vec3(0.3, 0.6, 1.0) * intensity;
            float pulse = sin(time * 2.0) * 0.1 + 0.9; atmosphere *= pulse; gl_FragColor = vec4(atmosphere, intensity * 0.25); }
        `,
        side: THREE.BackSide, blending: THREE.AdditiveBlending, transparent: true
    });
    atmosphere = new THREE.Mesh(geometry, material);
    scene.add(atmosphere);
}

function getLocation() {
    mountains.forEach((mountain, i) => { locations[i] = mountain.position.z; });
}

function animate() {
    animationId = requestAnimationFrame(animate);
    const time = Date.now() * 0.001;

    stars.forEach((starField) => { if (starField.material.uniforms) starField.material.uniforms.time.value = time; });
    if (nebula && nebula.material.uniforms) nebula.material.uniforms.time.value = time * 0.5;

    if (camera) {
        const smoothingFactor = 0.05;
        smoothCameraPos.x += (targetCameraX - smoothCameraPos.x) * smoothingFactor;
        smoothCameraPos.y += (targetCameraY - smoothCameraPos.y) * smoothingFactor;
        smoothCameraPos.z += (targetCameraZ - smoothCameraPos.z) * smoothingFactor;

        const floatX = Math.sin(time * 0.1) * 2;
        const floatY = Math.cos(time * 0.15) * 1;

        camera.position.x = smoothCameraPos.x + floatX;
        camera.position.y = smoothCameraPos.y + floatY;
        camera.position.z = smoothCameraPos.z;
        camera.lookAt(0, 10, -600);
    }

    mountains.forEach((mountain, i) => {
        const parallaxFactor = 1 + i * 0.5;
        mountain.position.x = Math.sin(time * 0.1) * 2 * parallaxFactor;
        mountain.position.y = 50 + (Math.cos(time * 0.15) * 1 * parallaxFactor);
    });

    if (composer) composer.render();
}

function handleResize() {
    if (camera && renderer && composer) {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
        composer.setSize(window.innerWidth, window.innerHeight);
    }
}
window.addEventListener('resize', handleResize);

function handleScroll() {
    const scrollY = window.scrollY;
    // Fallback to 1 if the document is unscrollable to prevent divide by zero
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const progress = Math.min(scrollY / maxScroll, 1);

    // Simulate scroll sections matching original react behaviour
    const newSection = Math.floor(progress * totalSections);
    const totalProgress = progress * totalSections;
    const sectionProgress = totalProgress % 1;

    // Camera waypoints for 'Horizon', 'Cosmos', 'Infinity'
    const cameraPositions = [
        { x: 0, y: 30, z: 300 },
        { x: 0, y: 40, z: -50 },
        { x: 0, y: 50, z: -700 }
    ];

    const currentPos = cameraPositions[Math.min(newSection, cameraPositions.length - 1)];
    const nextPos = cameraPositions[Math.min(newSection + 1, cameraPositions.length - 1)];

    // Calculate scroll target for Camera interpolation
    targetCameraX = currentPos.x + (nextPos.x - currentPos.x) * sectionProgress;
    targetCameraY = currentPos.y + (nextPos.y - currentPos.y) * sectionProgress;
    targetCameraZ = currentPos.z + (nextPos.z - currentPos.z) * sectionProgress;

    mountains.forEach((mountain, i) => {
        const speed = 1 + i * 0.9;
        const targetZ = mountain.userData.baseZ + scrollY * speed * 0.5;
        if (nebula) {
            nebula.position.z = (targetZ + progress * speed * 0.01) - 100;
        }

        mountain.userData.targetZ = targetZ;
        if (progress > 0.7) {
            mountain.position.z = 600000;
        }
        if (progress < 0.7 && locations.length > i) {
            mountain.position.z = locations[i];
        }
    });

    if (nebula && mountains[3]) {
        nebula.position.z = mountains[3].position.z;
    }
}
window.addEventListener('scroll', handleScroll);

// Initialize everything on load
initThree();

// --- AI Chat Image Generation Effect ---
document.addEventListener("DOMContentLoaded", () => {
    const statusText = document.getElementById("profile-gen-status");
    const maskOverlay = document.getElementById("profile-gen-mask");

    let progress = 0;
    let loadingState = "starting"; // starting, generating, completed
    const duration = 8000;

    // Add shimmering text class initially
    statusText.classList.add("animating");

    const startingTimeout = setTimeout(() => {
        loadingState = "generating";
        statusText.textContent = "Creating image. May take a moment.";

        const startTime = Date.now();
        const interval = setInterval(() => {
            const elapsedTime = Date.now() - startTime;
            progress = Math.min(100, (elapsedTime / duration) * 100);

            // Update the mask clip path and gradient
            maskOverlay.style.clipPath = `polygon(0 ${progress}%, 100% ${progress}%, 100% 100%, 0 100%)`;

            if (progress === 0) {
                maskOverlay.style.maskImage = "linear-gradient(to bottom, black -5%, black 100%)";
                maskOverlay.style.webkitMaskImage = "linear-gradient(to bottom, black -5%, black 100%)";
            } else {
                maskOverlay.style.maskImage = `linear-gradient(to bottom, transparent ${progress - 5}%, transparent ${progress}%, black ${progress + 5}%)`;
                maskOverlay.style.webkitMaskImage = `linear-gradient(to bottom, transparent ${progress - 5}%, transparent ${progress}%, black ${progress + 5}%)`;
            }

            if (progress >= 100) {
                clearInterval(interval);
                loadingState = "completed";
                statusText.textContent = "Image created.";
                statusText.classList.remove("animating");

                maskOverlay.style.opacity = "0";
                setTimeout(() => {
                    maskOverlay.style.display = "none";
                }, 500);
            }
        }, 16);
    }, 800);
});

// ==========================================
// Vanilla JS CommitsGrid Implementation
// Ported from Shadcn React Component
// ==========================================

const letterPatterns = {
    A: [1, 2, 3, 50, 100, 150, 200, 250, 300, 54, 104, 154, 204, 254, 304, 151, 152, 153],
    B: [0, 1, 2, 3, 4, 50, 100, 150, 151, 200, 250, 300, 301, 302, 303, 304, 54, 104, 152, 153, 204, 254, 303],
    C: [0, 1, 2, 3, 4, 50, 100, 150, 200, 250, 300, 301, 302, 303, 304],
    D: [0, 1, 2, 3, 50, 100, 150, 200, 250, 300, 301, 302, 54, 104, 154, 204, 254, 303],
    E: [0, 1, 2, 3, 4, 50, 100, 150, 200, 250, 300, 301, 302, 303, 304, 151, 152],
    F: [0, 1, 2, 3, 4, 50, 100, 150, 200, 250, 300, 151, 152, 153],
    G: [0, 1, 2, 3, 4, 50, 100, 150, 200, 250, 300, 301, 302, 303, 153, 204, 154, 304, 254],
    H: [0, 50, 100, 150, 200, 250, 300, 151, 152, 153, 4, 54, 104, 154, 204, 254, 304],
    I: [0, 1, 2, 3, 4, 52, 102, 152, 202, 252, 300, 301, 302, 303, 304],
    J: [0, 1, 2, 3, 4, 52, 102, 152, 202, 250, 252, 302, 300, 301],
    K: [0, 4, 50, 100, 150, 200, 250, 300, 151, 152, 103, 54, 203, 254, 304],
    L: [0, 50, 100, 150, 200, 250, 300, 301, 302, 303, 304],
    M: [0, 50, 100, 150, 200, 250, 300, 51, 102, 53, 4, 54, 104, 154, 204, 254, 304],
    N: [0, 50, 100, 150, 200, 250, 300, 51, 102, 153, 204, 4, 54, 104, 154, 204, 254, 304],
    O: [1, 2, 3, 50, 100, 150, 200, 250, 301, 302, 303, 54, 104, 154, 204, 254],
    P: [0, 50, 100, 150, 200, 250, 300, 1, 2, 3, 54, 104, 151, 152, 153],
    Q: [1, 2, 3, 50, 100, 150, 200, 250, 301, 302, 54, 104, 154, 204, 202, 253, 304],
    R: [0, 50, 100, 150, 200, 250, 300, 1, 2, 3, 54, 104, 151, 152, 153, 204, 254, 304],
    S: [1, 2, 3, 4, 50, 100, 151, 152, 153, 204, 254, 300, 301, 302, 303],
    T: [0, 1, 2, 3, 4, 52, 102, 152, 202, 252, 302],
    U: [0, 50, 100, 150, 200, 250, 301, 302, 303, 4, 54, 104, 154, 204, 254],
    V: [0, 50, 100, 150, 200, 251, 302, 4, 54, 104, 154, 204, 253],
    W: [0, 50, 100, 150, 200, 250, 301, 152, 202, 252, 4, 54, 104, 154, 204, 254, 303],
    X: [0, 50, 203, 254, 304, 4, 54, 152, 101, 103, 201, 250, 300],
    Y: [0, 50, 101, 152, 202, 252, 302, 4, 54, 103],
    Z: [0, 1, 2, 3, 4, 54, 103, 152, 201, 250, 300, 301, 302, 303, 304],
    "0": [1, 2, 3, 50, 100, 150, 200, 250, 301, 302, 303, 54, 104, 154, 204, 254],
    "1": [1, 52, 102, 152, 202, 252, 302, 0, 2, 300, 301, 302, 303, 304],
    "2": [0, 1, 2, 3, 54, 104, 152, 153, 201, 250, 300, 301, 302, 303, 304],
    "3": [0, 1, 2, 3, 54, 104, 152, 153, 204, 254, 300, 301, 302, 303],
    "4": [0, 50, 100, 150, 4, 54, 104, 151, 152, 153, 154, 204, 254, 304],
    "5": [0, 1, 2, 3, 4, 50, 100, 151, 152, 153, 204, 254, 300, 301, 302, 303],
    "6": [1, 2, 3, 50, 100, 150, 151, 152, 153, 200, 250, 301, 302, 204, 254, 303],
    "7": [0, 1, 2, 3, 4, 54, 103, 152, 201, 250, 300],
    "8": [1, 2, 3, 50, 100, 151, 152, 153, 200, 250, 301, 302, 303, 54, 104, 204, 254],
    "9": [1, 2, 3, 50, 100, 151, 152, 153, 154, 204, 254, 304, 54, 104],
    " ": [],
    ".": [302],
    "\"": [0, 2, 50, 52],
    "-": [151, 152, 153]
};

function cleanString(str) {
    const upperStr = str.toUpperCase();
    const withoutAccents = upperStr.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const allowedChars = Object.keys(letterPatterns);
    return withoutAccents.split("").filter(char => allowedChars.includes(char)).join("");
}

function generateHighlightedCells(text) {
    const cleanedText = cleanString(text);
    const width = Math.max(cleanedText.length * 6, 6) + 1;
    let currentPosition = 1;
    const highlightedCells = [];

    cleanedText.toUpperCase().split("").forEach(char => {
        if (letterPatterns[char]) {
            const pattern = letterPatterns[char].map(pos => {
                const row = Math.floor(pos / 50);
                const col = pos % 50;
                return (row + 1) * width + col + currentPosition;
            });
            highlightedCells.push(...pattern);
        }
        currentPosition += 6;
    });

    return {
        cells: highlightedCells,
        width,
        height: 9,
    };
}

const commitColors = ["#0e4429", "#006d32", "#26a641", "#39d353"];
const getRandColor = () => commitColors[Math.floor(Math.random() * commitColors.length)];
const getRandDelay = () => `${(Math.random() * 0.6).toFixed(1)}s`;
const getRandFlash = () => +(Math.random() < 0.3);

function renderCommitsGrid(containerId, text, addlClass = "") {
    const container = document.getElementById(containerId);
    if (!container) return;

    const { cells, width, height } = generateHighlightedCells(text);

    // Create the grid section
    const section = document.createElement("section");
    section.className = `commits-grid-box ${addlClass}`;
    section.style.gridTemplateColumns = `repeat(${width}, minmax(0, 1fr))`;
    section.style.gridTemplateRows = `repeat(${height}, minmax(0, 1fr))`;

    const totalCells = width * height;

    for (let index = 0; index < totalCells; index++) {
        const isHighlighted = cells.includes(index);
        const shouldFlash = !isHighlighted && getRandFlash();

        const cell = document.createElement("div");
        cell.className = "commits-cell";

        if (isHighlighted) {
            cell.classList.add("animate-highlight");
        } else if (shouldFlash) {
            cell.classList.add("animate-flash");
        } else {
            cell.classList.add("bg-card");
        }

        cell.style.animationDelay = getRandDelay();
        cell.style.setProperty("--highlight", getRandColor());

        section.appendChild(cell);
    }

    container.appendChild(section);
}

// Render the elements immediately
document.addEventListener('DOMContentLoaded', () => {
    // 1. Commits Grid
    renderCommitsGrid("commits-grid-name", "Shriyanshu Dash", "cg-h1");

    // 2. Glassmorphism Profile Card Clock
    const timeDisplay = document.getElementById("local-time");
    function updateClock() {
        if (!timeDisplay) return;
        const now = new Date();
        const h = now.getHours();
        const m = now.getMinutes().toString().padStart(2, "0");
        const hour12 = ((h + 11) % 12) + 1;
        const ampm = h >= 12 ? "PM" : "AM";
        timeDisplay.textContent = `${hour12}:${m}${ampm}`;
    }
    updateClock(); // Initial paint
    setInterval(updateClock, 60000); // Update every minute

    // 3. Copy Email Interaction
    const copyBtn = document.getElementById("copy-email-btn");
    const copyBtnText = document.getElementById("copy-btn-text");
    const emailToCopy = "contactshriyanshudash@gmail.com";

    if (copyBtn && copyBtnText) {
        copyBtn.addEventListener("click", async (e) => {
            e.preventDefault();
            try {
                await navigator.clipboard.writeText(emailToCopy);
                copyBtnText.textContent = "Copied";
                setTimeout(() => {
                    copyBtnText.textContent = "Copy Email";
                }, 1500);
            } catch (err) {
                console.error("Failed to copy text: ", err);
            }
        });
    }

    // 4. Hover Border Gradient for Profile Picture
    const hoverBg = document.getElementById("hover-gradient-bg");
    const profileContainer = document.getElementById("profile-container");

    if (hoverBg && profileContainer) {
        const directions = ["TOP", "RIGHT", "BOTTOM", "LEFT"]; // Clockwise rotation
        const movingMap = {
            TOP: "radial-gradient(20.7% 50% at 50% 0%, hsl(0, 0%, 100%) 0%, rgba(255, 255, 255, 0) 100%)",
            LEFT: "radial-gradient(16.6% 43.1% at 0% 50%, hsl(0, 0%, 100%) 0%, rgba(255, 255, 255, 0) 100%)",
            BOTTOM: "radial-gradient(20.7% 50% at 50% 100%, hsl(0, 0%, 100%) 0%, rgba(255, 255, 255, 0) 100%)",
            RIGHT: "radial-gradient(16.2% 41.199999999999996% at 100% 50%, hsl(0, 0%, 100%) 0%, rgba(255, 255, 255, 0) 100%)",
        };
        const highlight = "radial-gradient(75% 181.15942028985506% at 50% 50%, #3275F8 0%, rgba(255, 255, 255, 0) 100%)";

        let currentIndex = 0;
        let isHovered = false;

        function updateGradientPosition() {
            if (!isHovered) {
                currentIndex = (currentIndex + 1) % directions.length;
                const dir = directions[currentIndex];
                hoverBg.style.background = movingMap[dir];
            }
        }

        hoverBg.style.background = movingMap.TOP;
        setInterval(updateGradientPosition, 1000);

        profileContainer.addEventListener("mouseenter", () => {
            isHovered = true;
            const dir = directions[currentIndex];
            hoverBg.style.background = `${movingMap[dir]}, ${highlight}`;
        });

        profileContainer.addEventListener("mouseleave", () => {
            isHovered = false;
            const dir = directions[currentIndex];
            hoverBg.style.background = movingMap[dir];
        });
    }
});
