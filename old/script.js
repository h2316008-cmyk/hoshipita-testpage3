/**
 * 天球観測シミュレーター - 垂直保持・左右反転・視点同期・保存版
 */

// HTMLの読み込み完了を待ってから実行
window.addEventListener('DOMContentLoaded', () => {

    // --- 1. Three.js 基本設定 ---
    const canvas = document.querySelector('#main');
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setClearColor(0x00081a, 1);
    renderer.autoClear = false;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 2000);
    camera.position.set(0, 1.6, 0.1);

    const controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.6, 0);
    controls.rotateSpeed = -1.0;
    controls.enableDamping = true;
    controls.enableZoom = false;

    scene.add(new THREE.AmbientLight(0x666666)); // 全体を照らす光

    // --- 2. 状態管理 ---
    let isSensorMode = false;
    let isMicrobitConnected = false;
    let rot = { x: Math.PI / 2, y: 0 };
    let lerpRot = { x: Math.PI / 2, y: 0 };
    const lerpFactor = 0.05;
    let stateA = 0, stateB = 0;
    let moonList = [];
    const sphereRadius = 1000;

    // --- 3. UI要素の取得 ---
    const connectBtn = document.getElementById('connectBtn');
    const modeBtn = document.getElementById('modeBtn');
    const dateEl = document.getElementById('date');
    const clockEl = document.getElementById('clock');
    const azLabel = document.getElementById('label-azimuth');
    const elLabel = document.getElementById('label-elevation');

    // 削除ボタンを動的に作成（HTMLにない場合のエラー防止）
    let undoBtn = document.getElementById('undoBtn');
    if (!undoBtn) {
        undoBtn = document.createElement('button');
        undoBtn.id = 'undoBtn';
        undoBtn.innerText = '最後の月を削除';
        undoBtn.style.display = 'none';
        document.getElementById('ui-container').appendChild(undoBtn);
    }

    // --- 4. モード切替（視点同期付き） ---
    modeBtn.addEventListener('click', () => {
        isSensorMode = !isSensorMode;
        modeBtn.innerText = isSensorMode ? "モード: センサー" : "モード: マウス";
        
        if (isSensorMode) {
            const dir = new THREE.Vector3();
            camera.getWorldDirection(dir);
            // 現在のカメラの向きからセンサー値を逆算
            rot.x = Math.acos(dir.y);
            rot.y = Math.atan2(dir.x, dir.z);
            lerpRot.x = rot.x;
            lerpRot.y = rot.y;
            controls.enabled = false;
        } else {
            controls.enabled = true;
        }
    });

    // --- 5. 月齢計算・保存機能 ---
    function getMoonAge(date) {
        const year = date.getFullYear();
        const month = date.getMonth() + 1;
        const day = date.getDate();
        const c = (year - 2000) % 19;
        return (((c * 11) + month + day) % 30);
    }

    function saveMoons() {
        const data = moonList.map(m => ({ pos: m.mesh.position, time: m.timeStr, age: m.age }));
        localStorage.setItem('moonData', JSON.stringify(data));
    }

    function createMoonObject(position, timeStr, age) {
        const moonGeo = new THREE.SphereGeometry(15, 32, 32); // 少し大きく
        const moonMat = new THREE.MeshLambertMaterial({ color: 0xfff5aa, emissive: 0x222211 });
        const moon = new THREE.Mesh(moonGeo, moonMat);
        moon.position.copy(position);

        const light = new THREE.DirectionalLight(0xffffff, 1.5);
        const rad = ((age / 30) * Math.PI * 2) + Math.PI;
        light.position.set(Math.sin(rad), 0, Math.cos(rad));
        moon.add(light);
        skyGroup.add(moon);

        const label = createTextSprite(`${timeStr} (月齢:${age.toFixed(1)})`, '#ffffff', 40);
        label.position.set(position.x, position.y - 30, position.z);
        skyGroup.add(label);

        moonList.push({ mesh: moon, label: label, timeStr: timeStr, age: age });
    }

    function placeMoon() {
        const direction = new THREE.Vector3();
        camera.getWorldDirection(direction);
        const moonPos = direction.clone().multiplyScalar(sphereRadius - 50);
        const now = new Date();
        const timeStr = `${now.getMonth() + 1}/${now.getDate()} ${now.getHours()}:${now.getMinutes().toString().padStart(2, '0')}`;
        const age = getMoonAge(now);
        createMoonObject(moonPos, timeStr, age);
        saveMoons();
        undoBtn.style.display = 'inline-block';
    }

    undoBtn.addEventListener('click', () => {
        if (moonList.length > 0) {
            const lastMoon = moonList.pop();
            skyGroup.remove(lastMoon.mesh);
            skyGroup.remove(lastMoon.label);
            saveMoons();
        }
        if (moonList.length === 0) undoBtn.style.display = 'none';
    });

    // --- 6. micro:bit 接続 (垂直持ち・左右反転修正) ---
    connectBtn.addEventListener('click', async () => {
        try {
            const device = await navigator.bluetooth.requestDevice({
                filters: [{ namePrefix: 'BBC micro:bit' }],
                optionalServices: [
                    'e95d0753-251d-470a-a062-fa1922dfa9a8', // 加速度
                    'e95df2d8-251d-470a-a062-fa1922dfa9a8', // 磁気
                    'e95d9882-251d-470a-a062-fa1922dfa9a8'  // ボタン
                ]
            });
            const server = await device.gatt.connect();
            isMicrobitConnected = true;
            isSensorMode = true;
            modeBtn.style.display = 'inline-block';
            connectBtn.style.display = 'none';

            // 加速度：垂直に立てた状態(-ay)を基準にする
            const accChar = await (await server.getPrimaryService('e95d0753-251d-470a-a062-fa1922dfa9a8')).getCharacteristic('e95dca4b-251d-470a-a062-fa1922dfa9a8');
            await accChar.startNotifications();
            accChar.addEventListener('characteristicvaluechanged', (e) => {
                const d = e.target.value;
                let ax = d.getInt16(0, true), ay = d.getInt16(2, true), az = d.getInt16(4, true);
                rot.x = Math.atan2(Math.sqrt(ax * ax + az * az), -ay);
            });

            // 磁気：垂直持ち(-mx, mz)で左右回転を一致させる
            const magChar = await (await server.getPrimaryService('e95df2d8-251d-470a-a062-fa1922dfa9a8')).getCharacteristic('e95dfb11-251d-470a-a062-fa1922dfa9a8');
            await magChar.startNotifications();
            magChar.addEventListener('characteristicvaluechanged', (e) => {
                const d = e.target.value;
                rot.y = Math.atan2(-d.getInt16(0, true), d.getInt16(4, true)); 
            });

            const btnSrv = await server.getPrimaryService('e95d9882-251d-470a-a062-fa1922dfa9a8');
            const charA = await btnSrv.getCharacteristic('e95dda90-251d-470a-a062-fa1922dfa9a8');
            const charB = await btnSrv.getCharacteristic('e95dda91-251d-470a-a062-fa1922dfa9a8');
            await charA.startNotifications(); await charB.startNotifications();
            charA.addEventListener('characteristicvaluechanged', e => { stateA = e.target.value.getUint8(0); if(stateA && stateB) placeMoon(); });
            charB.addEventListener('characteristicvaluechanged', e => { stateB = e.target.value.getUint8(0); if(stateA && stateB) placeMoon(); });
        } catch (e) { alert("接続に失敗しました: " + e); }
    });

    // --- 7. 天球・グリッド・ラベル ---
    const skyGroup = new THREE.Group();
    skyGroup.position.y = 1.6;
    scene.add(skyGroup);

    function createTextSprite(text, color = '#00ff00', fontSize = 60) {
        const canvasLabel = document.createElement('canvas');
        const ctx = canvasLabel.getContext('2d');
        canvasLabel.width = 512; canvasLabel.height = 128;
        ctx.fillStyle = color; ctx.font = `Bold ${fontSize}px sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(text, 256, 64);
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvasLabel), transparent: true }));
        sprite.scale.set(12, 3, 1);
        return sprite;
    }

    const directions = [{n:'北', a:0}, {n:'東', a:90}, {n:'南', a:180}, {n:'西', a:270}];
    directions.forEach(d => {
        const label = createTextSprite(d.n);
        const rad = (d.a - 90) * (Math.PI / 180);
        label.position.set(Math.cos(rad) * 900, 0, Math.sin(rad) * 900);
        skyGroup.add(label);
    });

    // 地面
    const floor = new THREE.Mesh(new THREE.CircleGeometry(sphereRadius, 32), new THREE.MeshBasicMaterial({ color: 0x223344, transparent: true, opacity: 0.2, side: THREE.DoubleSide }));
    floor.rotation.x = Math.PI / 2;
    scene.add(floor);

    // --- 8. メインループ ---
    function animate() {
        requestAnimationFrame(animate);
        const now = new Date();
        if (dateEl) dateEl.innerText = `${now.getFullYear()}/${now.getMonth()+1}/${now.getDate()}`;
        if (clockEl) clockEl.innerText = now.toLocaleTimeString();

        if (isMicrobitConnected && isSensorMode) {
            lerpRot.x += (rot.x - lerpRot.x) * lerpFactor;
            let diffY = rot.y - lerpRot.y;
            if (diffY > Math.PI) diffY -= Math.PI * 2;
            if (diffY < -Math.PI) diffY += Math.PI * 2;
            lerpRot.y += diffY * lerpFactor;

            camera.lookAt(
                Math.sin(lerpRot.x) * Math.sin(lerpRot.y),
                Math.cos(lerpRot.x) + 1.6,
                Math.sin(lerpRot.x) * Math.cos(lerpRot.y)
            );
        } else {
            controls.update();
        }

        const dir = new THREE.Vector3();
        camera.getWorldDirection(dir);
        let az = (Math.atan2(dir.x, dir.z) * 180 / Math.PI + 360) % 360;
        let el = Math.asin(dir.y) * 180 / Math.PI;
        if (azLabel) azLabel.innerText = `方位: ${az.toFixed(1)}°`;
        if (elLabel) elLabel.innerText = `${el.toFixed(1)}°`;

        renderer.clear();
        renderer.render(scene, camera);
    }

    // 起動時に保存データを復元
    const saved = localStorage.getItem('moonData');
    if (saved) {
        JSON.parse(saved).forEach(d => createMoonObject(new THREE.Vector3(d.pos.x, d.pos.y, d.pos.z), d.time, d.age));
        undoBtn.style.display = 'inline-block';
    }

    animate();

    window.addEventListener('resize', () => {
        renderer.setSize(window.innerWidth, window.innerHeight);
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
    });
});