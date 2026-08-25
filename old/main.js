// --- 1. テキストスプライト作成関数 ---
        function createTextSprite(text, color = '#ffffff', fontSize = 70) {
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            canvas.width = 256;
            canvas.height = 128;
            ctx.fillStyle = color;
            ctx.font = `Bold ${fontSize}px "Hiragino Kaku Gothic ProN", "Meiryo", sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(text, 128, 64);

            const texture = new THREE.CanvasTexture(canvas);
            const spriteMaterial = new THREE.SpriteMaterial({ map: texture, transparent: true });
            const sprite = new THREE.Sprite(spriteMaterial);
            sprite.scale.set(10, 5, 1); 
            return sprite;
        }

        // --- 2. 基本シーン設定 ---
        const canvas = document.querySelector('#main');
        const renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true });
        renderer.setSize(window.innerWidth, window.innerHeight);
        renderer.setPixelRatio(window.devicePixelRatio);

        const scene = new THREE.Scene();
        scene.background = new THREE.Color(0x020202); 

        const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
        camera.position.set(0, 1.6, 0.1); // 地上1.6mの視点

        const controls = new THREE.OrbitControls(camera, renderer.domElement);
        controls.target.set(0, 1.6, 0);
        controls.enableDamping = true;
        controls.enableZoom = false;

        // --- 3. 天球とラベルのグループ ---
        const skyGroup = new THREE.Group();
        scene.add(skyGroup);

        const sphereRadius = 100;
        // 15度ごとのワイヤーフレーム（360/15=24分割, 180/15=12分割）
        const sphereGeom = new THREE.SphereGeometry(sphereRadius, 24, 12); 
        const edges = new THREE.EdgesGeometry(sphereGeom, 1); 
        const skySphere = new THREE.LineSegments(
            edges, 
            new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.3 })
        );
        skyGroup.add(skySphere);

        // --- 4. 8方位ラベル（漢字）の配置 ---
        const directions = [
            { name: '北',   angle: 0 },
            { name: '北東', angle: 45 },
            { name: '東',   angle: 90 },
            { name: '南東', angle: 135 },
            { name: '南',   angle: 180 },
            { name: '南西', angle: 225 },
            { name: '西',   angle: 270 },
            { name: '北西', angle: 315 }
        ];

        directions.forEach(d => {
            const label = createTextSprite(d.name, '#00ff00', 80);
            const rad = (d.angle - 90) * (Math.PI / 180); // 北を正面(Z負)にするための調整
            label.position.set(
                Math.cos(rad) * sphereRadius,
                3, // 少し上に配置
                Math.sin(rad) * sphereRadius
            );
            skyGroup.add(label);
        });

        // --- 5. 高度ラベル（15度刻み）の配置 ---
        // 0度は方位ラベルと重なるため除外、±90度まで15度おき
        for (let alt = -75; alt <= 75; alt += 15) {
            if (alt === 0) continue; 
            const label = createTextSprite(`${alt}°`, '#00ff00', 70);
            const rad = alt * (Math.PI / 180);
            const dist = sphereRadius * Math.cos(rad);
            label.position.set(
                0, 
                sphereRadius * Math.sin(rad), 
                -dist // 北側の経緯線上に配置
            );
            label.scale.set(6, 3, 1);
            skyGroup.add(label);
        }

        // --- 6. 地面 ---
        const floor = new THREE.Mesh(
            new THREE.CircleGeometry(80, 64),
            new THREE.MeshBasicMaterial({ color: 0x222222, side: THREE.DoubleSide, transparent: true, opacity: 0.7 })
        );
        floor.rotation.x = -Math.PI / 2;
        floor.position.y = 0; // 地面と天球の0を合わせる
        scene.add(floor);

        // --- 7. micro:bit 連携 ---
        let rotationState = { x: 0, y: 0 };
        document.getElementById('connectBtn').addEventListener('click', async () => {
            try {
                const device = await navigator.bluetooth.requestDevice({
                    filters: [{ namePrefix: 'BBC micro:bit' }],
                    optionalServices: ['e95d0753-251d-470a-a062-fa1922dfa9a8']
                });
                const server = await device.gatt.connect();
                const service = await server.getPrimaryService('e95d0753-251d-470a-a062-fa1922dfa9a8');
                const characteristic = await service.getCharacteristic('e95dca4b-251d-470a-a062-fa1922dfa9a8');
                characteristic.startNotifications();
                characteristic.addEventListener('characteristicvaluechanged', (event) => {
                    const data = event.target.value;
                    rotationState.y = (data.getInt16(0, true) / 1000) * Math.PI; 
                    rotationState.x = (data.getInt16(2, true) / 1000) * Math.PI; 
                });
                console.log("micro:bit 接続成功");
            } catch (e) { console.error(e); }
        });

        // --- 8. ループ ---
        function animate() {
            requestAnimationFrame(animate);
            skyGroup.rotation.x += (rotationState.x - skyGroup.rotation.x) * 0.1;
            skyGroup.rotation.y += (rotationState.y - skyGroup.rotation.y) * 0.1;
            controls.update();
            renderer.render(scene, camera);
        }
        animate();

        window.addEventListener('resize', () => {
            camera.aspect = window.innerWidth / window.innerHeight;
            camera.updateProjectionMatrix();
            renderer.setSize(window.innerWidth, window.innerHeight);
        });