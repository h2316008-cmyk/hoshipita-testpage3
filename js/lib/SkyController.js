/**
 * ============================================================================
 * 第三者ライブラリのライセンス表示 (Third-Party Library Licenses)
 * ============================================================================
 * 
 * 本ソフトウェアは以下の外部ライブラリを使用しています。
 * 
 * ----------------------------------------------------------------------------
 * 1. Three.js (The MIT License)
 * ----------------------------------------------------------------------------
 * Copyright © 2010-2023 three.js authors
 * 
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 * 
 * The above copyright notice and this permission notice shall be included in
 * all copies or substantial portions of the Software.
 * 
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
 * THE SOFTWARE.
 * 
 * ----------------------------------------------------------------------------
 * 2. SunCalc (BSD 2-Clause License)
 * ----------------------------------------------------------------------------
 * Copyright (c) 2014, Vladimir Agafonkin
 * All rights reserved.
 * 
 * Redistribution and use in source and binary forms, with or without modification, are
 * permitted provided that the following conditions are met:
 * 
 *    1. Redistributions of source code must retain the above copyright notice, this list of
 *       conditions and the following disclaimer.
 * 
 *    2. Redistributions in binary form must reproduce the above copyright notice, this list
 *       of conditions and the following disclaimer in the documentation and/or other materials
 *       provided with the distribution.
 * 
 * THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY
 * EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF
 * MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE
 * COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL,
 * EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF
 * SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION)
 * HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR
 * TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
 * SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
 * ============================================================================
 */

import { MouseInput } from './MouseInput.js';
import { MicrobitInput } from './MicrobitInput.js';

// 追加: 新しく作成したモジュールのインポート
import { SharingManager } from './SharingManager.js';
import { TimeSliderUI } from './TimeSliderUI.js';
import { ClassCodeUI } from './ClassCodeUI.js';

// --- 追加: 天体位置計算用の定数と関数 ---
const LATITUDE = 37.7608;
const LONGITUDE = 140.4748;

const CELESTIAL_BODIES = {
    'vega': { ra: 18 + (36 / 60) + (56.3 / 3600), dec: 38 + (47 / 60) + (1.3 / 3600), name: 'ベガ' },
    'deneb': { ra: 20 + (41 / 60) + (25.9 / 3600), dec: 45 + (16 / 60) + (49.2 / 3600), name: 'デネブ' },
    'altair': { ra: 19 + (50 / 60) + (47.0 / 3600), dec: 8 + (52 / 60) + (6.0 / 3600), name: 'アルタイル' },
    'antares': { ra: 16 + (29 / 60) + (24.5 / 3600), dec: -(26 + (25 / 60) + (55.2 / 3600)), name: 'アンタレス' },
    'polaris': { ra: 2 + (31 / 60) + (49.1 / 3600), dec: 89 + (15 / 60) + (50.8 / 3600), name: '北極星' }
};

function calculateHorizontalCoordinates(date, lat, lon, ra, dec) {
    const jd = (date.getTime() / 86400000.0) + 2440587.5;
    const d = jd - 2451545.0;
    let gmst = 18.697374558 + 24.06570982441908 * d;
    gmst = gmst % 24.0;
    if (gmst < 0) gmst += 24.0;
    let lst = gmst + (lon / 15.0);
    lst = lst % 24.0;
    if (lst < 0) lst += 24.0;
    let ha = lst - ra;
    if (ha < -12) ha += 24.0;
    if (ha > 12) ha -= 24.0;

    const PI = Math.PI;
    const latRad = lat * PI / 180.0;
    const decRad = dec * PI / 180.0;
    const haRad = ha * 15.0 * PI / 180.0;

    const sinAlt = Math.sin(latRad) * Math.sin(decRad) + Math.cos(latRad) * Math.cos(decRad) * Math.cos(haRad);
    let altRad = Math.asin(sinAlt);
    let alt = altRad * 180.0 / PI;

    if (alt > -0.5) {
        const rArcMin = 1.02 / Math.tan((alt + 10.3 / (alt + 5.11)) * PI / 180.0);
        alt += rArcMin / 60.0;
    }

    const y = -Math.sin(haRad) * Math.cos(decRad);
    const x = Math.cos(latRad) * Math.sin(decRad) - Math.sin(latRad) * Math.cos(decRad) * Math.cos(haRad);
    let azRad = Math.atan2(y, x);
    let az = azRad * 180.0 / PI;
    if (az < 0) az += 360.0;

    return { azimuth: az, altitude: alt };
}
// ----------------------------------------

