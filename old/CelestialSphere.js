export class CelestialSphere {
    constructor(canvasId) {
        this.canvas = document.getElementById(canvasId);
        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 2000);
        this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true });
        this.skyGroup = new THREE.Group();
        this.init();
    }

    init() {
        this.renderer.setPixelRatio(window.devicePixelRatio);
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setClearColor(0x00081a, 1);
        this.renderer.autoClear = false;

        this.camera.position.set(0, 1.6, 0.1);
        this.scene.add(new THREE.AmbientLight(0x666666));
        
        this.skyGroup.position.y = 1.6;
        this.scene.add(this.skyGroup);

        // --- 格子（緯線・経線）の作成を追加 ---
        const sphereRadius = 1000;
        const segments = 128;
        const lineMat = new THREE.LineBasicMaterial({ color: 0x446688, transparent: true, opacity: 0.5 });

        // 緯線 (水平な円)
        for (let lat = 0; lat <= 75; lat += 15) {
            const r = sphereRadius * Math.cos(lat * Math.PI / 180);
            const y = sphereRadius * Math.sin(lat * Math.PI / 180);
            const points = [];
            for (let i = 0; i <= segments; i++) {
                const theta = (i / segments) * Math.PI * 2;
                points.push(new THREE.Vector3(r * Math.cos(theta), y, r * Math.sin(theta)));
            }
            const geometry = new THREE.BufferGeometry().setFromPoints(points);
            this.skyGroup.add(new THREE.Line(geometry, lineMat));
        }

        // 経線 (垂直な線)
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
            const geometry = new THREE.BufferGeometry().setFromPoints(points);
            this.skyGroup.add(new THREE.Line(geometry, lineMat));
        }

        // 地面の作成
        const floor = new THREE.Mesh(
            new THREE.CircleGeometry(1000, 32),
            new THREE.MeshBasicMaterial({ color: 0x223344, transparent: true, opacity: 0.2, side: THREE.DoubleSide })
        );
        floor.rotation.x = Math.PI / 2;
        this.scene.add(floor);
    }

    updateCamera(phi, theta) {
        const target = new THREE.Vector3(
            Math.sin(phi) * Math.sin(theta),
            Math.cos(phi) + 1.6,
            Math.sin(phi) * Math.cos(theta)
        );
        this.camera.lookAt(target);
    }

    render() {
        this.renderer.clear();
        this.renderer.render(this.scene, this.camera);
    }

    onResize() {
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
    }
}