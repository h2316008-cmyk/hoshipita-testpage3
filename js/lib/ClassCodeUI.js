export class ClassCodeUI {
    constructor(onComplete) {
        this.overlay = document.getElementById('class-code-overlay');
        this.input = document.getElementById('class-code-input');
        this.btn = document.getElementById('class-code-btn');
        this.skipBtn = document.getElementById('class-code-skip-btn');
        this.onComplete = onComplete;
        
        this.btn.addEventListener('click', () => {
            const code = this.input.value.trim();
            if (code.length === 4 && !isNaN(code)) {
                this.overlay.style.display = 'none';
                // 追記：入力されたクラスコードをブラウザに記憶させる
                localStorage.setItem('sky_class_code', code);
                this.onComplete(code);
            } else {
                alert('4桁の数字を入力してください');
            }
        });
        
        this.skipBtn.addEventListener('click', () => {
            this.overlay.style.display = 'none';
            this.onComplete(null);
        });
    }

    show() {
        // 追記：記憶されているクラスコードがあれば、入力画面をスキップする
        const savedCode = localStorage.getItem('sky_class_code');
        if (savedCode) {
            this.overlay.style.display = 'none';
            this.onComplete(savedCode);
        } else {
            this.input.value = ''; // 入力欄をクリア
            this.overlay.style.display = 'flex';
            this.input.focus();
        }
    }
}