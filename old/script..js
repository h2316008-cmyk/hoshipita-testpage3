
/**
 * 天球観測シミュレーター - 完全版（省略なし）
 */

// --- 1. Three.js 基本設定 ---
const canvas = document.querySelector('#main');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearColor(0x00081a, 1); 
renderer.autoClear = false;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(0, 1.6, 0.1); 

const controls = new THREE.OrbitControls(camera, renderer.domElement);
controls.target.set(0, 1.6, 0);
controls.rotateSpeed = -1.0; 
controls.enableDamping = true;
controls.enableZoom = false;

// --- 2. 状態管理 ---
let isSensorMode = false; 
let isMicrobitConnected = false;
let rot = { x: Math.PI / 2, y: 0 }; 
let lerpRot = { x: Math.PI / 2, y: 0 }; 
const lerpFactor = 0.03; // ブレ防止のための補間係数
let stateA = 0, stateB = 0;

// モード切替ボタンの取得と設定
const modeBtn = document.getElementById('modeBtn');
modeBtn.addEventListener('click', () => {
    isSensorMode = !isSensorMode;
    modeBtn.innerText = isSensorMode ? "モード: センサー" : "モード: マウス";
    controls.enabled = !isSensorMode; // センサーモード時はマウス操作を無効化
});

// --- 3. リアルタイム時計機能 ---
function updateRealTimeClock() {
    const now = new Date();
    const dateEl = document.getElementById('date');
    const clockEl = document.getElementById('clock');
    if (dateEl) {
        dateEl.innerText = `${now.getFullYear()}/${now.getMonth() + 1}/${now.getDate()}`;
    }
    if (clockEl) {
        clockEl.innerText = now.toLocaleTimeString();
    }
}

// --- 4. ズーム機能 ---
window.addEventListener('wheel', (event) => {
    camera.fov += event.deltaY * 0.05;
    camera.fov = Math.max(20, Math.min(100, camera.fov));
    camera.updateProjectionMatrix();
}, { passive: true });

// --- 5. HUD (中央十字) ---
const hudScene = new THREE.Scene();
const hudCamera = new THREE.OrthographicCamera(
    -window.innerWidth/2, window.innerWidth/2, window.innerHeight/2, -window.innerHeight/2, 0, 10
);
hudCamera.position.z = 5;

const crossSize = 25;
const crosshair = new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-crossSize, 0, 0), new THREE.Vector3(crossSize, 0, 0),
        new THREE.Vector3(0, -crossSize, 0), new THREE.Vector3(0, crossSize, 0)
    ]),
    new THREE.LineBasicMaterial({ color: 0xffffff })
);
hudScene.add(crosshair);

// --- 6. 天球グリッドの作成 ---
const skyGroup = new THREE.Group();
skyGroup.position.y = 1.6; 
scene.add(skyGroup);

const sphereRadius = 1000;
const segments = 128;
const lineMat = new THREE.LineBasicMaterial({ color: 0x446688, transparent: true, opacity: 0.5 });

// 緯線の作成
for (let lat = 0; lat <= 75; lat += 15) {
    const r = sphereRadius * Math.cos(lat * Math.PI / 180);
    const y = sphereRadius * Math.sin(lat * Math.PI / 180);
    const points = [];
    for (let i = 0; i <= segments; i++) {
        const theta = (i / segments) * Math.PI * 2;
        points.push(new THREE.Vector3(r * Math.cos(theta), y, r * Math.sin(theta)));
    }
    skyGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), lineMat));
}

// 経線の作成
for (let lon = 0; lon < 360; lon += 15) {
    const points = [];
    for (let i = 0; i <= segments / 4; i++) {
        const phi = (i / (segments / 4)) * (Math.PI / 2);
        points.push(new THREE.Vector3(
            sphereRadius * Math.cos(phi) * Math.sin(lon * Math.PI / 180),
            sphereRadius * Math.sin(phi),
            sphereRadius * Math.cos(phi) * Math.cos(lon * Math.PI / 180)
        ));
    }
    skyGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), lineMat));
}

