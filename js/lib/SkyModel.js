export class SkyModel {
    constructor() {
        this.isSensorMode = false;
        this.isMicrobitConnected = false;
        this.rot = { x: Math.PI / 2, y: 0 };
        this.lerpRot = { x: Math.PI / 2, y: 0 };
        
        this.sphereRadius = 1000;
        this.lerpFactor = 0.1; 

        this.points = []; 
        this.records = []; 

        this.observationMode = 'celestial'; 
        this.moonImageData = null;

        // 追加: 共有機能用の変数
        this.clientId = Math.random().toString(36).substr(2, 9);
        this.sharedRecords = [];
        this.isSharedMode = false;
        this.filterTimestamp = null;

        // 初期化時にオートセーブデータを読み込む
        this.loadAutoSave();
    }

    updateRotation(x, y) {
        if (x !== undefined && !isNaN(x)) this.rot.x = x;
        if (y !== undefined && !isNaN(y)) this.rot.y = y;
    }

    forceSetRotation(x, y) {
        if (x !== undefined && !isNaN(x)) {
            this.rot.x = x;
            this.lerpRot.x = x;
        }
        if (y !== undefined && !isNaN(y)) {
            this.rot.y = y;
            this.lerpRot.y = y;
        }
    }

    updateLerp() {
        this.lerpRot.x += (this.rot.x - this.lerpRot.x) * this.lerpFactor;
        
        let diffY = this.rot.y - this.lerpRot.y;
        if (diffY > Math.PI) diffY -= Math.PI * 2;
        if (diffY < -Math.PI) diffY += Math.PI * 2;
        this.lerpRot.y += diffY * this.lerpFactor;
    }

    addPoint(phi, theta) {
        this.points.push({ phi, theta });
        if (this.points.length > 300) {
            this.points.shift(); 
        }
    }
    
    addRecord(elevation, azimuth, phi, theta, name = "") {
        const now = new Date();
        const hours = now.getHours();
        const ampm = hours < 12 ? '午前' : '午後';
        const h12 = hours % 12 || 12;
        this.records.push({
            name: name,
            dateStr: `${now.getFullYear()}/${now.getMonth() + 1}/${now.getDate()}`,
            timeStr: `${ampm}${h12}:${now.getMinutes().toString().padStart(2, '0')}`,
            elevation: elevation,
            azimuth: azimuth,
            phi: phi,
            theta: theta
        });
        // 記録追加時に自動保存
        this.saveAutoSave();
    }

    deleteRecord(targetData) {
        // 名前、日時、高度、方位が一致するものを探して削除する
        const index = this.records.findIndex(r => 
            r.name === targetData.name &&
            r.dateStr === targetData.dateStr &&
            r.timeStr === targetData.timeStr &&
            r.elevation === targetData.elevation &&
            r.azimuth === targetData.azimuth
        );
        if (index !== -1) {
            this.records.splice(index, 1);
            // 記録削除時に自動保存
            this.saveAutoSave();
            return true;
        }
        return false;
    }

    // 状態を自動保存する処理
    saveAutoSave() {
        const data = {
            observationMode: this.observationMode,
            records: this.records,
            moonImageData: this.moonImageData
        };
        localStorage.setItem('sky_autosave_data', JSON.stringify(data));
    }

    // 保存されている状態を復元する処理
    loadAutoSave() {
        const dataStr = localStorage.getItem('sky_autosave_data');
        if (dataStr) {
            try {
                const data = JSON.parse(dataStr);
                if (data.observationMode) {
                    this.observationMode = data.observationMode;
                }
                if (Array.isArray(data.records)) {
                    this.records = data.records;
                }
                if (data.moonImageData) {
                    this.moonImageData = data.moonImageData;
                }
            } catch(e) {
                console.error("オートセーブ復元エラー:", e);
            }
        }
    }

    // すべてのデータを消去してリセットする
    resetData() {
        this.records = [];
        this.observationMode = 'celestial';
        this.moonImageData = null;
        localStorage.removeItem('sky_autosave_data');
    }
}