// popup.js
let allClippings = [];

// DOM 元素
const clippingsList = document.getElementById('clippingsList');
const countBadge = document.getElementById('countBadge');
const totalCount = document.getElementById('totalCount');
const clipBtn = document.getElementById('clipBtn');
const clearAllBtn = document.getElementById('clearAllBtn');
const refreshBtn = document.getElementById('refreshBtn');
const exportBtn = document.getElementById('exportBtn');
const toast = document.getElementById('toast');

// Toast 提示
function showToast(message, duration = 2000) {
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => {
        toast.classList.remove('show');
    }, duration);
}

// 渲染剪藏列表
function renderClippings(clippings) {
    if (!clippings || clippings.length === 0) {
        clippingsList.innerHTML = `
            <div class="empty-state">
                <div class="empty-icon">📭</div>
                <div class="empty-text">还没有剪藏内容</div>
                <div class="empty-hint">点击 "剪藏当前页面" 或按 Ctrl+P 开始收藏</div>
            </div>
        `;
        countBadge.textContent = '0';
        totalCount.textContent = '共 0 条剪藏';
        return;
    }

    const html = clippings.map(clip => {
        // 安全处理内容（防止 XSS）
        const content = escapeHtml(clip.content || '无内容');
        const title = escapeHtml(clip.title || '无标题');
        const hostname = clip.hostname || '来源';
        const time = formatTime(clip.savedAt || clip.timestamp);
        const sourceUrl = clip.url || '#';

        return `
            <div class="clip-item" data-id="${clip.id}">
                <div class="clip-header">
                    <a href="${sourceUrl}" target="_blank" class="clip-title" title="点击跳转到来源网页">
                        ${title}
                    </a>
                    <button class="clip-delete" data-id="${clip.id}" title="删除">✕</button>
                </div>
                <div class="clip-content">${content}</div>
                <div class="clip-meta">
                    <div class="clip-source">
                        <span>🔗</span>
                        <a href="${sourceUrl}" target="_blank" class="source-link">
                            ${hostname}
                        </a>
                    </div>
                    <span class="clip-time">${time}</span>
                </div>
            </div>
        `;
    }).join('');

    clippingsList.innerHTML = html;
    countBadge.textContent = clippings.length;
    totalCount.textContent = `共 ${clippings.length} 条剪藏`;

    // 绑定删除事件
    document.querySelectorAll('.clip-delete').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const id = btn.dataset.id;
            deleteClipping(id);
        });
    });
}

// 简单的 XSS 防护
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// 格式化时间
function formatTime(timestamp) {
    if (!timestamp) return '未知时间';
    const date = new Date(timestamp);
    const now = new Date();
    const diff = now - date;
    
    if (diff < 60000) return '刚刚';
    if (diff < 3600000) return Math.floor(diff / 60000) + '分钟前';
    if (diff < 86400000) return Math.floor(diff / 3600000) + '小时前';
    if (diff < 604800000) return Math.floor(diff / 86400000) + '天前';
    
    return date.toLocaleDateString('zh-CN') + ' ' + date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
}

// 加载所有剪藏
function loadClippings() {
    chrome.runtime.sendMessage({ action: "getClippings" }, (response) => {
        if (chrome.runtime.lastError) {
            console.error('加载失败:', chrome.runtime.lastError);
            return;
        }
        allClippings = response.clippings || [];
        renderClippings(allClippings);
    });
}

// 删除单条剪藏
function deleteClipping(id) {
    if (!confirm('确定要删除这条剪藏吗？')) return;
    
    chrome.runtime.sendMessage({ action: "deleteClipping", id: id }, (response) => {
        if (response && response.success) {
            showToast('✅ 已删除');
            loadClippings();
        }
    });
}

// 清空所有
function clearAllClippings() {
    if (!confirm('确定要清空所有剪藏吗？此操作不可恢复！')) return;
    
    chrome.runtime.sendMessage({ action: "clearAll" }, (response) => {
        if (response && response.success) {
            showToast('🗑️ 已清空所有');
            loadClippings();
        }
    });
}

// 执行剪藏
function performClip() {
    clipBtn.textContent = '⏳ 剪藏中...';
    clipBtn.disabled = true;
    
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (!tabs || tabs.length === 0) {
            showToast('❌ 未找到当前页面');
            clipBtn.textContent = '✂️ 剪藏当前页面';
            clipBtn.disabled = false;
            return;
        }
        
        chrome.scripting.executeScript({
            target: { tabId: tabs[0].id },
            func: () => {
                const selectedText = window.getSelection().toString().trim();
                let content = selectedText;
                
                if (!content) {
                    const firstParagraph = document.querySelector('p');
                    if (firstParagraph) {
                        content = firstParagraph.innerText.substring(0, 300);
                    } else {
                        content = document.body.innerText.substring(0, 300);
                    }
                }
                
                return {
                    title: document.title || '无标题',
                    url: window.location.href,
                    content: content || '无内容',
                    hostname: window.location.hostname,
                    timestamp: new Date().toISOString()
                };
            }
        }, (results) => {
            clipBtn.textContent = '✂️ 剪藏当前页面';
            clipBtn.disabled = false;
            
            if (chrome.runtime.lastError) {
                showToast('❌ 剪藏失败: ' + chrome.runtime.lastError.message);
                return;
            }
            
            if (results && results[0] && results[0].result) {
                const data = results[0].result;
                
                // 保存到 storage
                chrome.storage.local.get(['clippings'], (result) => {
                    const clippings = result.clippings || [];
                    const newClip = {
                        id: Date.now() + '_' + Math.random().toString(36).substr(2, 6),
                        ...data,
                        savedAt: new Date().toISOString()
                    };
                    clippings.unshift(newClip);
                    
                    chrome.storage.local.set({ clippings: clippings }, () => {
                        showToast('✅ 剪藏成功！');
                        loadClippings();
                    });
                });
            }
        });
    });
}

// 导出功能
function exportClippings() {
    if (allClippings.length === 0) {
        showToast('📭 没有内容可导出');
        return;
    }
    
    const dataStr = JSON.stringify(allClippings, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SmartClipper_${new Date().toISOString().slice(0,10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('📤 导出成功！');
}

// 监听来自 background 的消息
chrome.runtime.onMessage.addListener((message) => {
    if (message.action === "clippingSaved") {
        loadClippings();
        showToast('✅ 新剪藏已保存');
    }
});

// 事件绑定
clipBtn.addEventListener('click', performClip);
clearAllBtn.addEventListener('click', clearAllClippings);
refreshBtn.addEventListener('click', () => {
    loadClippings();
    showToast('🔄 已刷新');
});
exportBtn.addEventListener('click', exportClippings);

// 键盘快捷键（在弹窗内）
document.addEventListener('keydown', (e) => {
    if (e.key === 'r' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        loadClippings();
        showToast('🔄 已刷新');
    }
});

// 初始化
loadClippings();
console.log('📎 SmartClipper v2.0 已加载');