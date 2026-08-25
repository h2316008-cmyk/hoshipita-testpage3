import { MouseInput } from './MouseInput.js';
import { MicrobitInput } from './MicrobitInput.js';

export class SkyController {
    constructor(model, view) {
        this.model = model;
        this.view = view;

        // 各入力クラスの初期化
        // MicrobitInputには view と、月を置くためのコールバックを渡す
        this.mouseInput = new MouseInput(this.view);
        this.microbitInput = new MicrobitInput(
            this.view, 
            (dir) => this.view.placeMoon(dir)
        );

        this.initUIHandlers();
        this.startLoop();
    }

    initUIHandlers() {
        const modeBtn = document.getElementById('modeBtn');
        modeBtn.addEventListener('click', () => {
            this.model.isSensorMode = !this.model.isSensorMode;
            modeBtn.innerText = this.model.isSensorMode ? "モード: センサー" : "モード: マウス";
            
            // OrbitControlsの有効/無効を切り替え
            this.view.controls.enabled = !this.model.isSensorMode;
        });

        document.getElementById('connectBtn').addEventListener('click', async () => {
            try {
                const success = await this.microbitInput.connect();
                if (success) {
                    this.model.isMicrobitConnected = true;
                    this.model.isSensorMode = true;
                    
                    document.getElementById('modeBtn').style.display = 'inline-block';
                    document.getElementById('modeBtn').innerText = "モード: センサー";
                    document.getElementById('connectBtn').style.display = 'none';
                    
                    this.view.controls.enabled = false;
                }
            } catch (e) { 
                alert("接続エラー: " + e); 
            }
        });
    }

    startLoop() {
        const animate = () => {
            requestAnimationFrame(animate);
            this.updateSystem();
            this.view.render();
        };
        animate();
    }

    updateSystem() {
        // 1. 時計（UI）の更新
        this.updateClockUI();

        // 2. 入力デバイスに応じた更新処理
        if (this.model.isMicrobitConnected && this.model.isSensorMode) {
            // micro:bit側で計算とカメラ更新を行う
            this.microbitInput.update();
        } else {
            // マウス側で OrbitControls の更新を行う
            this.mouseInput.update();
            
            // マウスモード時もHUDのテキスト（方位・高度）を更新
            const dir = new THREE.Vector3();
            this.view.camera.getWorldDirection(dir);
            // phi: 天頂からの角度, theta: 方位角
            const phi = Math.acos(dir.y);
            const theta = Math.atan2(dir.x, dir.z);
            this.view.updateHUDText(phi, theta);
        }
    }

    updateClockUI() {
        const now = new Date();
        const dEl = document.getElementById('date'), tEl = document.getElementById('clock');
        if(dEl) dEl.innerText = `${now.getFullYear()}/${now.getMonth() + 1}/${now.getDate()}`;
        if(tEl) tEl.innerText = now.toLocaleTimeString();
    }
}