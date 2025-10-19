// image-uploader.js - 图片/视频上传插件（支持排序）
export default class ImageUploader {
    constructor(options) {
        this.itemWidth = options.itemWidth || 100;
        this.itemHeight = options.itemHeight || 100;
        this.maxCount = options.maxCount || 5;
        this.maxSize = options.maxSize || 2048; // KB
        this.fileType = options.fileType || 'image/*,video/mp4';
        this.uploadedItems = [];
        this.uploadArea = null;
        this.statusElement = null;

        // 回调
        this.onUploadStart = options.onUploadStart || null;
        this.onRemove = options.onRemove || null;
        this.onSortChange = options.onSortChange || null; // 🆕 新增：排序变化时回调

        this.injectStyles();
    }

    injectStyles() {
        if (document.getElementById('image-uploader-styles')) return;

        const styles = `
            .image-uploader-upload-area {
                display: flex;
                flex-wrap: wrap;
                gap: 15px;
                margin-top: 20px;
            }
            .image-uploader-item {
                border: 2px dashed #bdc3c7;
                border-radius: 6px;
                display: flex;
                justify-content: center;
                align-items: center;
                cursor: pointer;
                position: relative;
                overflow: hidden;
                transition: border-color 0.3s, transform 0.2s;
            }
            .image-uploader-item.dragging {
                opacity: 0.6;
                border-color: #3498db;
                transform: scale(0.95);
            }
            .image-uploader-item.drag-over {
                border-color: #2980b9;
                background-color: #ecf6ff;
            }
            .image-uploader-icon {
                color: #bdc3c7;
                font-size: 22px;
            }
            .image-uploader-item img {
                width: 100%;
                height: 100%;
                object-fit: cover;
            }
            .image-uploader-item input {
                position: absolute;
                width: 100%;
                height: 100%;
                opacity: 0;
                cursor: pointer;
            }
            .image-uploader-remove-btn {
                position: absolute;
                top: 0px;
                right: 0px;
                background-color: #e74c3c;
                color: white;
                border-radius: 50%;
                width: 18px;
                height: 18px;
                display: flex;
                justify-content: center;
                align-items: center;
                font-size: 12px;
                cursor: pointer;
                opacity: 0;
                transition: opacity 0.3s;
            }
            .image-uploader-item:hover .image-uploader-remove-btn {
                opacity: 1;
            }
            .video-badge {
                position: absolute;
                bottom: 4px;
                right: 4px;
                background: rgba(0,0,0,0.6);
                color: white;
                padding: 2px 4px;
                font-size: 10px;
                border-radius: 3px;
            }
            .image-uploader-status {
                margin-top: 20px;
                padding: 10px;
                border-radius: 4px;
                text-align: center;
                font-size: 14px;
            }
            .image-uploader-success { background-color: #d4edda; color: #155724; }
            .image-uploader-error { background-color: #f8d7da; color: #721c24; }
            .image-uploader-info { background-color: #d1ecf1; color: #0c5460; }
        `;
        const style = document.createElement('style');
        style.id = 'image-uploader-styles';
        style.textContent = styles;
        document.head.appendChild(style);
    }

    init(containerSelector) {
        this.uploadArea = document.querySelector(containerSelector);
        this.statusElement = document.getElementById('image-uploader-status');
        this.render();
    }

    render() {
        this.uploadArea.innerHTML = '';

        this.uploadedItems.forEach((item, index) => {
            const el = this.createItemElement(item, index);
            this.uploadArea.appendChild(el);
        });

        if (this.uploadedItems.length < this.maxCount) {
            this.uploadArea.appendChild(this.createUploadButton());
        }
    }

    createUploadButton() {
        const item = document.createElement('div');
        item.className = 'image-uploader-item';
        item.style.width = `${this.itemWidth}px`;
        item.style.height = `${this.itemHeight}px`;

        const icon = document.createElement('div');
        icon.className = 'image-uploader-icon';
        icon.textContent = '+';

        const input = document.createElement('input');
        input.type = 'file';
        input.accept = this.fileType;
        input.addEventListener('change', (e) => this.handleFileSelect(e));

        item.appendChild(icon);
        item.appendChild(input);
        return item;
    }