// 地面
const floor = new THREE.Mesh(
    new THREE.CircleGeometry(sphereRadius, 64),
    new THREE.MeshBasicMaterial({ color: 0x704d38, transparent: true, opacity: 0.3, side: THREE.DoubleSide })
);
floor.rotation.x = Math.PI / 2;
scene.add(floor);

// --- 7. ラベル作成と月配置関数 ---
function createTextSprite(text, color = '#00ff00', fontSize = 100) {
    const canvasLabel = document.createElement('canvas');
    const ctx = canvasLabel.getContext('2d');
    canvasLabel.width = 512; canvasLabel.height = 128;
    ctx.fillStyle = color; 
    ctx.font = `Bold ${fontSize}px sans-serif`;
    ctx.textAlign = 'center'; 
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 64);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvasLabel), transparent: true }));
    sprite.scale.set(12, 3, 1);
    return sprite;
}

const directions = [
    {n:'北', a:0}, {n:'北東', a:45}, {n:'東', a:90}, {n:'南東', a:135}, 
    {n:'南', a:180}, {n:'南西', a:225}, {n:'西', a:270}, {n:'北西', a:315}
];
directions.forEach(d => {
    const label = createTextSprite(d.n);
    const rad = (d.a - 90) * (Math.PI / 180);
    label.position.set(Math.cos(rad) * 95, 0, Math.sin(rad) * 95);
    skyGroup.add(label);
});

function placeMoon() {
    const direction = new THREE.Vector3();
    camera.getWorldDirection(direction);
    
    // 月
    const moon = new THREE.Mesh(new THREE.SphereGeometry(2, 32, 32), new THREE.MeshBasicMaterial({ color: 0xfff5aa }));
    const moonPos = direction.clone().multiplyScalar(sphereRadius - 5);
    moon.position.set(moonPos.x, moonPos.y, moonPos.z);
    skyGroup.add(moon);

    // 記録日時のテキスト（月のすぐ下）
    const now = new Date();
    const timeStr = `${now.getMonth() + 1}/${now.getDate()} ${now.getHours()}:${now.getMinutes().toString().padStart(2, '0')}`;
    const timeLabel = createTextSprite(timeStr, '#ffffff', 35);
    timeLabel.position.set(moonPos.x, moonPos.y - 4, moonPos.z);
    skyGroup.add(timeLabel);
}

// --- 8. HUD数値更新 ---
function updateHUD(phi, theta) {
    const azLabel = document.getElementById('label-azimuth');
    const elLabel = document.getElementById('label-elevation');
    if (azLabel && elLabel) {
        let el = 90 - (phi * 180 / Math.PI);
        if (el > 90) el = 180 - el;
        if (el < -90) el = -180 - el;
        let az = (theta * 180 / Math.PI + 360) % 360;
        const kanji = directions[Math.round(az / 45) % 8].n;
        azLabel.innerText = `${kanji} ${az.toFixed(1)}°`;
        elLabel.innerText = `${el.toFixed(1)}°`;
    }
}

// --- 9. micro:bit 接続ロジック ---
const UUID_ACC_SERVICE = 'e95d0753-251d-470a-a062-fa1922dfa9a8';
const UUID_ACC_DATA    = 'e95dca4b-251d-470a-a062-fa1922dfa9a8';
const UUID_MAG_SERVICE = 'e95df2d8-251d-470a-a062-fa1922dfa9a8';
const UUID_MAG_DATA    = 'e95dfb11-251d-470a-a062-fa1922dfa9a8';
const UUID_BTN_SERVICE = 'e95d9882-251d-470a-a062-fa1922dfa9a8';
const UUID_BTN_A       = 'e95dda90-251d-470a-a062-fa1922dfa9a8';
const UUID_BTN_B       = 'e95dda91-251d-470a-a062-fa1922dfa9a8';

