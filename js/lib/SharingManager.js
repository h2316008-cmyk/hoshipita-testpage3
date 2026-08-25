export class SharingManager {
    constructor(model, onUpdate) {
        this.model = model;
        this.onUpdate = onUpdate;
        this.classCode = null;
        this.isSharing = false;

        // 同一ブラウザ・別タブ間で擬似的に通信するためのイベントリスナー
        window.addEventListener('storage', (e) => {
            // キーに observationMode を含めて判定
            if (this.isSharing && e.key === 'sky_shared_' + this.model.observationMode + '_' + this.classCode) {
                this.loadSharedData();
            }
        });
    }

    setClassCode(code) {
        this.classCode = code;
    }

    startSharing() {
        if (!this.classCode) return;
        this.isSharing = true;
        this.publish();
        this.loadSharedData();
    }

    stopSharing() {
        this.isSharing = false;
        this.model.sharedRecords = [];
        this.onUpdate();
    }

    publish() {
        if (!this.isSharing || !this.classCode) return;
        const myData = {
            clientId: this.model.clientId,
            records: this.model.records
        };
        let sharedData = this.getSharedData();
        sharedData[this.model.clientId] = myData;
        // 保存時のキーに observationMode を追加
        localStorage.setItem('sky_shared_' + this.model.observationMode + '_' + this.classCode, JSON.stringify(sharedData));
    }

    loadSharedData() {
        if (!this.isSharing || !this.classCode) return;
        let sharedData = this.getSharedData();
        let allSharedRecords = [];
        for (let key in sharedData) {
            if (key !== this.model.clientId) {
                allSharedRecords = allSharedRecords.concat(sharedData[key].records);
            }
        }
        this.model.sharedRecords = allSharedRecords;
        this.onUpdate();
    }

    getSharedData() {
        // 読み込み時のキーに observationMode を追加
        const dataStr = localStorage.getItem('sky_shared_' + this.model.observationMode + '_' + this.classCode);
        return dataStr ? JSON.parse(dataStr) : {};
    }
}