    createItemElement(data, index) {
        const item = document.createElement('div');
        item.className = 'image-uploader-item';
        item.style.width = `${this.itemWidth}px`;
        item.style.height = `${this.itemHeight}px`;
        item.draggable = true; // 🆕 允许拖拽
        item.dataset.index = index;

        // 绑定拖拽事件
        item.addEventListener('dragstart', (e) => this.handleDragStart(e, index));
        item.addEventListener('dragover', (e) => this.handleDragOver(e));
        item.addEventListener('dragleave', (e) => this.handleDragLeave(e));
        item.addEventListener('drop', (e) => this.handleDrop(e, index));
        item.addEventListener('dragend', (e) => this.handleDragEnd(e));

        const img = document.createElement('img');
        img.src = data.thumbUrl;
        img.alt = data.type === 'video' ? '上传的视频' : '上传的图片';
        item.appendChild(img);

        if (data.type === 'video') {
            const badge = document.createElement('div');
            badge.className = 'video-badge';
            badge.textContent = '▶ 视频';
            item.appendChild(badge);
        }

        const removeBtn = document.createElement('div');
        removeBtn.className = 'image-uploader-remove-btn';
        removeBtn.textContent = '×';
        removeBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.removeItem(index);
        });

        item.appendChild(removeBtn);
        return item;
    }

    async handleFileSelect(event) {
        const file = event.target.files[0];
        if (!file) return;

        const isImage = file.type.startsWith('image/');
        const isVideo = file.type.startsWith('video/');

        if (!isImage && !isVideo) {
            this.showStatus('请选择图片或MP4视频', 'error');
            return;
        }

        if (file.size > this.maxSize * 1024) {
            this.showStatus(`文件大小不能超过 ${this.maxSize} KB`, 'error');
            return;
        }

        this.showStatus('正在处理文件...', 'info');
        let thumbUrl;

        if (isImage) {
            thumbUrl = await this.readAsDataURL(file);
        } else if (isVideo) {
            thumbUrl = await this.getVideoThumbnail(file);
        }

        // 上传前回调
        if (typeof this.onUploadStart === 'function') {
            try {
                const result = await this.onUploadStart(file);
                if (result && result.url) {
                    this.uploadedItems.push({
                        url: result.url,
                        thumbUrl,
                        type: isVideo ? 'video' : 'image',
                        name: file.name
                    });
                    this.showStatus(`${isVideo ? '视频' : '图片'} "${file.name}" 上传成功`, 'success');
                    this.render();
                    return;
                }
            } catch (err) {
                this.showStatus('上传失败: ' + err.message, 'error');
                return;
            }
        }

        // 默认预览模式
        this.uploadedItems.push({
            url: thumbUrl,
            thumbUrl,
            type: isVideo ? 'video' : 'image',
            name: file.name
        });
        this.showStatus(`${isVideo ? '视频' : '图片'} "${file.name}" 已加载`, 'success');
        this.render();
    }

    async readAsDataURL(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => resolve(e.target.result);
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });
    }

    async getVideoThumbnail(file) {
        return new Promise((resolve, reject) => {
            const video = document.createElement('video');
            const canvas = document.createElement('canvas');
            video.preload = 'metadata';
            video.muted = true;
            video.src = URL.createObjectURL(file);
            video.onloadeddata = () => {
                canvas.width = this.itemWidth * 2;
                canvas.height = this.itemHeight * 2;
                const ctx = canvas.getContext('2d');
                video.currentTime = 0.1;
                video.addEventListener('seeked', () => {
                    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                    URL.revokeObjectURL(video.src);
                    resolve(canvas.toDataURL('image/jpeg'));
                });
            };
            video.onerror = reject;
        });
    }

    // 🆕 拖拽排序逻辑
    handleDragStart(e, index) {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', index);
        e.currentTarget.classList.add('dragging');
    }

    handleDragOver(e) {
        e.preventDefault();
        e.currentTarget.classList.add('drag-over');
    }

    handleDragLeave(e) {
        e.currentTarget.classList.remove('drag-over');
    }

    handleDrop(e, targetIndex) {
        e.preventDefault();
        const fromIndex = parseInt(e.dataTransfer.getData('text/plain'), 10);
        if (fromIndex === targetIndex) return;

        const movedItem = this.uploadedItems.splice(fromIndex, 1)[0];
        this.uploadedItems.splice(targetIndex, 0, movedItem);

        this.showStatus('顺序已更新', 'info');
        this.render();

        if (typeof this.onSortChange === 'function') {
            this.onSortChange(this.uploadedItems);
        }
    }

    handleDragEnd(e) {
        document.querySelectorAll('.drag-over').forEach(el => el.classList.remove('drag-over'));
        e.currentTarget.classList.remove('dragging');
    }

    removeItem(index) {
        const item = this.uploadedItems[index];
        this.uploadedItems.splice(index, 1);

        if (typeof this.onRemove === 'function') {
            this.onRemove(item, index);
        }

        this.showStatus(`${item.type === 'video' ? '视频' : '图片'} 已删除`, 'info');
        this.render();
    }

    showStatus(message, type) {
        if (!this.statusElement) return;
        this.statusElement.textContent = message;
        this.statusElement.className = `image-uploader-status image-uploader-${type}`;
        setTimeout(() => {
            this.statusElement.textContent = '';
            this.statusElement.className = 'image-uploader-status';
        }, 3000);
    }
}
