export class SensorManager {
    constructor() {
        this.rawRot = { phi: Math.PI / 2, theta: 0 }; // ターゲット角度
        this.lerpRot = { phi: Math.PI / 2, theta: 0 }; // 補間後の角度
        this.lerpFactor = 0.05;
        this.isConnected = false;
    }

    // 加速度から高度を計算（垂直保持対応）
    handleAccelerometer(dataView) {
        const ax = dataView.getInt16(0, true);
        const ay = dataView.getInt16(2, true);
        const az = dataView.getInt16(4, true);
        // 垂直持ち（-ayが正面）を基準に高度を算出
        this.rawRot.phi = Math.atan2(Math.sqrt(ax * ax + az * az), -ay);
    }

    // 磁気から方位を計算（垂直保持・左右反転修正）
    handleMagnetometer(dataView) {
        const mx = dataView.getInt16(0, true);
        const mz = dataView.getInt16(4, true);
        // 左右反転を -mx で修正し、垂直時の水平面をmzとする
        this.rawRot.theta = Math.atan2(-mx, mz);
    }

    // 動きを滑らかにするための補間計算
    update() {
        this.lerpRot.phi += (this.rawRot.phi - this.lerpRot.phi) * this.lerpFactor;

        let diffTheta = this.rawRot.theta - this.lerpRot.theta;
        if (diffTheta > Math.PI) diffTheta -= Math.PI * 2;
        if (diffTheta < -Math.PI) diffTheta += Math.PI * 2;
        this.lerpRot.theta += diffTheta * this.lerpFactor;
    }
}