export class SkyController {
    constructor(model, view) {
        this.model = model;
        this.view = view;
        this.currentSelectedRecord = null; // 現在選択している記録（削除用）
        this.wakeLock = null; // スリープ防止機能用

        // SunCalcライブラリを動的に読み込む
        this.loadSunCalc();

        // 追加: 共有マネージャーとスライダーの初期化
        this.sharingManager = new SharingManager(this.model, () => this.updateViewRecords());
        this.timeSliderUI = new TimeSliderUI((ts) => {
            this.model.filterTimestamp = ts;
            this.updateViewRecords();
        });

        // 追加: クラスコード入力モーダルの初期化
        const modeOverlay = document.getElementById('mode-select-overlay');
        if (modeOverlay) modeOverlay.style.display = 'none';

        this.classCodeUI = new ClassCodeUI((code) => {
            if (code) {
                this.sharingManager.setClassCode(code);
                document.getElementById('shareBtn').style.display = 'inline-block';
            } else {
                // スキップされた場合は共有ボタンを非表示にする
                document.getElementById('shareBtn').style.display = 'none';
            }
            // クラスコード入力が終了したら、オートセーブデータがない場合のみモード選択を表示
            if (!localStorage.getItem('sky_autosave_data') && modeOverlay) {
                modeOverlay.style.display = 'flex';
            }
        });

        this.mouseInput = new MouseInput(this.view, null, (data, x, y) => {
            const tooltip = document.getElementById('tooltip');
            if (data) {
                this.currentSelectedRecord = data; 
                let normalizedAzi = (data.azimuth + 360) % 360;
                let index = Math.round(normalizedAzi / 45) % 8;
                const kanji = this.view.directions[index] ? this.view.directions[index].n : ""; 
                
                const dateDisplay = data.dateStr ? `${data.dateStr} ` : ""; 
                const nameDisplay = data.name ? `<strong>天体名:</strong> ${data.name}<br>` : "";

                // 吹き出しの下部に「削除する」ボタンを追加
                tooltip.innerHTML = `${nameDisplay}<strong>日時:</strong> ${dateDisplay}${data.timeStr}<br>
                                     <strong>高度:</strong> ${data.elevation.toFixed(1)}°<br>
                                     <strong>方位:</strong> ${kanji} ${normalizedAzi.toFixed(1)}°<br>
                                     <button id="delete-record-btn">削除する</button>`;
                tooltip.style.left = x + 'px'; tooltip.style.top = y + 'px';
                tooltip.style.display = 'block';
            } else {
                tooltip.style.display = 'none';
                this.currentSelectedRecord = null;
            }
        });
        
        this.microbitInput = new MicrobitInput(
            this.model, 
            async () => { 
                const dir = new THREE.Vector3();
                this.view.camera.getWorldDirection(dir);
                const phi = Math.acos(Math.max(-1, Math.min(1, dir.y)));
                const theta = Math.atan2(dir.z, dir.x);
                const ele = 90 - (phi * 180 / Math.PI);
                let azi = (theta * 180 / Math.PI) + 90;
                if (azi < 0) azi += 360;

                let objectName = "";
                if (this.model.observationMode === 'sun') {
                    objectName = "太陽";
                } else if (this.model.observationMode === 'moon') {
                    objectName = "月";
                } else if (this.model.observationMode === 'celestial' && this.model.targetCelestialBody) {
                    objectName = CELESTIAL_BODIES[this.model.targetCelestialBody].name;
                } else {
                    return; 
                }

                this.model.addRecord(ele, azi, phi, theta, objectName);
                
                // 追加: データをパブリッシュして共有し、画面を更新
                this.sharingManager.publish();
                this.updateViewRecords();

                if (this.view?.showStatusMessage) {
                    this.view.showStatusMessage("天体を配置しました", 2000);
                }
            },
            (data) => { this.processProcessedData(data); },
            (msg) => { if (this.view?.showStatusMessage) this.view.showStatusMessage(msg, 2500); }
        );

        this.initUIHandlers();
        this.initMoonCanvasEvents();

        if (this.model.moonImageData) {
            this.view.setCustomMoonImage(this.model.moonImageData);
        }

        // 復元されたデータがあれば画面に描画する
        if (this.model.records.length > 0) {
            this.updateViewRecords();
        }
        // ▼▼ 追記ここから: 前回終了時のカメラの視点を復元 ▼▼
        const savedView = localStorage.getItem('sky_camera_view');
        if (savedView) {
            try {
                const { phi, theta } = JSON.parse(savedView);
                this.model.forceSetRotation(phi, theta);
                
                const radius = 0.1; // view.camera.positionの初期化設定（z=0.1）に合わせた半径
                // OrbitControlsのターゲット(0, 1.6, 0)に対して視線方向の逆にカメラを配置する
                this.view.camera.position.set(
                    -radius * Math.sin(phi) * Math.cos(theta),
                    1.6 - radius * Math.cos(phi),
                    -radius * Math.sin(phi) * Math.sin(theta)
                );
                this.view.controls.update();
            } catch (e) {
                console.error("視点の復元に失敗しました:", e);
            }
        }

        // ページを離れるときにカメラの視点を保存する関数
        const saveCameraView = () => {
            const dir = new THREE.Vector3();
            this.view.camera.getWorldDirection(dir);
            const phi = Math.acos(Math.max(-1, Math.min(1, dir.y)));
            const theta = Math.atan2(dir.z, dir.x);
            localStorage.setItem('sky_camera_view', JSON.stringify({ phi, theta }));
        };
        window.addEventListener('beforeunload', saveCameraView);
        window.addEventListener('pagehide', saveCameraView); // モバイルブラウザ用
        // ▲▲ 追記ここまで ▲▲

        // 起動時にクラスコードモーダルを表示（記憶されていれば内部で自動スキップされる）
        this.classCodeUI.show();

        this.startLoop();
    }

