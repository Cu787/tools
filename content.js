// content.js
console.log("SmartClipper content script loaded");

// 监听来自 background 的消息
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === "fetchPageData") {
    try {
      // 抓取当前页面的标题和内容
      const pageData = {
        title: document.title,
        url: window.location.href,
        selectedText: window.getSelection().toString(),
        // 你可以在这里添加更多抓取逻辑，比如正文内容
        bodyText: document.body.innerText.substring(0, 500) // 只取前500字示例
      };
      
      console.log("抓取到页面数据:", pageData);
      sendResponse({ success: true, data: pageData });
    } catch (error) {
      console.error("抓取数据失败:", error);
      sendResponse({ success: false, error: error.message });
    }
    return true; // 表示异步响应
  }
});