document.getElementById('connectBtn').addEventListener('click', async () => {
    try {
        const device = await navigator.bluetooth.requestDevice({
            filters: [{ namePrefix: 'BBC micro:bit' }],
            optionalServices: [UUID_ACC_SERVICE, UUID_MAG_SERVICE, UUID_BTN_SERVICE]
        });
        const server = await device.gatt.connect();
        await new Promise(r => setTimeout(r, 2000));

        // 加速度
        const accChar = await (await server.getPrimaryService(UUID_ACC_SERVICE)).getCharacteristic(UUID_ACC_DATA);
        await accChar.startNotifications();
        accChar.addEventListener('characteristicvaluechanged', (e) => {
            const d = e.target.value;
            let ax = d.getInt16(0, true)
            let ay = d.getInt16(2, true)
            let az = d.getInt16(4, true);
            const horizontal = Math.sqrt(ax * ax + az * az);
            rot.x = Math.PI / 2 - Math.atan2(horizontal, -ay);
        });

        // 磁気
        const magChar = await (await server.getPrimaryService(UUID_MAG_SERVICE)).getCharacteristic(UUID_MAG_DATA);
        await magChar.startNotifications();
        magChar.addEventListener('characteristicvaluechanged', (e) => {
            const d = e.target.value;
            rot.y = Math.atan2(d.getInt16(0, true), d.getInt16(2, true));
        });

        // ボタン
        const btnService = await server.getPrimaryService(UUID_BTN_SERVICE);
        const charA = await btnService.getCharacteristic(UUID_BTN_A);
        const charB = await btnService.getCharacteristic(UUID_BTN_B);
        await charA.startNotifications();
        await charB.startNotifications();
        charA.addEventListener('characteristicvaluechanged', e => { 
            stateA = e.target.value.getUint8(0); 
            if(stateA && stateB) placeMoon(); 
        });
        charB.addEventListener('characteristicvaluechanged', e => { 
            stateB = e.target.value.getUint8(0); 
            if(stateA && stateB) placeMoon(); 
        });

        isMicrobitConnected = true;
        isSensorMode = true;
        modeBtn.style.display = 'inline-block';
        document.getElementById('connectBtn').style.display = 'none';
        controls.enabled = false;
    } catch (e) { alert("接続エラー: " + e); }
});

// --- 10. メインループ ---
function animate() {
    requestAnimationFrame(animate);
    updateRealTimeClock(); // 時計の更新

    if (isMicrobitConnected && isSensorMode) {
        // センサー補間移動
        lerpRot.x += (rot.x - lerpRot.x) * lerpFactor;
        let diffY = rot.y - lerpRot.y;
        if (diffY > Math.PI) diffY -= Math.PI * 2;
        if (diffY < -Math.PI) diffY += Math.PI * 2;
        lerpRot.y += diffY * lerpFactor;

        updateHUD(lerpRot.x, lerpRot.y);
        
        const target = new THREE.Vector3(
            Math.sin(lerpRot.x) * Math.sin(lerpRot.y),
            Math.cos(lerpRot.x),
            Math.sin(lerpRot.x) * Math.cos(lerpRot.y)
        ).add(new THREE.Vector3(0, 1.6, 0));
        camera.lookAt(target);
    } else {
        // マウスモード
        const dir = new THREE.Vector3();
        camera.getWorldDirection(dir);
        const phi = Math.acos(dir.y);
        const theta = Math.atan2(dir.x, dir.z);
        updateHUD(phi, theta);
        controls.update();
    }

    renderer.clear();
    renderer.render(scene, camera);
    renderer.render(hudScene, hudCamera);
}
animate();

window.addEventListener('resize', () => {
    const w = window.innerWidth, h = window.innerHeight;
    camera.aspect = w / h; camera.updateProjectionMatrix();
    hudCamera.left = -w/2; hudCamera.right = w/2;
    hudCamera.top = h/2; hudCamera.bottom = -h/2;
    hudCamera.updateProjectionMatrix();
    renderer.setSize(w, h);
});