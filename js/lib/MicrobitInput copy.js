export class MicrobitInput {
    constructor(view, onShoot) {
        this.view = view;
        this.onShoot = onShoot;
        
        this.stateA = 0;
        this.stateB = 0;
        
        // センサーから送られてくる生の最新値
        this.rawPhi = Math.PI / 2;
        this.rawTheta = 0;

        // 【追加】表示用に滑らかに加工された値
        this.smoothPhi = Math.PI / 2;
        this.smoothTheta = 0;

        // 【追加】滑らかさの係数 (0.01 ～ 0.1 程度で調整。小さいほど滑らかだが遅延する)
        this.lerpFactor = 0.05;

        this.UUID = {
            ACC_SERVICE: 'e95d0753-251d-470a-a062-fa1922dfa9a8',
            ACC_DATA:    'e95dca4b-251d-470a-a062-fa1922dfa9a8',
            MAG_SERVICE: 'e95df2d8-251d-470a-a062-fa1922dfa9a8',
            MAG_DATA:    'e95dfb11-251d-470a-a062-fa1922dfa9a8',
            BTN_SERVICE: 'e95d9882-251d-470a-a062-fa1922dfa9a8',
            BTN_A:        'e95dda90-251d-470a-a062-fa1922dfa9a8',
            BTN_B:        'e95dda91-251d-470a-a062-fa1922dfa9a8'
        };
    }

    async connect() {
        try {
            const device = await navigator.bluetooth.requestDevice({
                filters: [{ namePrefix: 'BBC micro:bit' }],
                optionalServices: [this.UUID.ACC_SERVICE, this.UUID.MAG_SERVICE, this.UUID.BTN_SERVICE]
            });
            const server = await device.gatt.connect();
            await new Promise(r => setTimeout(r, 2000));
            await this._setupAccelerometer(server);
            await this._setupMagnetometer(server);
            await this._setupButtons(server);
            return true;
        } catch (error) {
            console.error("Bluetooth Connection Failed:", error);
            return false;
        }
    }

    async _setupAccelerometer(server) {
        const service = await server.getPrimaryService(this.UUID.ACC_SERVICE);
        const char = await service.getCharacteristic(this.UUID.ACC_DATA);
        await char.startNotifications();
        char.addEventListener('characteristicvaluechanged', (e) => {
            const d = e.target.value;
            const ax = d.getInt16(0, true);
            const ay = d.getInt16(2, true);
            const az = d.getInt16(4, true);
            // this.rawPhi = Math.PI / 2 - Math.atan2(Math.sqrt(ax * ax + az * az), -ay);
            this.rawPhi = Math.PI / 2 + Math.atan2(-az, Math.sqrt(ax * ax + ay * ay));
        });
    }

    async _setupMagnetometer(server) {
        const service = await server.getPrimaryService(this.UUID.MAG_SERVICE);
        const char = await service.getCharacteristic(this.UUID.MAG_DATA);
        await char.startNotifications();
        char.addEventListener('characteristicvaluechanged', (e) => {
            const d = e.target.value;
            
            const mx = d.getInt16(0, true);
            const my = d.getInt16(2, true);
            
            // 磁力計のXとYの符号を調整して、現実の方位と一致させます
            this.rawTheta = Math.atan2(-mx, my);
        });
    }

    async _setupButtons(server) {
        const service = await server.getPrimaryService(this.UUID.BTN_SERVICE);
        const charA = await service.getCharacteristic(this.UUID.BTN_A);
        const charB = await service.getCharacteristic(this.UUID.BTN_B);
        await charA.startNotifications();
        await charB.startNotifications();
        const checkButtons = () => { 
            if(this.stateA && this.stateB) {
                const dir = new THREE.Vector3();
                this.view.camera.getWorldDirection(dir);
                this.onShoot(dir); 
            }
        };
        charA.addEventListener('characteristicvaluechanged', e => { this.stateA = e.target.value.getUint8(0); checkButtons(); });
        charB.addEventListener('characteristicvaluechanged', e => { this.stateB = e.target.value.getUint8(0); checkButtons(); });
    }

    update() {
        // --- 安定化ロジック (Lerp) ---
        
        // Phi (高度) の補間
        this.smoothPhi += (this.rawPhi - this.smoothPhi) * this.lerpFactor;

        // Theta (方位) の補間（角度の飛び越え対策付き）
        let deltaTheta = this.rawTheta - this.smoothTheta;
        
        // -PI ～ PI の範囲で最短距離を計算
        if (deltaTheta > Math.PI) deltaTheta -= Math.PI * 2;
        if (deltaTheta < -Math.PI) deltaTheta += Math.PI * 2;
        this.smoothTheta += deltaTheta * this.lerpFactor;

        // 滑らかになった値を使用してカメラを更新
        const sp = Math.sin(this.smoothPhi);
        const target = new THREE.Vector3(
            Math.sin(this.smoothPhi) * sp,
            Math.cos(this.smoothPhi) + 1.6,
            -Math.cos(this.smoothTheta) * sp
        );
        this.view.camera.lookAt(target);

        // HUDも滑らかな値を表示
        this.view.updateHUDText(this.smoothPhi, this.smoothTheta);
    }
}