    // 追加: 現在のモデル状態に基づいてViewを更新する共通処理
    updateViewRecords() {
        const allRecords = this.model.isSharedMode 
            ? [...this.model.records, ...this.model.sharedRecords] 
            : this.model.records;
            
        this.view.drawRecords(allRecords, this.model.isSharedMode, this.model.filterTimestamp);
    }

    loadSunCalc() {
        if (!window.SunCalc) {
            const script = document.createElement('script');
            script.src = 'https://cdnjs.cloudflare.com/ajax/libs/suncalc/1.9.0/suncalc.min.js';
            document.head.appendChild(script);
        }
    }
    
    async customPrompt(message, defaultValue) {
        return new Promise((resolve) => {
            const modal = document.getElementById('prompt-modal');
            const msgEl = document.getElementById('prompt-msg');
            const input = document.getElementById('prompt-input');
            const okBtn = document.getElementById('prompt-ok');
            const cancelBtn = document.getElementById('prompt-cancel');

            msgEl.innerText = message;
            input.value = defaultValue;
            modal.style.display = 'flex';
            
            setTimeout(() => {
                input.focus();
                input.select(); 
            }, 50);

            const cleanup = () => {
                modal.style.display = 'none';
                okBtn.removeEventListener('click', onOk);
                cancelBtn.removeEventListener('click', onCancel);
                input.removeEventListener('keydown', onKey);
            };

            const onOk = () => {
                cleanup();
                resolve(input.value.trim());
            };

            const onCancel = () => {
                cleanup();
                resolve(null);
            };

            const onKey = (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault(); 
                    onOk();
                }
                if (e.key === 'Escape') {
                    e.preventDefault();
                    onCancel();
                }
            };

            okBtn.addEventListener('click', onOk);
            cancelBtn.addEventListener('click', onCancel);
            input.addEventListener('keydown', onKey);
        });
    }

    processProcessedData(data) {
        if (!data) return;
        const { heading, elevation } = data; 
        if (this.model.isSensorMode) {
            this.model.updateRotation((90 - elevation) * Math.PI / 180, (heading - 90) * Math.PI / 180);
        }
    }

    preventUnload = (e) => {
        if (this.model.isMicrobitConnected) {
            e.preventDefault();
            e.returnValue = '';
        }
    };

    openMoonDrawModal() {
        const modal = document.getElementById('moon-draw-modal');
        if (!modal) return;
        const canvas = document.getElementById('moon-canvas');
        if (canvas) {
            const ctx = canvas.getContext('2d');
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            if (this.model.moonImageData) {
                const img = new Image();
                img.onload = () => {
                    ctx.drawImage(img, 0, 0);
                };
                img.src = this.model.moonImageData;
            }
        }
        modal.style.display = 'flex';
    }

    initMoonCanvasEvents() {
        const canvas = document.getElementById('moon-canvas');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        let isDrawing = false;
        let lastPos = { x: 0, y: 0 };

        const getCanvasCoords = (e) => {
            const rect = canvas.getBoundingClientRect();
            return {
                x: (e.clientX - rect.left) * (canvas.width / rect.width),
                y: (e.clientY - rect.top) * (canvas.height / rect.height)
            };
        };

        const startDrawing = (e) => {
            isDrawing = true;
            lastPos = getCanvasCoords(e);
            
            ctx.beginPath();
            ctx.fillStyle = '#ffff77';
            ctx.arc(lastPos.x, lastPos.y, 12, 0, Math.PI * 2);
            ctx.fill();
        };

        const draw = (e) => {
            if (!isDrawing) return;
            const currentPos = getCanvasCoords(e);
            
            ctx.beginPath();
            ctx.strokeStyle = '#ffff77';
            ctx.lineWidth = 24;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.moveTo(lastPos.x, lastPos.y);
            ctx.lineTo(currentPos.x, currentPos.y);
            ctx.stroke();
            
            lastPos = currentPos;
        };

        const stopDrawing = () => {
            isDrawing = false;
        };

        canvas.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            canvas.setPointerCapture(e.pointerId);
            startDrawing(e);
        });

        canvas.addEventListener('pointermove', (e) => {
            e.preventDefault();
            draw(e);
        });

        canvas.addEventListener('pointerup', (e) => {
            e.preventDefault();
            stopDrawing();
        });

        canvas.addEventListener('pointercancel', (e) => {
            e.preventDefault();
            stopDrawing();
        });

        const clearBtn = document.getElementById('btn-moon-clear');
        if (clearBtn) {
            clearBtn.addEventListener('click', () => {
                ctx.clearRect(0, 0, canvas.width, canvas.height);
            });
        }

        const confirmBtn = document.getElementById('btn-moon-confirm');
        if (confirmBtn) {
            confirmBtn.addEventListener('click', () => {
                const dataUrl = canvas.toDataURL('image/png');
                this.model.moonImageData = dataUrl;
                this.model.saveAutoSave();
                this.view.setCustomMoonImage(dataUrl);
                document.getElementById('moon-draw-modal').style.display = 'none';
            });
        }
    }

    initUIHandlers() {
        const tooltip = document.getElementById('tooltip');

        tooltip.addEventListener('pointerdown', (e) => e.stopPropagation());
        tooltip.addEventListener('mousedown', (e) => e.stopPropagation());
        tooltip.addEventListener('touchstart', (e) => e.stopPropagation());

        // --- 吹き出し内の削除ボタンイベント ---
        tooltip.addEventListener('click', (e) => {
            if (e.target.id === 'delete-record-btn') {
                if (confirm("本当に記録を消しますか？")) {
                    if (this.currentSelectedRecord) {
                        this.model.deleteRecord(this.currentSelectedRecord);
                        
                        // 追加: 更新後に再パブリッシュ＆再描画
                        this.sharingManager.publish();
                        this.updateViewRecords();

                        tooltip.style.display = 'none';
                        this.currentSelectedRecord = null;
                    }
                }
            }
        });

        // --- 追加: 共有するボタンのイベント ---
        const shareBtn = document.getElementById('shareBtn');
        if (shareBtn) {
            shareBtn.addEventListener('click', () => {
                this.model.isSharedMode = !this.model.isSharedMode;
                
                if (this.model.isSharedMode) {
                    shareBtn.innerText = '共有解除';
                    shareBtn.classList.add('active-share');
                    this.sharingManager.startSharing();
                    // スライダーを表示し、範囲を全体記録の時刻で初期化
                    this.timeSliderUI.show([...this.model.records, ...this.model.sharedRecords]);
                } else {
                    shareBtn.innerText = '共有する';
                    shareBtn.classList.remove('active-share');
                    this.sharingManager.stopSharing();
                    this.timeSliderUI.hide();
                    this.model.filterTimestamp = null;
                    this.updateViewRecords();
                }
            });
        }

        // --- モード選択画面の処理 ---
        const modeOverlay = document.getElementById('mode-select-overlay');
        document.getElementById('btn-mode-sun').addEventListener('click', () => {
            this.model.observationMode = 'sun';
            this.model.saveAutoSave(); 
            modeOverlay.style.display = 'none';
        });
        document.getElementById('btn-mode-moon').addEventListener('click', () => {
            this.model.observationMode = 'moon';
            this.model.saveAutoSave(); 
            modeOverlay.style.display = 'none';
            this.openMoonDrawModal();
        });

        document.getElementById('btn-mode-celestial').addEventListener('click', () => {
            this.model.observationMode = 'celestial';
            modeOverlay.style.display = 'none';
            document.getElementById('celestial-select-modal').style.display = 'flex';
        });

        const celestialButtons = document.querySelectorAll('.btn-celestial');
        celestialButtons.forEach(btn => {
            btn.addEventListener('click', (e) => {
                const targetId = e.target.getAttribute('data-target');
                this.model.targetCelestialBody = targetId;
                this.model.saveAutoSave();
                document.getElementById('celestial-select-modal').style.display = 'none';
            });
        });

        // --- Bluetooth接続処理 ---
        const modeBtn = document.getElementById('modeBtn');
        document.getElementById('connectBtn').addEventListener('click', async () => {
            const success = await this.microbitInput.connect();
            if (success) {
                this.model.isMicrobitConnected = true;
                this.model.isSensorMode = true;
                modeBtn.style.display = 'inline-block';
                document.getElementById('connectBtn').style.display = 'none';
                this.view.controls.enabled = false;
                
                document.getElementById('bt-connection-frame').style.display = 'block';
                
                try {
                    if ('wakeLock' in navigator) {
                        this.wakeLock = await navigator.wakeLock.request('screen');
                    }
                } catch (err) {
                    console.log(`WakeLock error: ${err.name}, ${err.message}`);
                }

                window.addEventListener('beforeunload', this.preventUnload);

                this.startCalibrationCountdown();
            }
        });

        modeBtn.addEventListener('click', () => {
            this.model.isSensorMode = !this.model.isSensorMode;
            modeBtn.innerText = this.model.isSensorMode ? "モード: センサー" : "モード: マウス";
            this.view.controls.enabled = !this.model.isSensorMode;
        });

        // --- やり直すボタンの処理 ---
        const resetBtn = document.getElementById('resetBtn');
        if (resetBtn) {
            resetBtn.addEventListener('click', () => {
                if (confirm("すべてのデータを消去して一からやり直しますか？")) {
                    this.model.resetData();
                    this.view.setCustomMoonImage(null);
                    
                    // 追加: リセット時に共有状態もPublishしてUI更新
                    this.sharingManager.publish();
                    this.updateViewRecords();
                    
                    tooltip.style.display = 'none';
                    this.currentSelectedRecord = null;

                    // ▼▼ ここから追加・変更箇所 ▼▼

                    // 1. 記憶していたクラスコードを消去する
                    localStorage.removeItem('sky_class_code');

                    // ▼▼ 追記: 記憶していたカメラ視点も消去する ▼▼
                    localStorage.removeItem('sky_camera_view');

                    // 2. 共有状態を解除し、UIを初期状態に戻す
                    if (shareBtn) {
                        this.model.isSharedMode = false;
                        shareBtn.innerText = '共有する';
                        shareBtn.classList.remove('active-share');
                        shareBtn.style.display = 'none';
                        this.sharingManager.stopSharing();
                        this.timeSliderUI.hide();
                    }

                    // 3. クラスコード入力を再度表示する（入力完了後にモード選択画面が連鎖して表示されます）
                    this.classCodeUI.show();
                    
                    // ▲▲ ここまで ▲▲
                }
            });
        }
    }

    startCalibrationCountdown() {
        let countdownEl = document.getElementById('huge-countdown') || document.createElement('div');
        if (!countdownEl.id) {
            countdownEl.id = 'huge-countdown'; countdownEl.style.position = 'fixed'; countdownEl.style.top = '0'; countdownEl.style.left = '0';
            countdownEl.style.width = '100vw'; countdownEl.style.height = '100vh'; countdownEl.style.display = 'flex'; countdownEl.style.justifyContent = 'center';
            countdownEl.style.alignItems = 'center'; countdownEl.style.fontSize = '40vw'; countdownEl.style.fontFamily = 'sans-serif';
            countdownEl.style.fontWeight = 'bold'; countdownEl.style.color = '#ffffff'; countdownEl.style.textShadow = '0 0 30px #00aaff';
            countdownEl.style.zIndex = '9999'; countdownEl.style.pointerEvents = 'none'; countdownEl.style.backgroundColor = 'rgba(0,0,10,0.7)';
            document.body.appendChild(countdownEl);
        }
        let count = 5; countdownEl.innerText = count; countdownEl.style.display = 'flex';
        const timerId = setInterval(() => {
            count--;
            if (count > 0) {
                countdownEl.innerText = count; this.microbitInput.playBeep(880, 0.05, 0.05); 
            } else {
                clearInterval(timerId); countdownEl.style.display = 'none'; this.microbitInput.beginCalibration(15000);
            }
        }, 1000);
    }

    startLoop() {
        const animate = () => { requestAnimationFrame(animate); this.updateSystem(); this.view.render(); };
        animate();
    }

    updateSystem() {
        this.updateClockUI();
        if (this.model.isMicrobitConnected && this.model.isSensorMode) {
            this.model.updateLerp();
            const phi = this.model.lerpRot.x, theta = this.model.lerpRot.y;
            this.view.camera.lookAt(new THREE.Vector3(Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta)).add(this.view.camera.position));
            let aziDeg = (theta * 180 / Math.PI) + 90; if (aziDeg < 0) aziDeg += 360;
            this.view.updateHUDText(90 - (phi * 180 / Math.PI), aziDeg);
        } else {
            this.mouseInput.update();
            const dir = new THREE.Vector3(); this.view.camera.getWorldDirection(dir);
            const phi = Math.acos(Math.max(-1, Math.min(1, dir.y))), theta = Math.atan2(dir.z, dir.x); 
            let azi = (theta * 180 / Math.PI) + 90; if (azi < 0) azi += 360;
            this.view.updateHUDText(90 - (phi * 180 / Math.PI), azi);
        }
    }
    
    updateClockUI() {
        const now = new Date();
        const d = document.getElementById('date'), c = document.getElementById('clock');
        if (d) d.innerText = `${now.getFullYear()}/${now.getMonth() + 1}/${now.getDate()}`;
        if (c) {
            const hours = now.getHours();
            const ampm = hours < 12 ? '午前' : '午後';
            const h12 = hours % 12 || 12;
            const m = now.getMinutes().toString().padStart(2, '0');
            const s = now.getSeconds().toString().padStart(2, '0');
            c.innerText = `${ampm}${h12}:${m}:${s}`;
        }
        this.view.setDayNightMode(now.getHours() + (now.getMinutes() / 60) >= 5.0 && now.getHours() + (now.getMinutes() / 60) < 18.5);
    }
}