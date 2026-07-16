// background.js
console.log("SmartClipper v2.0 已启动");

// 监听快捷键
chrome.commands.onCommand.addListener((command) => {
  if (command === "trigger_clipper") {
    console.log("快捷键触发剪藏");
    performClipping();
  }
});

// 执行剪藏的核心函数
function performClipping() {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (!tabs || tabs.length === 0) {
      console.error("未找到活动标签页");
      return;
    }

    const tab = tabs[0];
    
    // 注入脚本抓取页面数据
    chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        // 获取选中的文本，如果没有选中则获取页面标题和描述
        const selectedText = window.getSelection().toString().trim();
        let content = selectedText;
        let description = '';
        
        // 如果没有选中文本，尝试获取页面描述或正文
        if (!content) {
          const metaDesc = document.querySelector('meta[name="description"]');
          if (metaDesc) description = metaDesc.getAttribute('content') || '';
          
          // 尝试获取正文第一段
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
          description: description,
          timestamp: new Date().toISOString(),
          hostname: window.location.hostname
        };
      }
    }, (results) => {
      if (chrome.runtime.lastError) {
        console.error("剪藏失败:", chrome.runtime.lastError.message);
        return;
      }
      
      if (results && results[0] && results[0].result) {
        const data = results[0].result;
        console.log("剪藏成功:", data);
        
        // 保存到 storage
        saveClipping(data);
      }
    });
  });
}

// 保存剪藏数据
function saveClipping(data) {
  chrome.storage.local.get(['clippings'], (result) => {
    const clippings = result.clippings || [];
    
    // 添加新数据（包含唯一ID）
    const newClip = {
      id: Date.now() + '_' + Math.random().toString(36).substr(2, 6),
      ...data,
      savedAt: new Date().toISOString()
    };
    
    clippings.unshift(newClip); // 最新在前
    
    chrome.storage.local.set({ clippings: clippings }, () => {
      console.log("✅ 已保存，当前共", clippings.length, "条剪藏");
      
      // 通知弹窗更新
      chrome.runtime.sendMessage({
        action: "clippingSaved",
        data: newClip
      });
    });
  });
}

// 监听来自弹窗的消息
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === "getClippings") {
    chrome.storage.local.get(['clippings'], (result) => {
      sendResponse({ clippings: result.clippings || [] });
    });
    return true; // 异步响应
  }
  
  if (message.action === "deleteClipping") {
    chrome.storage.local.get(['clippings'], (result) => {
      const clippings = result.clippings || [];
      const updated = clippings.filter(item => item.id !== message.id);
      chrome.storage.local.set({ clippings: updated }, () => {
        sendResponse({ success: true });
      });
    });
    return true;
  }
  
  if (message.action === "clearAll") {
    chrome.storage.local.set({ clippings: [] }, () => {
      sendResponse({ success: true });
    });
    return true;
  }
});