function handleChatKeypress(event) {
  if (event.key === 'Enter') {
    sendChatMessage();
  }
}

function sendQuickReply(text) {
  const input = document.getElementById('chatInput');
  if (input) {
    input.value = text;
    sendChatMessage();
  }
}

function addMessageToChat(text, type) {
  const messagesContainer = document.getElementById('chatMessages');
  if (!messagesContainer) return;

  // Hide quick replies after first user message
  if (type === 'user') {
    const chips = document.getElementById('chatQuickReplies');
    if (chips) chips.style.display = 'none';
  }

  const msgDiv = document.createElement('div');
  msgDiv.className = `chat-message ${type}-message`;

  const now = new Date();
  const timeStr = now.getHours() + ':' + now.getMinutes().toString().padStart(2, '0');

  if (type === 'bot') {
    msgDiv.innerHTML = `
      <div class="bot-msg-avatar">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M12 2a3 3 0 0 1 3 3v6H9V5a3 3 0 0 1 3-3z"/></svg>
      </div>
      <div class="bot-msg-body">
        <div class="message-content">${text}</div>
        <div class="message-time">${timeStr}</div>
      </div>
    `;
  } else {
    msgDiv.innerHTML = `
      <div class="message-content">${text}</div>
      <div class="message-time">${timeStr}</div>
    `;
  }

  messagesContainer.appendChild(msgDiv);
  messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

function showChatLoading() {
  const messagesContainer = document.getElementById('chatMessages');
  const loadingDiv = document.createElement('div');
  loadingDiv.className = 'chat-loading';
  loadingDiv.id = 'chatLoading';
  loadingDiv.innerHTML = '<div class="chat-dot"></div><div class="chat-dot"></div><div class="chat-dot"></div>';
  messagesContainer.appendChild(loadingDiv);
  messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

function hideChatLoading() {
  const loadingDiv = document.getElementById('chatLoading');
  if (loadingDiv) loadingDiv.remove();
}

async function sendChatMessage() {
  const input = document.getElementById('chatInput');
  const text = input.value.trim();
  if (!text) return;

  // 1. Add User Message
  addMessageToChat(text, 'user');
  input.value = '';
  input.disabled = true;

  // 2. Show Loading
  showChatLoading();

  // 3. Send to Backend
  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: text })
    });

    const data = await res.json();
    hideChatLoading();

    // 4. Add Bot Message
    if (data.reply) {
      addMessageToChat(data.reply, 'bot');
      // Show unread badge if chat is closed
      const chatBody = document.getElementById('chatBody');
      const badge = document.getElementById('chatUnreadBadge');
      if (chatBody && chatBody.style.display === 'none' && badge) {
        badge.style.display = 'inline-flex';
      }
    } else {
      addMessageToChat('Sorry, I am having trouble connecting right now.', 'bot');
    }
  } catch (e) {
    console.error('Chat error:', e);
    hideChatLoading();
    addMessageToChat('Network error. Please try again.', 'bot');
  } finally {
    input.disabled = false;
    input.focus();
  }
}
